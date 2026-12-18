import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { Firestore } from "firebase-admin/firestore";
import type { Pool as MySqlPool, RowDataPacket } from "mysql2/promise";
import type { Pool } from "pg";
import type { MySqlConfig } from "@/lib/firebase-env";
import type {
  CollectionMap,
  CollectionName,
  PersistenceAdapter,
  TxContext,
} from "./types-internal";

export class FirestorePersistenceAdapter implements PersistenceAdapter {
  constructor(private readonly getDb: () => Promise<Firestore>) {}

  async get<K extends CollectionName>(
    col: K,
    id: string
  ): Promise<CollectionMap[K] | null> {
    const db = await this.getDb();
    const snap = await db.collection(col).doc(id).get();
    if (!snap.exists) return null;
    return snap.data() as CollectionMap[K];
  }

  async listAll<K extends CollectionName>(
    col: K
  ): Promise<CollectionMap[K][]> {
    const db = await this.getDb();
    const snap = await db.collection(col).get();
    return snap.docs.map((d) => d.data() as CollectionMap[K]);
  }

  async listByEvent<K extends CollectionName>(
    col: K,
    eventId: string
  ): Promise<CollectionMap[K][]> {
    const db = await this.getDb();
    const snap = await db
      .collection(col)
      .where("eventId", "==", eventId)
      .get();
    return snap.docs.map((d) => d.data() as CollectionMap[K]);
  }

  async set<K extends CollectionName>(
    col: K,
    id: string,
    data: CollectionMap[K]
  ): Promise<void> {
    const db = await this.getDb();
    await db.collection(col).doc(id).set(data);
  }

  async runTransaction<T>(fn: (tx: TxContext) => Promise<T>): Promise<T> {
    const db = await this.getDb();
    return db.runTransaction(async (fsTx) => {
      const stagedOps: Array<
        | { type: "set"; col: CollectionName; id: string; data: unknown }
        | { type: "delete"; col: CollectionName; id: string }
      > = [];

      const ctx: TxContext = {
        get: async (col, id) => {
          const ref = db.collection(col).doc(id);
          const snap = await fsTx.get(ref);
          return snap.exists ? (snap.data() as CollectionMap[typeof col]) : null;
        },
        listByEvent: async (col, eventId) => {
          const query = db
            .collection(col)
            .where("eventId", "==", eventId);
          const snap = await fsTx.get(query);
          return snap.docs.map((d) => d.data() as CollectionMap[typeof col]);
        },
        listAll: async (col) => {
          const snap = await fsTx.get(db.collection(col));
          return snap.docs.map((d) => d.data() as CollectionMap[typeof col]);
        },
        set: (col, id, data) => {
          stagedOps.push({ type: "set", col, id, data });
        },
        delete: (col, id) => {
          stagedOps.push({ type: "delete", col, id });
        },
      };

      const result = await fn(ctx);

      // Firestore requires all reads before writes; executing staged writes after fn() guarantees this!
      for (const op of stagedOps) {
        const ref = db.collection(op.col).doc(op.id);
        if (op.type === "set") {
          fsTx.set(ref, op.data as FirebaseFirestore.DocumentData);
        } else {
          fsTx.delete(ref);
        }
      }

      return result;
    });
  }
}

/**
 * Strictly isolated in-memory transactional persistence adapter for unit/integration tests.
 * Never used as production storage.
 */
export class InMemoryPersistenceAdapter implements PersistenceAdapter {
  private readonly store: Record<CollectionName, Map<string, unknown>> = {
    events: new Map(),
    giftCategories: new Map(),
    employees: new Map(),
    employeeEmails: new Map(),
    users: new Map(),
    responses: new Map(),
    responseHistory: new Map(),
    assignments: new Map(),
    recipientReservations: new Map(),
    assignmentHistory: new Map(),
    auditLogs: new Map(),
  };

  private lockChain: Promise<unknown> = Promise.resolve();

  async get<K extends CollectionName>(
    col: K,
    id: string
  ): Promise<CollectionMap[K] | null> {
    const val = this.store[col].get(id);
    return val ? (structuredClone(val) as CollectionMap[K]) : null;
  }

  async listAll<K extends CollectionName>(
    col: K
  ): Promise<CollectionMap[K][]> {
    return Array.from(this.store[col].values()).map(
      (v) => structuredClone(v) as CollectionMap[K]
    );
  }

  async listByEvent<K extends CollectionName>(
    col: K,
    eventId: string
  ): Promise<CollectionMap[K][]> {
    return Array.from(this.store[col].values())
      .filter((v) => (v as { eventId?: string }).eventId === eventId)
      .map((v) => structuredClone(v) as CollectionMap[K]);
  }

  async set<K extends CollectionName>(
    col: K,
    id: string,
    data: CollectionMap[K]
  ): Promise<void> {
    this.store[col].set(id, structuredClone(data));
  }

  async runTransaction<T>(fn: (tx: TxContext) => Promise<T>): Promise<T> {
    const execute = async (): Promise<T> => {
      const stagedOps: Array<
        | { type: "set"; col: CollectionName; id: string; data: unknown }
        | { type: "delete"; col: CollectionName; id: string }
      > = [];

      const ctx: TxContext = {
        get: async (col, id) => this.get(col, id),
        listByEvent: async (col, eventId) => this.listByEvent(col, eventId),
        listAll: async (col) => this.listAll(col),
        set: (col, id, data) => {
          stagedOps.push({ type: "set", col, id, data: structuredClone(data) });
        },
        delete: (col, id) => {
          stagedOps.push({ type: "delete", col, id });
        },
      };

      const result = await fn(ctx);

      for (const op of stagedOps) {
        if (op.type === "set") {
          this.store[op.col].set(op.id, op.data);
        } else {
          this.store[op.col].delete(op.id);
        }
      }

      return result;
    };

    const next = this.lockChain.then(execute, execute);
    this.lockChain = next.catch(() => undefined);
    return next;
  }
}

type SerializedStore = Record<CollectionName, Array<[string, unknown]>>;

/**
 * File-backed transactional persistence adapter for local/single-node deployments
 * without requiring external Firebase credentials. Writes atomically to disk.
 */
export class FilePersistenceAdapter implements PersistenceAdapter {
  private filePath: string;
  private loaded = false;
  private lockChain: Promise<unknown> = Promise.resolve();
  private readonly store: Record<CollectionName, Map<string, unknown>> = {
    events: new Map(),
    giftCategories: new Map(),
    employees: new Map(),
    employeeEmails: new Map(),
    users: new Map(),
    responses: new Map(),
    responseHistory: new Map(),
    assignments: new Map(),
    recipientReservations: new Map(),
    assignmentHistory: new Map(),
    auditLogs: new Map(),
  };

  constructor(
    filePath = process.env.VERCEL
      ? path.join(os.tmpdir(), "hb-secret-santa-2026", "secret-santa-store.json")
      : path.join(process.cwd(), ".data", "secret-santa-store.json")
  ) {
    this.filePath = filePath;
  }

  private async ensureLoaded(): Promise<void> {
    if (this.loaded) return;
    try {
      const raw = await fs.readFile(this.filePath, "utf8");
      const parsed = JSON.parse(raw) as Partial<SerializedStore>;
      for (const col of Object.keys(this.store) as CollectionName[]) {
        const entries = parsed[col];
        if (Array.isArray(entries)) {
          this.store[col] = new Map(entries);
        }
      }
    } catch {
      // First run: file does not exist yet
    }
    this.loaded = true;
  }

  private async persistToDisk(): Promise<void> {
    const serialized: Partial<SerializedStore> = {};
    for (const col of Object.keys(this.store) as CollectionName[]) {
      serialized[col] = Array.from(this.store[col].entries());
    }
    const json = JSON.stringify(serialized, null, 2);

    const writeAtomically = async (targetPath: string) => {
      const dir = path.dirname(targetPath);
      await fs.mkdir(dir, { recursive: true });
      const tmpPath = `${targetPath}.tmp-${process.pid}-${Date.now()}`;
      await fs.writeFile(tmpPath, json, "utf8");
      await fs.rename(tmpPath, targetPath);
    };

    try {
      await writeAtomically(this.filePath);
    } catch (err) {
      const code = (err as NodeJS.ErrnoException)?.code;
      if (code === "EROFS" || code === "EACCES" || code === "EPERM") {
        const fallbackPath = path.join(
          os.tmpdir(),
          "hb-secret-santa-2026",
          "secret-santa-store.json"
        );
        if (this.filePath !== fallbackPath) {
          this.filePath = fallbackPath;
          try {
            await writeAtomically(fallbackPath);
            return;
          } catch {
            // Fall through to in-memory only if tmp is also restricted
          }
        }
        return;
      }
      throw err;
    }
  }

  async get<K extends CollectionName>(
    col: K,
    id: string
  ): Promise<CollectionMap[K] | null> {
    await this.ensureLoaded();
    const val = this.store[col].get(id);
    return val ? (structuredClone(val) as CollectionMap[K]) : null;
  }

  async listAll<K extends CollectionName>(
    col: K
  ): Promise<CollectionMap[K][]> {
    await this.ensureLoaded();
    return Array.from(this.store[col].values()).map(
      (v) => structuredClone(v) as CollectionMap[K]
    );
  }

  async listByEvent<K extends CollectionName>(
    col: K,
    eventId: string
  ): Promise<CollectionMap[K][]> {
    await this.ensureLoaded();
    return Array.from(this.store[col].values())
      .filter((v) => (v as { eventId?: string }).eventId === eventId)
      .map((v) => structuredClone(v) as CollectionMap[K]);
  }

  async set<K extends CollectionName>(
    col: K,
    id: string,
    data: CollectionMap[K]
  ): Promise<void> {
    await this.runTransaction(async (tx) => {
      tx.set(col, id, data);
    });
  }

  async runTransaction<T>(fn: (tx: TxContext) => Promise<T>): Promise<T> {
    const execute = async (): Promise<T> => {
      await this.ensureLoaded();

      const stagedOps: Array<
        | { type: "set"; col: CollectionName; id: string; data: unknown }
        | { type: "delete"; col: CollectionName; id: string }
      > = [];

      const ctx: TxContext = {
        get: async (col, id) => {
          const val = this.store[col].get(id);
          return val ? (structuredClone(val) as CollectionMap[typeof col]) : null;
        },
        listByEvent: async (col, eventId) =>
          Array.from(this.store[col].values())
            .filter((v) => (v as { eventId?: string }).eventId === eventId)
            .map((v) => structuredClone(v) as CollectionMap[typeof col]),
        listAll: async (col) =>
          Array.from(this.store[col].values()).map(
            (v) => structuredClone(v) as CollectionMap[typeof col]
          ),
        set: (col, id, data) => {
          stagedOps.push({ type: "set", col, id, data: structuredClone(data) });
        },
        delete: (col, id) => {
          stagedOps.push({ type: "delete", col, id });
        },
      };

      const result = await fn(ctx);

      if (stagedOps.length > 0) {
        for (const op of stagedOps) {
          if (op.type === "set") {
            this.store[op.col].set(op.id, op.data);
          } else {
            this.store[op.col].delete(op.id);
          }
        }
        await this.persistToDisk();
      }

      return result;
    };

    const next = this.lockChain.then(execute, execute);
    this.lockChain = next.catch(() => undefined);
    return next;
  }
}

/**
 * PostgreSQL-backed transactional persistence adapter (supports Vercel Postgres,
 * Neon, Supabase, and standard PostgreSQL via POSTGRES_URL or DATABASE_URL).
 */
export class PostgresPersistenceAdapter implements PersistenceAdapter {
  private pool: Pool | null = null;
  private schemaReady: Promise<void> | null = null;

  constructor(private readonly connectionString: string) {}

  private async getPool(): Promise<Pool> {
    if (!this.pool) {
      const { Pool: PgPool } = await import("pg");
      const needsSsl =
        !this.connectionString.includes("localhost") &&
        !this.connectionString.includes("127.0.0.1") &&
        !this.connectionString.includes("sslmode=disable");

      this.pool = new PgPool({
        connectionString: this.connectionString,
        max: 5,
        ssl: needsSsl ? { rejectUnauthorized: false } : undefined,
      });
    }
    if (!this.schemaReady) {
      this.schemaReady = this.pool
        .query(
          `CREATE TABLE IF NOT EXISTS hb_secret_santa_docs (
            col TEXT NOT NULL,
            id TEXT NOT NULL,
            event_id TEXT,
            data JSONB NOT NULL,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            PRIMARY KEY (col, id)
          );
          CREATE INDEX IF NOT EXISTS idx_hb_ss_col_event
            ON hb_secret_santa_docs (col, event_id);`
        )
        .then(() => undefined);
    }
    await this.schemaReady;
    return this.pool;
  }

  async get<K extends CollectionName>(
    col: K,
    id: string
  ): Promise<CollectionMap[K] | null> {
    const pool = await this.getPool();
    const res = await pool.query<{ data: CollectionMap[K] }>(
      "SELECT data FROM hb_secret_santa_docs WHERE col = $1 AND id = $2",
      [col, id]
    );
    return res.rows[0]?.data ?? null;
  }

  async listAll<K extends CollectionName>(
    col: K
  ): Promise<CollectionMap[K][]> {
    const pool = await this.getPool();
    const res = await pool.query<{ data: CollectionMap[K] }>(
      "SELECT data FROM hb_secret_santa_docs WHERE col = $1",
      [col]
    );
    return res.rows.map((r) => r.data);
  }

  async listByEvent<K extends CollectionName>(
    col: K,
    eventId: string
  ): Promise<CollectionMap[K][]> {
    const pool = await this.getPool();
    const res = await pool.query<{ data: CollectionMap[K] }>(
      "SELECT data FROM hb_secret_santa_docs WHERE col = $1 AND event_id = $2",
      [col, eventId]
    );
    return res.rows.map((r) => r.data);
  }

  async set<K extends CollectionName>(
    col: K,
    id: string,
    data: CollectionMap[K]
  ): Promise<void> {
    const pool = await this.getPool();
    const eventId = (data as { eventId?: string }).eventId ?? null;
    await pool.query(
      `INSERT INTO hb_secret_santa_docs (col, id, event_id, data, updated_at)
       VALUES ($1, $2, $3, $4::jsonb, NOW())
       ON CONFLICT (col, id)
       DO UPDATE SET event_id = EXCLUDED.event_id, data = EXCLUDED.data, updated_at = NOW()`,
      [col, id, eventId, JSON.stringify(data)]
    );
  }

  async runTransaction<T>(fn: (tx: TxContext) => Promise<T>): Promise<T> {
    const pool = await this.getPool();
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT pg_advisory_xact_lock(72682026)");

      const stagedOps: Array<
        | { type: "set"; col: CollectionName; id: string; data: unknown }
        | { type: "delete"; col: CollectionName; id: string }
      > = [];

      const ctx: TxContext = {
        get: async (col, id) => {
          const res = await client.query<{ data: CollectionMap[typeof col] }>(
            "SELECT data FROM hb_secret_santa_docs WHERE col = $1 AND id = $2",
            [col, id]
          );
          return res.rows[0]?.data ?? null;
        },
        listByEvent: async (col, eventId) => {
          const res = await client.query<{ data: CollectionMap[typeof col] }>(
            "SELECT data FROM hb_secret_santa_docs WHERE col = $1 AND event_id = $2",
            [col, eventId]
          );
          return res.rows.map((r) => r.data);
        },
        listAll: async (col) => {
          const res = await client.query<{ data: CollectionMap[typeof col] }>(
            "SELECT data FROM hb_secret_santa_docs WHERE col = $1",
            [col]
          );
          return res.rows.map((r) => r.data);
        },
        set: (col, id, data) => {
          stagedOps.push({ type: "set", col, id, data });
        },
        delete: (col, id) => {
          stagedOps.push({ type: "delete", col, id });
        },
      };

      const result = await fn(ctx);

      for (const op of stagedOps) {
        if (op.type === "set") {
          const eventId = (op.data as { eventId?: string }).eventId ?? null;
          await client.query(
            `INSERT INTO hb_secret_santa_docs (col, id, event_id, data, updated_at)
             VALUES ($1, $2, $3, $4::jsonb, NOW())
             ON CONFLICT (col, id)
             DO UPDATE SET event_id = EXCLUDED.event_id, data = EXCLUDED.data, updated_at = NOW()`,
            [op.col, op.id, eventId, JSON.stringify(op.data)]
          );
        } else {
          await client.query(
            "DELETE FROM hb_secret_santa_docs WHERE col = $1 AND id = $2",
            [op.col, op.id]
          );
        }
      }

      await client.query("COMMIT");
      return result;
    } catch (err) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }
}

interface MySqlDocRow extends RowDataPacket {
  data: string;
}

/**
 * MySQL-backed transactional persistence adapter (supports local MySQL 5.7+/8.0,
 * MariaDB, and cloud MySQL providers via MYSQL_URL or MYSQL_HOST/USER/PASSWORD/DATABASE).
 */
export class MySqlPersistenceAdapter implements PersistenceAdapter {
  private pool: MySqlPool | null = null;
  private schemaReady: Promise<void> | null = null;

  constructor(private readonly config: MySqlConfig) {}

  private async getPool(): Promise<MySqlPool> {
    if (!this.pool) {
      const mysql = await import("mysql2/promise");
      if (this.config.uri) {
        this.pool = mysql.createPool({
          uri: this.config.uri,
          connectionLimit: 5,
        });
      } else {
        this.pool = mysql.createPool({
          host: this.config.host,
          port: this.config.port || 3306,
          user: this.config.user,
          password: this.config.password,
          database: this.config.database,
          connectionLimit: 5,
        });
      }
    }
    if (!this.schemaReady) {
      this.schemaReady = (async () => {
        await this.pool!.query(
          `CREATE TABLE IF NOT EXISTS hb_secret_santa_docs (
            col VARCHAR(64) NOT NULL,
            id VARCHAR(191) NOT NULL,
            event_id VARCHAR(128) NULL,
            data LONGTEXT NOT NULL,
            updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
            PRIMARY KEY (col, id),
            INDEX idx_hb_ss_col_event (col, event_id)
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
        );
      })();
    }
    await this.schemaReady;
    return this.pool;
  }

  async get<K extends CollectionName>(
    col: K,
    id: string
  ): Promise<CollectionMap[K] | null> {
    const pool = await this.getPool();
    const [rows] = await pool.query<MySqlDocRow[]>(
      "SELECT data FROM hb_secret_santa_docs WHERE col = ? AND id = ?",
      [col, id]
    );
    return rows[0] ? (JSON.parse(rows[0].data) as CollectionMap[K]) : null;
  }

  async listAll<K extends CollectionName>(
    col: K
  ): Promise<CollectionMap[K][]> {
    const pool = await this.getPool();
    const [rows] = await pool.query<MySqlDocRow[]>(
      "SELECT data FROM hb_secret_santa_docs WHERE col = ?",
      [col]
    );
    return rows.map((r) => JSON.parse(r.data) as CollectionMap[K]);
  }

  async listByEvent<K extends CollectionName>(
    col: K,
    eventId: string
  ): Promise<CollectionMap[K][]> {
    const pool = await this.getPool();
    const [rows] = await pool.query<MySqlDocRow[]>(
      "SELECT data FROM hb_secret_santa_docs WHERE col = ? AND event_id = ?",
      [col, eventId]
    );
    return rows.map((r) => JSON.parse(r.data) as CollectionMap[K]);
  }

  async set<K extends CollectionName>(
    col: K,
    id: string,
    data: CollectionMap[K]
  ): Promise<void> {
    const pool = await this.getPool();
    const eventId = (data as { eventId?: string }).eventId ?? null;
    await pool.query(
      `INSERT INTO hb_secret_santa_docs (col, id, event_id, data)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE event_id = VALUES(event_id), data = VALUES(data)`,
      [col, id, eventId, JSON.stringify(data)]
    );
  }

  async runTransaction<T>(fn: (tx: TxContext) => Promise<T>): Promise<T> {
    const pool = await this.getPool();
    const conn = await pool.getConnection();
    let lockAcquired = false;
    try {
      await conn.query("SELECT GET_LOCK('hb_secret_santa_tx', 10)");
      lockAcquired = true;
      await conn.beginTransaction();

      const stagedOps: Array<
        | { type: "set"; col: CollectionName; id: string; data: unknown }
        | { type: "delete"; col: CollectionName; id: string }
      > = [];

      const ctx: TxContext = {
        get: async (col, id) => {
          const [rows] = await conn.query<MySqlDocRow[]>(
            "SELECT data FROM hb_secret_santa_docs WHERE col = ? AND id = ?",
            [col, id]
          );
          return rows[0]
            ? (JSON.parse(rows[0].data) as CollectionMap[typeof col])
            : null;
        },
        listByEvent: async (col, eventId) => {
          const [rows] = await conn.query<MySqlDocRow[]>(
            "SELECT data FROM hb_secret_santa_docs WHERE col = ? AND event_id = ?",
            [col, eventId]
          );
          return rows.map((r) => JSON.parse(r.data) as CollectionMap[typeof col]);
        },
        listAll: async (col) => {
          const [rows] = await conn.query<MySqlDocRow[]>(
            "SELECT data FROM hb_secret_santa_docs WHERE col = ?",
            [col]
          );
          return rows.map((r) => JSON.parse(r.data) as CollectionMap[typeof col]);
        },
        set: (col, id, data) => {
          stagedOps.push({ type: "set", col, id, data });
        },
        delete: (col, id) => {
          stagedOps.push({ type: "delete", col, id });
        },
      };

      const result = await fn(ctx);

      for (const op of stagedOps) {
        if (op.type === "set") {
          const eventId = (op.data as { eventId?: string }).eventId ?? null;
          await conn.query(
            `INSERT INTO hb_secret_santa_docs (col, id, event_id, data)
             VALUES (?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE event_id = VALUES(event_id), data = VALUES(data)`,
            [op.col, op.id, eventId, JSON.stringify(op.data)]
          );
        } else {
          await conn.query(
            "DELETE FROM hb_secret_santa_docs WHERE col = ? AND id = ?",
            [op.col, op.id]
          );
        }
      }

      await conn.commit();
      return result;
    } catch (err) {
      await conn.rollback().catch(() => undefined);
      throw err;
    } finally {
      if (lockAcquired) {
        await conn
          .query("SELECT RELEASE_LOCK('hb_secret_santa_tx')")
          .catch(() => undefined);
      }
      conn.release();
    }
  }
}

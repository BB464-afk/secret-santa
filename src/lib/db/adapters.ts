import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { Firestore } from "firebase-admin/firestore";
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

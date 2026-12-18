export function isFirebaseClientConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_FIREBASE_API_KEY &&
      process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN &&
      process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID &&
      process.env.NEXT_PUBLIC_FIREBASE_APP_ID
  );
}

interface ServiceAccountJson {
  project_id?: string;
  client_email?: string;
  private_key?: string;
}

export function getFirebaseServiceAccountFromJson(): ServiceAccountJson | null {
  const raw =
    process.env.FIREBASE_SERVICE_ACCOUNT?.trim() ||
    process.env.FIREBASE_SERVICE_ACCOUNT_KEY?.trim();
  if (!raw) return null;
  try {
    return JSON.parse(raw) as ServiceAccountJson;
  } catch {
    return null;
  }
}

export function getFirebaseProjectId(): string | undefined {
  return (
    process.env.FIREBASE_PROJECT_ID?.trim() ||
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() ||
    getFirebaseServiceAccountFromJson()?.project_id?.trim() ||
    undefined
  );
}

export function normalizePrivateKey(raw?: string): string | undefined {
  if (!raw) return undefined;
  let cleaned = raw.trim();
  if (
    (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
    (cleaned.startsWith("'") && cleaned.endsWith("'"))
  ) {
    cleaned = cleaned.slice(1, -1);
  }
  return cleaned.replace(/\\n/g, "\n");
}

export function getFirebaseClientEmail(): string | undefined {
  return (
    process.env.FIREBASE_CLIENT_EMAIL?.trim() ||
    getFirebaseServiceAccountFromJson()?.client_email?.trim() ||
    undefined
  );
}

export function getFirebasePrivateKey(): string | undefined {
  return (
    normalizePrivateKey(process.env.FIREBASE_PRIVATE_KEY) ||
    normalizePrivateKey(getFirebaseServiceAccountFromJson()?.private_key) ||
    undefined
  );
}

export function isFirebaseAdminConfigured(): boolean {
  const projectId = getFirebaseProjectId();
  if (process.env.FIRESTORE_EMULATOR_HOST && projectId) {
    return true;
  }
  return Boolean(
    projectId && getFirebaseClientEmail() && getFirebasePrivateKey()
  );
}

export function getPostgresConnectionString(): string | undefined {
  const direct =
    process.env.POSTGRES_URL?.trim() ||
    process.env.DATABASE_URL?.trim() ||
    process.env.POSTGRES_PRISMA_URL?.trim() ||
    process.env.POSTGRES_URL_NON_POOLING?.trim() ||
    process.env.NEON_DATABASE_URL?.trim() ||
    process.env.SUPABASE_DB_URL?.trim();
  if (direct) return direct;

  // Support custom Vercel Storage prefixes such as STORAGE_DATABASE_URL or HB_POSTGRES_URL
  for (const [key, val] of Object.entries(process.env)) {
    if (
      val &&
      (key.endsWith("_DATABASE_URL") || key.endsWith("_POSTGRES_URL")) &&
      (val.startsWith("postgres://") || val.startsWith("postgresql://"))
    ) {
      return val.trim();
    }
  }
  return undefined;
}

export function isPostgresConfigured(): boolean {
  return Boolean(getPostgresConnectionString());
}

export interface MySqlConfig {
  uri?: string;
  host?: string;
  port?: number;
  user?: string;
  password?: string;
  database?: string;
}

export function getMySqlConfig(): MySqlConfig | undefined {
  const uri =
    process.env.MYSQL_URL?.trim() ||
    process.env.MYSQL_PUBLIC_URL?.trim() ||
    undefined;
  if (uri) return { uri };

  const host = process.env.MYSQL_HOST?.trim();
  const user = process.env.MYSQL_USER?.trim();
  const database = process.env.MYSQL_DATABASE?.trim();
  if (host && user && database) {
    return {
      host,
      port: process.env.MYSQL_PORT ? Number(process.env.MYSQL_PORT) : 3306,
      user,
      password: process.env.MYSQL_PASSWORD || "",
      database,
    };
  }
  return undefined;
}

export function isMySqlConfigured(): boolean {
  return Boolean(getMySqlConfig());
}

export function isPersistentDatabaseConfigured(): boolean {
  return (
    isFirebaseAdminConfigured() ||
    isPostgresConfigured() ||
    isMySqlConfigured()
  );
}

import { NextResponse } from "next/server";
import {
  getFirebasePrivateKey,
  getMySqlConfig,
  getPostgresConnectionString,
  isFirebaseAdminConfigured,
  isFirebaseClientConfigured,
  isMySqlConfigured,
  isPersistentDatabaseConfigured,
  isPostgresConfigured,
} from "@/lib/firebase-env";

export async function GET() {
  const firebaseAdminConfigured = isFirebaseAdminConfigured();
  const postgresConfigured = isPostgresConfigured();
  const mysqlConfigured = isMySqlConfigured();
  const databaseConfigured = isPersistentDatabaseConfigured();

  return NextResponse.json({
    ok: true,
    databaseConfigured,
    firebaseClientConfigured: isFirebaseClientConfigured(),
    firebaseAdminConfigured,
    postgresConfigured,
    mysqlConfigured,
    sessionSecretConfigured: Boolean(
      process.env.SESSION_SECRET ||
        getFirebasePrivateKey() ||
        getPostgresConnectionString() ||
        getMySqlConfig()
    ),
    storageMode: firebaseAdminConfigured
      ? "firestore"
      : postgresConfigured
      ? "postgres"
      : mysqlConfigured
      ? "mysql"
      : process.env.VERCEL
      ? "ephemeral-tmp"
      : "local-file",
  });
}

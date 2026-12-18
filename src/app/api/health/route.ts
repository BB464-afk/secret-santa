import { NextResponse } from "next/server";
import {
  getFirebasePrivateKey,
  getPostgresConnectionString,
  isFirebaseAdminConfigured,
  isFirebaseClientConfigured,
  isPersistentDatabaseConfigured,
  isPostgresConfigured,
} from "@/lib/firebase-env";

export async function GET() {
  const firebaseAdminConfigured = isFirebaseAdminConfigured();
  const postgresConfigured = isPostgresConfigured();
  const databaseConfigured = isPersistentDatabaseConfigured();

  return NextResponse.json({
    ok: true,
    databaseConfigured,
    firebaseClientConfigured: isFirebaseClientConfigured(),
    firebaseAdminConfigured,
    postgresConfigured,
    sessionSecretConfigured: Boolean(
      process.env.SESSION_SECRET ||
        getFirebasePrivateKey() ||
        getPostgresConnectionString()
    ),
    storageMode: firebaseAdminConfigured
      ? "firestore"
      : postgresConfigured
      ? "postgres"
      : process.env.VERCEL
      ? "ephemeral-tmp"
      : "local-file",
  });
}

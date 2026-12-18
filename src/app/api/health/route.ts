import { NextResponse } from "next/server";
import {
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
        process.env.FIREBASE_PRIVATE_KEY ||
        process.env.POSTGRES_URL ||
        process.env.DATABASE_URL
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

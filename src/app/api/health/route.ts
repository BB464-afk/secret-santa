import { NextResponse } from "next/server";
import {
  isFirebaseAdminConfigured,
  isFirebaseClientConfigured,
} from "@/lib/firebase-env";

export async function GET() {
  const firebaseAdminConfigured = isFirebaseAdminConfigured();
  return NextResponse.json({
    ok: true,
    firebaseClientConfigured: isFirebaseClientConfigured(),
    firebaseAdminConfigured,
    storageMode: firebaseAdminConfigured
      ? "firestore"
      : process.env.VERCEL
      ? "ephemeral-tmp"
      : "local-file",
  });
}

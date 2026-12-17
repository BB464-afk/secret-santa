import { NextResponse } from "next/server";
import { isFirebaseAdminConfigured } from "@/lib/firebase-admin";
import { isFirebaseClientConfigured } from "@/lib/firebase-client";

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

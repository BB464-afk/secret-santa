import type { App } from "firebase-admin/app";
import type { Auth } from "firebase-admin/auth";
import type { Firestore } from "firebase-admin/firestore";
import {
  getFirebaseProjectId,
  isFirebaseAdminConfigured,
  normalizePrivateKey,
} from "./firebase-env";

export { isFirebaseAdminConfigured };

let cachedAdminApp: App | null = null;
let cachedDb: Firestore | null = null;

export async function getFirebaseAdminApp(): Promise<App> {
  if (cachedAdminApp) return cachedAdminApp;

  const { cert, getApps, initializeApp } = await import("firebase-admin/app");

  if (getApps().length > 0) {
    cachedAdminApp = getApps()[0];
    return cachedAdminApp;
  }

  const projectId = getFirebaseProjectId();
  if (!projectId) {
    throw new Error(
      "FIREBASE_PROJECT_ID is missing. Configure server-side Firebase Admin credentials."
    );
  }

  if (process.env.FIRESTORE_EMULATOR_HOST) {
    cachedAdminApp = initializeApp({ projectId });
    return cachedAdminApp;
  }

  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
  const privateKey = normalizePrivateKey(process.env.FIREBASE_PRIVATE_KEY);

  if (!clientEmail || !privateKey) {
    throw new Error(
      "FIREBASE_CLIENT_EMAIL or FIREBASE_PRIVATE_KEY is missing. Configure service account variables."
    );
  }

  cachedAdminApp = initializeApp({
    credential: cert({
      projectId,
      clientEmail,
      privateKey,
    }),
    projectId,
  });

  return cachedAdminApp;
}

export async function getAdminAuth(): Promise<Auth> {
  const [{ getAuth }, app] = await Promise.all([
    import("firebase-admin/auth"),
    getFirebaseAdminApp(),
  ]);
  return getAuth(app);
}

export async function getAdminDb(): Promise<Firestore> {
  if (cachedDb) return cachedDb;
  const [{ getFirestore }, app] = await Promise.all([
    import("firebase-admin/firestore"),
    getFirebaseAdminApp(),
  ]);
  const db = getFirestore(app);
  try {
    db.settings({ ignoreUndefinedProperties: true });
  } catch {
    // Ignore if settings were already initialized on this instance
  }
  cachedDb = db;
  return db;
}

import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { verifySuperAdminPassword } from "@/lib/admin-auth";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  ALLOWED_EMAIL_DOMAIN,
  SESSION_COOKIE_NAME,
} from "@/lib/constants";
import { getRepository } from "@/lib/db";
import { DomainError } from "@/lib/db/repository";
import {
  getFirebasePrivateKey,
  getMySqlConfig,
  getPostgresConnectionString,
} from "@/lib/firebase-env";
import {
  getAdminAuth,
  isFirebaseAdminConfigured,
} from "@/lib/firebase-admin";
import type { SessionUser } from "@/lib/types";
import {
  isSuperAdminEmail,
  isValidCompanyEmail,
  normalizeEmail,
} from "@/lib/validation";

const SESSION_DURATION_MS = 5 * 24 * 60 * 60 * 1000; // 5 days
const EMAIL_TOKEN_PREFIX = "hbss1.";

const globalForSecret = globalThis as unknown as {
  __hbSessionSecret?: string;
};

function getSessionSigningSecret(): string {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16) {
    return process.env.SESSION_SECRET;
  }
  // Derive a consistent, strong HMAC key across serverless instances from private server DB credentials if present
  const mysqlCfg = getMySqlConfig();
  const serverCredential =
    getFirebasePrivateKey() ||
    getPostgresConnectionString() ||
    (mysqlCfg ? JSON.stringify(mysqlCfg) : undefined);
  if (serverCredential) {
    const derived = createHmac("sha256", "hb-secret-santa-session-key-v1")
      .update(serverCredential)
      .digest("hex");
    globalForSecret.__hbSessionSecret = derived;
    return derived;
  }
  if (globalForSecret.__hbSessionSecret) {
    return globalForSecret.__hbSessionSecret;
  }
  const secretPath = process.env.VERCEL
    ? path.join(os.tmpdir(), "hb-secret-santa-2026", ".session-secret")
    : path.join(process.cwd(), ".data", ".session-secret");
  try {
    const existing = fs.readFileSync(secretPath, "utf8").trim();
    if (existing.length >= 32) {
      globalForSecret.__hbSessionSecret = existing;
      return existing;
    }
  } catch {
    // Generate once and persist locally
  }
  const generated = randomBytes(32).toString("hex");
  try {
    fs.mkdirSync(path.dirname(secretPath), { recursive: true });
    fs.writeFileSync(secretPath, generated, { encoding: "utf8", mode: 0o600 });
  } catch {
    // Ignore read-only filesystem edge cases
  }
  globalForSecret.__hbSessionSecret = generated;
  return generated;
}

interface SignedEmailSessionPayload {
  uid: string;
  email: string;
  exp: number;
}

function signEmailSessionPayload(payload: SignedEmailSessionPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const sig = createHmac("sha256", getSessionSigningSecret())
    .update(encoded)
    .digest("base64url");
  return `${EMAIL_TOKEN_PREFIX}${encoded}.${sig}`;
}

function verifyEmailSessionCookie(
  token: string
): SignedEmailSessionPayload | null {
  if (!token.startsWith(EMAIL_TOKEN_PREFIX)) return null;
  const rest = token.slice(EMAIL_TOKEN_PREFIX.length);
  const dotIdx = rest.indexOf(".");
  if (dotIdx <= 0) return null;

  const encoded = rest.slice(0, dotIdx);
  const providedSig = rest.slice(dotIdx + 1);
  const expectedSig = createHmac("sha256", getSessionSigningSecret())
    .update(encoded)
    .digest("base64url");

  const a = Buffer.from(providedSig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as SignedEmailSessionPayload;
    if (!parsed.email || !parsed.uid || typeof parsed.exp !== "number") {
      return null;
    }
    if (Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function formatNameFromCompanyEmail(email: string): string {
  const local = email.split("@")[0] || "Colleague";
  return local
    .split(/[._-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export { verifySuperAdminPassword };

export async function createEmailIdSession(
  rawEmail: string,
  adminPassword?: string
): Promise<{
  sessionCookie: string;
  sessionUser: SessionUser;
}> {
  const normalizedEmail = normalizeEmail(rawEmail);
  if (!isValidCompanyEmail(normalizedEmail)) {
    throw new DomainError(
      `Unauthorized email domain. Please enter an official @${ALLOWED_EMAIL_DOMAIN} email address.`,
      403,
      "UNAUTHORIZED_DOMAIN"
    );
  }

  const isAdmin = isSuperAdminEmail(normalizedEmail);
  if (isAdmin) {
    if (!adminPassword || !adminPassword.trim()) {
      throw new DomainError(
        "Admin password is required to access Santa's Control Room.",
        401,
        "ADMIN_PASSWORD_REQUIRED"
      );
    }
    if (!verifySuperAdminPassword(adminPassword)) {
      throw new DomainError(
        "Incorrect admin password. Please try again.",
        401,
        "INVALID_ADMIN_PASSWORD"
      );
    }
  }

  const role = isAdmin ? "SUPER_ADMIN" : "EMPLOYEE";
  const uid = `email:${normalizedEmail}`;
  const derivedName = formatNameFromCompanyEmail(normalizedEmail);

  const repo = getRepository();
  const { user, employee } = await repo.resolveOrProvisionEmployeeOnLogin({
    uid,
    email: normalizedEmail,
    name: derivedName,
    photoURL: null,
    role,
  });

  const sessionCookie = signEmailSessionPayload({
    uid,
    email: normalizedEmail,
    exp: Date.now() + SESSION_DURATION_MS,
  });

  return {
    sessionCookie,
    sessionUser: {
      uid: user.uid,
      email: user.email,
      name: user.name,
      photoURL: user.photoURL,
      role,
      emailVerified: true,
      employee,
    },
  };
}

export async function createAuthenticatedSession(idToken: string): Promise<{
  sessionCookie: string;
  sessionUser: SessionUser;
}> {
  if (!isFirebaseAdminConfigured()) {
    throw new DomainError(
      "Firebase Google Sign-In is not configured. Please sign in with your company email ID.",
      503,
      "FIREBASE_NOT_CONFIGURED"
    );
  }

  const adminAuth = await getAdminAuth();
  const decoded = await adminAuth.verifyIdToken(idToken, true);

  if (!decoded.email || !decoded.email_verified) {
    throw new DomainError(
      "Your email address is not verified. Only verified company Google accounts are permitted.",
      403,
      "EMAIL_NOT_VERIFIED"
    );
  }

  const normalizedEmail = normalizeEmail(decoded.email);
  if (!isValidCompanyEmail(normalizedEmail)) {
    throw new DomainError(
      `Unauthorized email domain. Only official @${ALLOWED_EMAIL_DOMAIN} accounts are allowed.`,
      403,
      "UNAUTHORIZED_DOMAIN"
    );
  }

  const role = isSuperAdminEmail(normalizedEmail) ? "SUPER_ADMIN" : "EMPLOYEE";

  const repo = getRepository();
  const { user, employee } = await repo.resolveOrProvisionEmployeeOnLogin({
    uid: decoded.uid,
    email: normalizedEmail,
    name:
      (typeof decoded.name === "string" && decoded.name.trim()) ||
      formatNameFromCompanyEmail(normalizedEmail),
    photoURL: typeof decoded.picture === "string" ? decoded.picture : null,
    role,
  });

  const sessionCookie = await adminAuth.createSessionCookie(idToken, {
    expiresIn: SESSION_DURATION_MS,
  });

  return {
    sessionCookie,
    sessionUser: {
      uid: user.uid,
      email: user.email,
      name: user.name,
      photoURL: user.photoURL,
      role,
      emailVerified: true,
      employee,
    },
  };
}

export async function getServerSession(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const rawCookie = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!rawCookie) return null;

  let uid: string;
  let normalizedEmail: string;
  let decodedName: string | null = null;
  let decodedPicture: string | null = null;

  if (rawCookie.startsWith(EMAIL_TOKEN_PREFIX)) {
    const payload = verifyEmailSessionCookie(rawCookie);
    if (!payload) return null;
    uid = payload.uid;
    normalizedEmail = normalizeEmail(payload.email);
  } else {
    if (!isFirebaseAdminConfigured()) return null;
    try {
      const adminAuth = await getAdminAuth();
      const decoded = await adminAuth.verifySessionCookie(rawCookie, true);
      if (!decoded.email || !decoded.email_verified) return null;
      uid = decoded.uid;
      normalizedEmail = normalizeEmail(decoded.email);
      decodedName = typeof decoded.name === "string" ? decoded.name : null;
      decodedPicture =
        typeof decoded.picture === "string" ? decoded.picture : null;
    } catch {
      return null;
    }
  }

  if (!isValidCompanyEmail(normalizedEmail)) {
    return null;
  }

  const role = isSuperAdminEmail(normalizedEmail)
    ? "SUPER_ADMIN"
    : "EMPLOYEE";

  try {
    const repo = getRepository();
    let employee = await repo.getEmployeeByEmail(normalizedEmail);
    const event = await repo.getEventConfig();

    if (employee && !employee.active) {
      return null;
    }

    if (
      event.invitedOnlyMode &&
      role !== "SUPER_ADMIN" &&
      (!employee || !employee.invited)
    ) {
      return null;
    }

    if (!employee) {
      const provisioned = await repo.resolveOrProvisionEmployeeOnLogin({
        uid,
        email: normalizedEmail,
        name: decodedName || formatNameFromCompanyEmail(normalizedEmail),
        photoURL: decodedPicture,
        role,
      });
      employee = provisioned.employee;
    }

    return {
      uid,
      email: normalizedEmail,
      name:
        employee?.name ||
        decodedName ||
        formatNameFromCompanyEmail(normalizedEmail),
      photoURL: decodedPicture,
      role,
      emailVerified: true,
      employee,
    };
  } catch {
    return null;
  }
}

export async function requireAuthenticatedUser(): Promise<SessionUser> {
  const session = await getServerSession();
  if (!session) {
    throw new DomainError(
      "Authentication required. Please sign in with your @hiddenbrains.in account.",
      401,
      "UNAUTHORIZED"
    );
  }
  return session;
}

export async function requireSuperAdmin(): Promise<SessionUser> {
  const session = await requireAuthenticatedUser();
  if (session.role !== "SUPER_ADMIN" || !isSuperAdminEmail(session.email)) {
    throw new DomainError(
      "Forbidden: Santa's Control Room is restricted to the Super Admin organizer.",
      403,
      "FORBIDDEN"
    );
  }
  return session;
}

export function setSessionCookieOnResponse(
  res: NextResponse,
  sessionCookie: string,
  isSecure = Boolean(process.env.VERCEL)
): void {
  res.cookies.set(SESSION_COOKIE_NAME, sessionCookie, {
    httpOnly: true,
    secure: isSecure,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DURATION_MS / 1000,
  });
}

export function clearSessionCookieOnResponse(
  res: NextResponse,
  isSecure = Boolean(process.env.VERCEL)
): void {
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    secure: isSecure,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

export function handleApiError(error: unknown): NextResponse {
  if (error instanceof DomainError) {
    return NextResponse.json(
      { error: error.message, code: error.code },
      { status: error.statusCode }
    );
  }
  console.error(
    "[HB Secret Santa API Error]",
    error instanceof Error ? error.message : "Unknown error"
  );
  return NextResponse.json(
    { error: "An unexpected server error occurred.", code: "INTERNAL_ERROR" },
    { status: 500 }
  );
}

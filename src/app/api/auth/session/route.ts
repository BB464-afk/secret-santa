import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  clearSessionCookieOnResponse,
  createAuthenticatedSession,
  createEmailIdSession,
  getServerSession,
  handleApiError,
  setSessionCookieOnResponse,
} from "@/lib/auth-server";
import { SESSION_COOKIE_NAME } from "@/lib/constants";
import { getAdminAuth, isFirebaseAdminConfigured } from "@/lib/firebase-admin";
import { checkRateLimit, getRequestIp } from "@/lib/rate-limit";
import { isSuperAdminEmail } from "@/lib/validation";

const sessionBodySchema = z.union([
  z.object({
    email: z.string().trim().min(3, "Please enter your company email address."),
    password: z.string().optional(),
  }),
  z.object({
    idToken: z.string().min(20, "Invalid authentication token."),
  }),
]);

export async function GET() {
  try {
    const session = await getServerSession();
    if (!session) {
      return NextResponse.json({ authenticated: false, user: null });
    }
    return NextResponse.json({ authenticated: true, user: session });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const ip = getRequestIp(request.headers);
    const limit = checkRateLimit(`auth:${ip}`, 30, 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        {
          error: "Too many sign-in attempts. Please wait a moment and try again.",
          code: "RATE_LIMITED",
        },
        { status: 429 }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = sessionBodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ||
            "Please provide a valid @hiddenbrains.in email address.",
          code: "BAD_REQUEST",
        },
        { status: 400 }
      );
    }

    if ("email" in parsed.data && isSuperAdminEmail(parsed.data.email)) {
      const adminLimit = checkRateLimit(`admin-auth:${ip}`, 10, 5 * 60_000);
      if (!adminLimit.allowed) {
        return NextResponse.json(
          {
            error:
              "Too many admin sign-in attempts. Please wait a few minutes before trying again.",
            code: "RATE_LIMITED",
          },
          { status: 429 }
        );
      }
    }

    const { sessionCookie, sessionUser } =
      "email" in parsed.data
        ? await createEmailIdSession(parsed.data.email, parsed.data.password)
        : await createAuthenticatedSession(parsed.data.idToken);

    const isHttps =
      request.headers.get("x-forwarded-proto") === "https" ||
      request.url.startsWith("https://") ||
      Boolean(process.env.VERCEL);

    const response = NextResponse.json({
      authenticated: true,
      user: sessionUser,
    });
    setSessionCookieOnResponse(response, sessionCookie, isHttps);
    return response;
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(request: Request) {
  try {
    const cookieStore = await cookies();
    const existing = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (existing && !existing.startsWith("hbss1.") && isFirebaseAdminConfigured()) {
      try {
        const adminAuth = await getAdminAuth();
        const decoded = await adminAuth.verifySessionCookie(existing);
        await adminAuth.revokeRefreshTokens(decoded.sub);
      } catch {
        // Ignore expired/invalid cookie during logout
      }
    }
    const isHttps =
      request.headers.get("x-forwarded-proto") === "https" ||
      request.url.startsWith("https://") ||
      Boolean(process.env.VERCEL);
    const response = NextResponse.json({ ok: true });
    clearSessionCookieOnResponse(response, isHttps);
    return response;
  } catch (err) {
    return handleApiError(err);
  }
}

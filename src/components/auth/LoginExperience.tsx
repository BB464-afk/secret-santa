"use client";

import { useId, useState } from "react";
import { signInWithPopup, signOut } from "firebase/auth";
import { motion, useReducedMotion } from "framer-motion";
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { SUPER_ADMIN_EMAIL } from "@/lib/constants";
import {
  createCompanyGoogleProvider,
  getFirebaseClientAuth,
} from "@/lib/firebase-client";
import { formatEventDateDisplay } from "@/lib/message-generator";
import { isValidCompanyEmail } from "@/lib/validation";
import {
  FairyLightsGarland,
  WrappedGiftIllustration,
} from "@/components/festive/ChristmasIllustrations";
import { HiddenBrainsMark } from "@/components/festive/HiddenBrainsMark";
import { LiveCountdown } from "@/components/festive/LiveCountdown";
import { SnowfallCanvas } from "@/components/festive/SnowfallCanvas";

interface LoginExperienceProps {
  event: {
    name: string;
    tagline: string;
    eventDate: string;
    timezone: string;
    registrationOpen: boolean;
    giftBudgetInr: number | null;
    instructions: string;
  };
  googleSignInEnabled: boolean;
  vercelMissingDb?: boolean;
}

export function LoginExperience({
  event,
  googleSignInEnabled,
  vercelMissingDb = false,
}: LoginExperienceProps) {
  const shouldReduceMotion = useReducedMotion();
  const emailInputId = useId();
  const emailErrorId = useId();
  const passwordInputId = useId();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [requirePasswordPrompt, setRequirePasswordPrompt] = useState(false);
  const [touched, setTouched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isSuperAdminAttempt =
    requirePasswordPrompt ||
    email.trim().toLowerCase() === SUPER_ADMIN_EMAIL;

  const formattedDate = formatEventDateDisplay(event.eventDate, event.timezone);

  const validateEmailValue = (value: string): string | null => {
    const trimmed = value.trim().toLowerCase();
    if (!trimmed) {
      return "Please enter your official @hiddenbrains.in email ID.";
    }
    if (!isValidCompanyEmail(trimmed)) {
      return "Only official @hiddenbrains.in company email IDs are permitted.";
    }
    return null;
  };

  const inlineEmailError = touched ? validateEmailValue(email) : null;

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    setError(null);

    const validationMsg = validateEmailValue(email);
    if (validationMsg) {
      setError(validationMsg);
      return;
    }

    if (isSuperAdminAttempt && !password) {
      setError("Please enter the organizer admin password to continue.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          ...(isSuperAdminAttempt ? { password } : {}),
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.code === "ADMIN_PASSWORD_REQUIRED") {
          setRequirePasswordPrompt(true);
        }
        setError(
          data.error ||
            "Access denied. Please use an authorized @hiddenbrains.in email ID."
        );
        setLoading(false);
        return;
      }

      if (data.user?.role === "SUPER_ADMIN") {
        window.location.assign("/admin");
      } else {
        window.location.assign("/wishlist");
      }
    } catch {
      setError("Network error while signing in. Please try again.");
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setLoading(true);
    try {
      const auth = getFirebaseClientAuth();
      const provider = createCompanyGoogleProvider();
      const credential = await signInWithPopup(auth, provider);
      const idToken = await credential.user.getIdToken(true);

      const res = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        await signOut(auth).catch(() => undefined);
        setError(
          data.error ||
            "Sign-in was rejected. Please use your verified @hiddenbrains.in company account."
        );
        setLoading(false);
        return;
      }

      if (data.user?.role === "SUPER_ADMIN") {
        window.location.assign("/admin");
      } else {
        window.location.assign("/wishlist");
      }
    } catch (err) {
      const message =
        err instanceof Error && err.message.includes("popup-closed-by-user")
          ? "Sign-in window was closed before completing authentication."
          : err instanceof Error
          ? err.message
          : "Unable to sign in right now. Please try again.";
      setError(message);
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-gradient-to-b from-[#10221C] via-[#123C2D] to-[#10221C] text-[#FFF8ED]">
      <FairyLightsGarland />
      <SnowfallCanvas />

      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 h-96 w-[44rem] -translate-x-1/2 rounded-full bg-[#D4AF37]/10 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 right-0 h-80 w-80 rounded-full bg-[#A61B29]/15 blur-3xl"
      />

      <main
        id="main-content"
        className="relative z-20 mx-auto flex min-h-screen max-w-6xl flex-col justify-between px-4 pb-10 pt-14 sm:px-6 lg:px-8"
      >
        <header className="flex flex-wrap items-center justify-between gap-4">
          <HiddenBrainsMark variant="light" />
          <div className="inline-flex items-center gap-2 rounded-full border border-[#D4AF37]/40 bg-[#10221C]/70 px-3.5 py-1.5 text-xs font-medium text-[#FFF8ED]">
            <Calendar className="h-3.5 w-3.5 text-[#D4AF37]" aria-hidden="true" />
            <span>{formattedDate}</span>
          </div>
        </header>

        <section className="my-auto grid items-center gap-10 py-10 lg:grid-cols-12 lg:gap-12">
          <motion.div
            initial={shouldReduceMotion ? false : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55 }}
            className="lg:col-span-7"
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-[#D4AF37]/40 bg-[#A61B29]/25 px-3.5 py-1 text-xs font-semibold uppercase tracking-wider text-[#FFF8ED]">
              <Sparkles className="h-3.5 w-3.5 text-[#D4AF37]" aria-hidden="true" />
              <span>Hidden Brains Holiday Exchange</span>
            </div>

            <h1 className="mt-5 font-display text-4xl font-bold leading-tight tracking-tight text-[#FFF8ED] sm:text-5xl lg:text-6xl">
              {event.name}
            </h1>

            <p className="mt-4 max-w-xl text-lg font-medium text-[#D4AF37] sm:text-xl">
              {event.tagline}
            </p>

            <p className="mt-4 max-w-xl text-sm leading-relaxed text-[#A8BDAE] sm:text-base">
              {event.instructions ||
                "Step inside Santa's workshop to share your availability and holiday wishlist with your anonymous Hidden Brains Secret Santa."}
            </p>

            <div className="mt-8 max-w-md">
              <p className="mb-2.5 text-xs font-semibold uppercase tracking-widest text-[#A8BDAE]">
                Countdown to Gift Exchange · IST
              </p>
              <LiveCountdown
                eventDate={event.eventDate}
                timezone={event.timezone}
              />
            </div>
          </motion.div>

          <motion.div
            initial={shouldReduceMotion ? false : { opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="lg:col-span-5"
          >
            <div className="relative overflow-hidden rounded-3xl border border-[#D4AF37]/45 bg-[#FFF8ED] p-6 text-[#10221C] shadow-2xl sm:p-8">
              <div
                aria-hidden="true"
                className="absolute inset-x-0 top-0 h-2 bg-gradient-to-r from-[#A61B29] via-[#D4AF37] to-[#123C2D]"
              />

              <div className="flex flex-col items-center text-center">
                <WrappedGiftIllustration className="h-28 w-28" />

                <h2 className="mt-2 font-display text-2xl font-bold text-[#123C2D]">
                  Unwrap Your Invitation
                </h2>
                <p className="mt-1.5 text-sm text-[#10221C]/75">
                  Enter your official Hidden Brains email ID to continue.
                </p>

                {vercelMissingDb && (
                  <div
                    role="alert"
                    className="mt-4 w-full space-y-1.5 rounded-xl border border-[#A61B29]/40 bg-[#A61B29]/10 p-3.5 text-left text-xs text-[#A61B29]"
                  >
                    <p className="font-bold">
                      Database Not Connected on Vercel
                    </p>
                    <p className="leading-relaxed text-[#10221C]/85">
                      Vercel has no persistent disk. Connect a database so
                      logins and wishlists work and persist:
                    </p>
                    <ul className="list-disc space-y-0.5 pl-4 text-[#10221C]/85">
                      <li>
                        <strong>Fastest (Vercel Storage):</strong> In Vercel
                        Dashboard → <strong>Storage → Create Database → Neon /
                        Postgres</strong> → Connect to Project, then Redeploy.
                      </li>
                      <li>
                        <strong>Or Cloud MySQL / Firebase:</strong> Add{" "}
                        <code>MYSQL_URL</code> (or <code>FIREBASE_PROJECT_ID</code>,{" "}
                        <code>FIREBASE_CLIENT_EMAIL</code>,{" "}
                        <code>FIREBASE_PRIVATE_KEY</code>) in Vercel Environment
                        Variables, then Redeploy.
                      </li>
                    </ul>
                  </div>
                )}

                <form
                  onSubmit={handleEmailSubmit}
                  noValidate
                  className="mt-5 w-full space-y-3 text-left"
                >
                  <div>
                    <label
                      htmlFor={emailInputId}
                      className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#123C2D]"
                    >
                      Company Email ID
                    </label>
                    <div className="relative">
                      <Mail
                        className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#123C2D]/55"
                        aria-hidden="true"
                      />
                      <input
                        id={emailInputId}
                        name="email"
                        type="email"
                        required
                        autoComplete="email"
                        autoCorrect="off"
                        autoCapitalize="none"
                        spellCheck={false}
                        enterKeyHint="go"
                        value={email}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          setRequirePasswordPrompt(false);
                          if (error) setError(null);
                        }}
                        onBlur={() => setTouched(true)}
                        aria-invalid={Boolean(inlineEmailError || error)}
                        aria-describedby={
                          inlineEmailError || error ? emailErrorId : undefined
                        }
                        placeholder="your.name@hiddenbrains.in"
                        className={`min-h-[48px] w-full rounded-2xl border bg-white pl-10 pr-4 text-base text-[#10221C] placeholder:text-[#10221C]/40 ${
                          inlineEmailError || error
                            ? "border-[#A61B29]"
                            : "border-[#123C2D]/25 focus:border-[#D4AF37]"
                        }`}
                      />
                    </div>
                  </div>

                  {isSuperAdminAttempt && (
                    <div>
                      <label
                        htmlFor={passwordInputId}
                        className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#123C2D]"
                      >
                        Organizer Admin Password
                      </label>
                      <div className="relative">
                        <KeyRound
                          className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A61B29]"
                          aria-hidden="true"
                        />
                        <input
                          id={passwordInputId}
                          name="password"
                          type={showPassword ? "text" : "password"}
                          required
                          autoComplete="current-password"
                          enterKeyHint="go"
                          value={password}
                          onChange={(e) => {
                            setPassword(e.target.value);
                            if (error) setError(null);
                          }}
                          placeholder="Enter admin password"
                          className="min-h-[48px] w-full rounded-2xl border border-[#123C2D]/25 bg-white pl-10 pr-12 text-base text-[#10221C] placeholder:text-[#10221C]/40 focus:border-[#D4AF37]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-pressed={showPassword}
                          aria-label={
                            showPassword ? "Hide password" : "Show password"
                          }
                          className="absolute right-2 top-1/2 inline-flex min-h-[36px] min-w-[36px] -translate-y-1/2 items-center justify-center rounded-xl text-[#123C2D]/70 hover:bg-[#123C2D]/10 hover:text-[#123C2D]"
                        >
                          {showPassword ? (
                            <EyeOff className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <Eye className="h-4 w-4" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </div>
                  )}

                  {(inlineEmailError || error) && (
                    <div
                      id={emailErrorId}
                      role="alert"
                      className="flex items-start gap-2 rounded-xl border border-[#A61B29]/35 bg-[#A61B29]/10 p-3 text-xs font-semibold text-[#A61B29]"
                    >
                      <AlertCircle
                        className="mt-0.5 h-4 w-4 shrink-0"
                        aria-hidden="true"
                      />
                      <span>{error || inlineEmailError}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#123C2D] px-6 py-3 text-base font-semibold text-[#FFF8ED] shadow-lg transition-all hover:bg-[#10221C] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-65"
                  >
                    <span>
                      {loading ? "Entering Santa's Workshop..." : "Continue"}
                    </span>
                    <ArrowRight className="h-4 w-4 text-[#D4AF37]" aria-hidden="true" />
                  </button>
                </form>

                {googleSignInEnabled && (
                  <div className="mt-4 w-full">
                    <div className="my-3 flex items-center gap-2 text-[11px] uppercase tracking-wider text-[#10221C]/45">
                      <span className="h-px flex-1 bg-[#123C2D]/15" />
                      <span>or</span>
                      <span className="h-px flex-1 bg-[#123C2D]/15" />
                    </div>
                    <button
                      type="button"
                      onClick={handleGoogleSignIn}
                      disabled={loading}
                      className="flex min-h-[44px] w-full items-center justify-center gap-2.5 rounded-xl border border-[#123C2D]/25 bg-white px-4 py-2.5 text-xs font-semibold text-[#123C2D] transition-colors hover:bg-[#123C2D]/5 disabled:opacity-60"
                    >
                      <span>Sign in with Google Workspace</span>
                    </button>
                  </div>
                )}

                <div className="mt-5 flex w-full items-start gap-2.5 rounded-xl border border-[#123C2D]/15 bg-[#123C2D]/5 p-3 text-left text-xs text-[#10221C]/80">
                  <ShieldCheck
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#123C2D]"
                    aria-hidden="true"
                  />
                  <span>
                    <strong>Official email only:</strong> Only{" "}
                    <code className="rounded bg-white px-1 py-0.5 font-mono text-[11px] font-semibold text-[#123C2D]">
                      @hiddenbrains.in
                    </code>{" "}
                    company email IDs are permitted. Personal Gmail and external
                    domains are rejected.
                  </span>
                </div>

                <div className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-[#10221C]/60">
                  <Lock className="h-3 w-3" aria-hidden="true" />
                  <span>
                    Your wishlist is private and never shared with coworkers.
                  </span>
                </div>
              </div>
            </div>
          </motion.div>
        </section>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[#D4AF37]/20 pt-5 text-xs text-[#A8BDAE]">
          <p>© 2026 Hidden Brains · {event.name}</p>
          <p>All times in Asia/Kolkata (IST)</p>
        </footer>
      </main>
    </div>
  );
}

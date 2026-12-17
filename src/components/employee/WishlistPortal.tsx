"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import confetti from "canvas-confetti";
import { signOut } from "firebase/auth";
import { motion, useReducedMotion } from "framer-motion";
import {
  AlertCircle,
  Calendar,
  Check,
  CheckCircle2,
  ExternalLink,
  Gift,
  HeartHandshake,
  IndianRupee,
  LayoutDashboard,
  Link2,
  LogOut,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  getFirebaseClientAuth,
  isFirebaseClientConfigured,
} from "@/lib/firebase-client";
import {
  formatEventDateDisplay,
  formatInrBudget,
} from "@/lib/message-generator";
import type {
  AvailabilityStatus,
  Employee,
  EmployeeResponse,
  GiftCategory,
  UserRole,
  WishlistLink,
} from "@/lib/types";
import { validateWishlistUrl } from "@/lib/validation";
import { CategoryIcon } from "@/components/festive/CategoryIcon";
import {
  FairyLightsGarland,
  FestiveOrnamentDivider,
  WrappedGiftIllustration,
} from "@/components/festive/ChristmasIllustrations";
import { HiddenBrainsMark } from "@/components/festive/HiddenBrainsMark";
import { SnowfallCanvas } from "@/components/festive/SnowfallCanvas";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useToast } from "@/components/ui/ToastProvider";

interface WishlistPortalProps {
  user: {
    name: string;
    email: string;
    role: UserRole;
  };
  employee: Employee;
  event: {
    id: string;
    name: string;
    tagline: string;
    eventDate: string;
    timezone: string;
    giftBudgetInr: number | null;
    submissionDeadline: string | null;
    registrationOpen: boolean;
    editingOpen: boolean;
    instructions: string;
  };
  categories: GiftCategory[];
  initialResponse: EmployeeResponse | null;
}

type ViewMode = "form" | "summary" | "success";

interface LinkDraft {
  id: string;
  title: string;
  url: string;
  error?: string;
}

function formatIstTimestamp(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Asia/Kolkata",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function WishlistPortal({
  user,
  employee,
  event,
  categories,
  initialResponse,
}: WishlistPortalProps) {
  const router = useRouter();
  const shouldReduceMotion = useReducedMotion();
  const { showToast } = useToast();

  const [savedResponse, setSavedResponse] = useState<EmployeeResponse | null>(
    initialResponse
  );
  const [viewMode, setViewMode] = useState<ViewMode>(
    initialResponse ? "summary" : "form"
  );
  const [confirmUpdateOpen, setConfirmUpdateOpen] = useState(false);

  // Form state
  const [availability, setAvailability] = useState<AvailabilityStatus | null>(
    initialResponse?.availability ?? null
  );
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<string[]>(
    initialResponse?.categoryIds ?? []
  );
  const [notes, setNotes] = useState<string>(initialResponse?.notes ?? "");
  const [links, setLinks] = useState<LinkDraft[]>(() =>
    initialResponse?.wishlistLinks?.length
      ? initialResponse.wishlistLinks.map((l, idx) => ({
          id: `init-${idx}`,
          title: l.title || "",
          url: l.url,
        }))
      : []
  );

  const [formErrors, setFormErrors] = useState<{
    availability?: string;
    categories?: string;
    submit?: string;
  }>({});
  const [submitting, setSubmitting] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const availabilityRef = useRef<HTMLFieldSetElement>(null);
  const categorySectionRef = useRef<HTMLFieldSetElement>(null);
  const errorBannerId = useId();
  const notesId = useId();

  const firstName = (employee.name || user.name).trim().split(/\s+/)[0] || "Friend";
  const formattedDate = formatEventDateDisplay(event.eventDate, event.timezone);
  const formattedBudget = formatInrBudget(event.giftBudgetInr);

  const [deadlinePassed, setDeadlinePassed] = useState(() =>
    Boolean(
      event.submissionDeadline &&
        Date.now() > new Date(event.submissionDeadline).getTime()
    )
  );

  useEffect(() => {
    if (!event.submissionDeadline) return;
    const deadlineMs = new Date(event.submissionDeadline).getTime();
    const timer = setInterval(() => {
      if (Date.now() > deadlineMs) {
        setDeadlinePassed(true);
        clearInterval(timer);
      }
    }, 15_000);
    return () => clearInterval(timer);
  }, [event.submissionDeadline]);

  const isAuthorizedSuperAdmin =
    user.role === "SUPER_ADMIN" &&
    user.email.trim().toLowerCase() === "bhoomi.barot@hiddenbrains.in";

  const isClosed = savedResponse
    ? !event.editingOpen || deadlinePassed
    : !event.registrationOpen || deadlinePassed;

  const prepopulateFromSaved = (resp: EmployeeResponse) => {
    setAvailability(resp.availability);
    setSelectedCategoryIds(resp.categoryIds || []);
    setNotes(resp.notes || "");
    setLinks(
      (resp.wishlistLinks || []).map((l, i) => ({
        id: `saved-${i}-${Date.now()}`,
        title: l.title || "",
        url: l.url,
      }))
    );
    setFormErrors({});
  };

  useEffect(() => {
    if (viewMode === "success" && !shouldReduceMotion) {
      try {
        confetti({
          particleCount: 70,
          spread: 68,
          origin: { y: 0.6 },
          colors: ["#123C2D", "#A61B29", "#D4AF37", "#FFF8ED"],
        });
      } catch {
        // Ignore confetti failures in headless browsers
      }
    }
  }, [viewMode, shouldReduceMotion]);

  const toggleCategory = (catId: string) => {
    setSelectedCategoryIds((prev) =>
      prev.includes(catId) ? prev.filter((id) => id !== catId) : [...prev, catId]
    );
    setFormErrors((prev) => ({ ...prev, categories: undefined }));
  };

  const addLinkRow = () => {
    if (links.length >= 15) {
      showToast({
        variant: "info",
        title: "Maximum wishlist links reached",
        description: "You can include up to 15 product links.",
      });
      return;
    }
    setLinks((prev) => [
      ...prev,
      { id: `link-${Date.now()}-${Math.random()}`, title: "", url: "" },
    ]);
  };

  const removeLinkRow = (id: string) => {
    setLinks((prev) => prev.filter((l) => l.id !== id));
  };

  const updateLinkField = (
    id: string,
    field: "title" | "url",
    value: string
  ) => {
    setLinks((prev) =>
      prev.map((l) =>
        l.id === id
          ? {
              ...l,
              [field]: value,
              error: field === "url" ? undefined : l.error,
            }
          : l
      )
    );
  };

  const validateLinkOnBlur = (id: string) => {
    setLinks((prev) =>
      prev.map((l) => {
        if (l.id !== id) return l;
        if (!l.url.trim()) return { ...l, error: undefined };
        const check = validateWishlistUrl(l.url);
        return { ...l, error: check.valid ? undefined : check.error };
      })
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || isClosed) return;

    const errors: typeof formErrors = {};
    if (!availability) {
      errors.availability = "Please let Santa know if you will be available.";
      setFormErrors(errors);
      availabilityRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }

    if (availability === "AVAILABLE" && selectedCategoryIds.length === 0) {
      errors.categories =
        "Please select at least one gift preference category.";
      setFormErrors(errors);
      categorySectionRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
      return;
    }

    let hasLinkError = false;
    const validatedDrafts = links.map((l) => {
      if (!l.url.trim()) return { ...l, error: undefined };
      const res = validateWishlistUrl(l.url);
      if (!res.valid) {
        hasLinkError = true;
        return { ...l, error: res.error };
      }
      return { ...l, url: res.normalizedUrl || l.url, error: undefined };
    });
    setLinks(validatedDrafts);

    if (hasLinkError) {
      setFormErrors({
        submit: "Please fix the highlighted product URL before submitting.",
      });
      return;
    }

    const cleanedLinks: WishlistLink[] = validatedDrafts
      .filter((l) => l.url.trim().length > 0)
      .map((l) => ({ title: l.title.trim(), url: l.url.trim() }));

    setFormErrors({});
    setSubmitting(true);

    try {
      const res = await fetch("/api/employee/wishlist", {
        method: savedResponse ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          availability,
          categoryIds: selectedCategoryIds,
          notes: notes.trim(),
          wishlistLinks: cleanedLinks,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFormErrors({
          submit:
            data.error || "Unable to save your response. Please try again.",
        });
        setSubmitting(false);
        return;
      }

      setSavedResponse(data.response);
      setViewMode("success");
      showToast({
        variant: "success",
        title: "Wishlist delivered!",
        description: "Your Secret Santa response has been safely saved.",
      });
      window.scrollTo({ top: 0, behavior: shouldReduceMotion ? "auto" : "smooth" });
    } catch {
      setFormErrors({
        submit: "Network error while saving your wishlist. Please try again.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/session", { method: "DELETE" });
      if (isFirebaseClientConfigured()) {
        await signOut(getFirebaseClientAuth()).catch(() => undefined);
      }
      router.push("/");
      router.refresh();
    } catch {
      setLoggingOut(false);
    }
  };

  const requestUpdateResponse = () => {
    if (savedResponse) {
      setConfirmUpdateOpen(true);
    } else {
      setViewMode("form");
    }
  };

  const confirmAndOpenEditor = () => {
    if (savedResponse) {
      prepopulateFromSaved(savedResponse);
    }
    setConfirmUpdateOpen(false);
    setViewMode("form");
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-gradient-to-b from-[#10221C] via-[#123C2D] to-[#10221C] text-[#FFF8ED]">
      <FairyLightsGarland />
      <SnowfallCanvas />

      <header className="relative z-20 border-b border-[#D4AF37]/25 bg-[#10221C]/75 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-4 pt-10 sm:px-6 sm:pt-11">
          <HiddenBrainsMark variant="light" />

          <div className="flex flex-wrap items-center gap-2.5">
            {isAuthorizedSuperAdmin && (
              <Link
                href="/admin"
                className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-[#D4AF37]/60 bg-[#D4AF37]/15 px-3.5 py-2 text-xs font-semibold text-[#FFF8ED] transition-colors hover:bg-[#D4AF37]/25"
              >
                <LayoutDashboard className="h-4 w-4 text-[#D4AF37]" aria-hidden="true" />
                <span>Santa&apos;s Control Room</span>
              </Link>
            )}

            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-[#FFF8ED]/25 bg-[#123C2D]/60 px-3.5 py-2 text-xs font-semibold text-[#FFF8ED] transition-colors hover:bg-[#A61B29] disabled:opacity-50"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{loggingOut ? "Signing out..." : "Logout"}</span>
            </button>
          </div>
        </div>
      </header>

      <main
        id="main-content"
        className="relative z-20 mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10"
      >
        {/* Personalized Greeting Hero */}
        <section className="mb-8 text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#D4AF37]/40 bg-[#10221C]/65 px-3.5 py-1 text-xs font-medium text-[#D4AF37]">
            <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{formattedDate}</span>
            {formattedBudget && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-0.5">
                  <IndianRupee className="h-3 w-3" aria-hidden="true" />
                  Budget: {formattedBudget}
                </span>
              </>
            )}
          </div>

          <h1 className="mt-4 font-display text-3xl font-bold text-[#FFF8ED] sm:text-4xl">
            Hey {firstName}! Santa has a little question for you.
          </h1>
          <p className="mx-auto mt-2 max-w-2xl text-sm text-[#A8BDAE] sm:text-base">
            Signed in as <span className="font-semibold text-[#FFF8ED]">{employee.email}</span>
            {employee.department ? ` · ${employee.department}` : ""}
          </p>
        </section>

        {/* Closure Banner */}
        {isClosed && (
          <div
            role="status"
            className="mb-6 flex items-start gap-3 rounded-2xl border border-[#D4AF37] bg-[#FFF8ED] p-4 text-[#10221C] shadow-lg"
          >
            <AlertCircle
              className="mt-0.5 h-5 w-5 shrink-0 text-[#A61B29]"
              aria-hidden="true"
            />
            <div className="text-sm">
              <p className="font-bold text-[#123C2D]">
                {deadlinePassed
                  ? "Submission deadline has passed"
                  : savedResponse
                  ? "Response editing is currently closed"
                  : "Secret Santa registration is currently closed"}
              </p>
              <p className="mt-0.5 text-[#10221C]/80">
                Please contact the Secret Santa organizer if you need any urgent
                changes.
              </p>
            </div>
          </div>
        )}

        {/* VIEW MODE: SUCCESS OR SAVED SUMMARY */}
        {(viewMode === "success" || viewMode === "summary") && savedResponse && (
          <motion.section
            initial={shouldReduceMotion ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="overflow-hidden rounded-3xl border border-[#D4AF37]/50 bg-[#FFF8ED] text-[#10221C] shadow-2xl"
          >
            <div className="h-2 bg-gradient-to-r from-[#123C2D] via-[#D4AF37] to-[#A61B29]" />
            <div className="p-6 sm:p-10">
              <div className="flex flex-col items-center text-center">
                <WrappedGiftIllustration
                  opened={viewMode === "success"}
                  className="h-36 w-36"
                />

                <div className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[#123C2D]/10 px-3 py-1 text-xs font-bold text-[#123C2D]">
                  <CheckCircle2 className="h-4 w-4 text-[#123C2D]" aria-hidden="true" />
                  <span>
                    {savedResponse.status === "UPDATED"
                      ? `Updated · Revision #${savedResponse.revision}`
                      : "Confirmed · Revision #1"}
                  </span>
                </div>

                <h2 className="mt-4 font-display text-2xl font-bold text-[#123C2D] sm:text-3xl">
                  {savedResponse.availability === "AVAILABLE"
                    ? "You're on Santa's list! Your wishlist has been safely delivered to Santa's workshop."
                    : savedResponse.categoryNames.length > 0 ||
                      savedResponse.notes ||
                      savedResponse.wishlistLinks.length > 0
                    ? "Thank you! Your availability and wishlist preferences have been recorded."
                    : "Thank you! Your availability response has been recorded."}
                </h2>

                <p className="mt-2 text-xs text-[#10221C]/70">
                  Last saved on {formatIstTimestamp(savedResponse.updatedAt)} (IST)
                </p>
              </div>

              <FestiveOrnamentDivider />

              <div className="space-y-5 rounded-2xl border border-[#123C2D]/15 bg-white/80 p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#123C2D]/10 pb-3">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#123C2D]/70">
                    Your Saved Response Summary
                  </span>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-bold ${
                      savedResponse.availability === "AVAILABLE"
                        ? "bg-[#123C2D] text-[#FFF8ED]"
                        : "bg-[#A61B29]/15 text-[#A61B29]"
                    }`}
                  >
                    {savedResponse.availability === "AVAILABLE"
                      ? "Available (Count me in!)"
                      : "Unavailable for 25 Dec 2026"}
                  </span>
                </div>

                {(savedResponse.categoryNames.length > 0 ||
                  savedResponse.notes ||
                  savedResponse.wishlistLinks.length > 0) && (
                  <>
                    {savedResponse.categoryNames.length > 0 && (
                      <div>
                        <h3 className="text-xs font-bold uppercase tracking-wider text-[#123C2D]/70">
                          Selected Gift Categories ({savedResponse.categoryNames.length})
                        </h3>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {savedResponse.categoryNames.map((name) => (
                            <span
                              key={name}
                              className="inline-flex items-center gap-1.5 rounded-full border border-[#D4AF37]/50 bg-[#FFF8ED] px-3 py-1 text-xs font-semibold text-[#123C2D]"
                            >
                              <Sparkles className="h-3 w-3 text-[#D4AF37]" aria-hidden="true" />
                              {name}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {savedResponse.notes && (
                      <div>
                        <h3 className="text-xs font-bold uppercase tracking-wider text-[#123C2D]/70">
                          A Little Note for Santa
                        </h3>
                        <p className="mt-1.5 whitespace-pre-wrap rounded-xl bg-[#FFF8ED] p-3.5 text-sm leading-relaxed text-[#10221C]">
                          {savedResponse.notes}
                        </p>
                      </div>
                    )}

                    {savedResponse.wishlistLinks.length > 0 && (
                      <div>
                        <h3 className="text-xs font-bold uppercase tracking-wider text-[#123C2D]/70">
                          Wishlist Links ({savedResponse.wishlistLinks.length})
                        </h3>
                        <ul className="mt-2 space-y-2">
                          {savedResponse.wishlistLinks.map((link, idx) => (
                            <li key={idx}>
                              <a
                                href={link.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-2 rounded-lg border border-[#123C2D]/15 bg-[#FFF8ED] px-3 py-2 text-sm font-medium text-[#123C2D] transition-colors hover:border-[#D4AF37] hover:bg-[#D4AF37]/10"
                              >
                                <Link2 className="h-4 w-4 shrink-0 text-[#A61B29]" aria-hidden="true" />
                                <span className="break-all">
                                  {link.title || link.url}
                                </span>
                                <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-60" aria-hidden="true" />
                              </a>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </>
                )}

                <div className="border-t border-[#123C2D]/10 pt-3 text-xs text-[#10221C]/65">
                  Originally submitted:{" "}
                  {formatIstTimestamp(savedResponse.submittedAt)} (IST)
                </div>
              </div>

              <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                {!isClosed && (
                  <button
                    type="button"
                    onClick={requestUpdateResponse}
                    className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl bg-[#123C2D] px-6 py-3 text-sm font-semibold text-[#FFF8ED] shadow-md transition-colors hover:bg-[#10221C]"
                  >
                    <Gift className="h-4 w-4 text-[#D4AF37]" aria-hidden="true" />
                    <span>Update My Response</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={loggingOut}
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl border border-[#123C2D]/25 bg-white px-6 py-3 text-sm font-semibold text-[#10221C] transition-colors hover:bg-[#123C2D]/5"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span>Logout</span>
                </button>
              </div>
            </div>
          </motion.section>
        )}

        {/* VIEW MODE: INTERACTIVE PARTICIPATION FORM */}
        {viewMode === "form" && (
          <motion.form
            initial={shouldReduceMotion ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            onSubmit={handleSubmit}
            noValidate
            aria-labelledby="wishlist-form-heading"
            className="overflow-hidden rounded-3xl border border-[#D4AF37]/50 bg-[#FFF8ED] text-[#10221C] shadow-2xl"
          >
            <div className="h-2 bg-gradient-to-r from-[#A61B29] via-[#D4AF37] to-[#123C2D]" />

            <div className="space-y-9 p-6 sm:p-10">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#123C2D]/10 pb-5">
                <div>
                  <h2
                    id="wishlist-form-heading"
                    className="font-display text-2xl font-bold text-[#123C2D]"
                  >
                    {savedResponse
                      ? "Update Your Secret Santa Wishlist"
                      : "Your Christmas Wishlist"}
                  </h2>
                  <p className="mt-1 text-sm text-[#10221C]/75">
                    {event.instructions}
                  </p>
                </div>

                {savedResponse && (
                  <button
                    type="button"
                    onClick={() => setViewMode("summary")}
                    className="min-h-[40px] rounded-xl border border-[#123C2D]/25 bg-white px-4 py-2 text-xs font-semibold text-[#123C2D] hover:bg-[#123C2D]/5"
                  >
                    Cancel Editing
                  </button>
                )}
              </div>

              {/* STEP 1: AVAILABILITY */}
              <fieldset ref={availabilityRef} className="space-y-4">
                <legend className="text-base font-bold text-[#123C2D] sm:text-lg">
                  Step 1 · Will you be available for Secret Santa on{" "}
                  {formattedDate}? <span className="text-[#A61B29]">*</span>
                </legend>

                <div className="grid gap-4 sm:grid-cols-2">
                  <label
                    className={`group relative flex cursor-pointer items-start gap-4 rounded-2xl border-2 p-5 transition-all ${
                      availability === "AVAILABLE"
                        ? "border-[#123C2D] bg-[#123C2D] text-[#FFF8ED] shadow-lg"
                        : "border-[#123C2D]/20 bg-white hover:border-[#D4AF37]"
                    }`}
                  >
                    <input
                      type="radio"
                      name="availability"
                      value="AVAILABLE"
                      checked={availability === "AVAILABLE"}
                      onChange={() => {
                        setAvailability("AVAILABLE");
                        setFormErrors((prev) => ({
                          ...prev,
                          availability: undefined,
                        }));
                      }}
                      disabled={isClosed}
                      className="visually-hidden"
                    />
                    <div
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                        availability === "AVAILABLE"
                          ? "bg-[#D4AF37] text-[#10221C]"
                          : "bg-[#123C2D]/10 text-[#123C2D]"
                      }`}
                    >
                      <Gift className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div>
                      <span className="block text-base font-bold">
                        Count me in!
                      </span>
                      <span
                        className={`mt-1 block text-xs ${
                          availability === "AVAILABLE"
                            ? "text-[#A8BDAE]"
                            : "text-[#10221C]/70"
                        }`}
                      >
                        I&apos;m excited to join the Secret Santa gift exchange.
                      </span>
                    </div>
                  </label>

                  <label
                    className={`group relative flex cursor-pointer items-start gap-4 rounded-2xl border-2 p-5 transition-all ${
                      availability === "UNAVAILABLE"
                        ? "border-[#A61B29] bg-[#A61B29] text-white shadow-lg"
                        : "border-[#123C2D]/20 bg-white hover:border-[#A61B29]/50"
                    }`}
                  >
                    <input
                      type="radio"
                      name="availability"
                      value="UNAVAILABLE"
                      checked={availability === "UNAVAILABLE"}
                      onChange={() => {
                        setAvailability("UNAVAILABLE");
                        setFormErrors((prev) => ({
                          ...prev,
                          availability: undefined,
                          categories: undefined,
                        }));
                      }}
                      disabled={isClosed}
                      className="visually-hidden"
                    />
                    <div
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                        availability === "UNAVAILABLE"
                          ? "bg-white/20 text-white"
                          : "bg-[#A61B29]/10 text-[#A61B29]"
                      }`}
                    >
                      <HeartHandshake className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div>
                      <span className="block text-base font-bold">
                        Unfortunately, I won&apos;t be available.
                      </span>
                      <span
                        className={`mt-1 block text-xs ${
                          availability === "UNAVAILABLE"
                            ? "text-white/85"
                            : "text-[#10221C]/70"
                        }`}
                      >
                        I won&apos;t be available on 25 Dec, but I can still fill out my preferences below.
                      </span>
                    </div>
                  </label>
                </div>

                {formErrors.availability && (
                  <p
                    role="alert"
                    className="flex items-center gap-1.5 text-xs font-semibold text-[#A61B29]"
                  >
                    <AlertCircle className="h-4 w-4" aria-hidden="true" />
                    {formErrors.availability}
                  </p>
                )}
              </fieldset>

              {/* STEPS 2–4: ALWAYS ACCESSIBLE EVEN IF EMPLOYEE IS UNAVAILABLE */}
              <>
                {/* STEP 2: GIFT PREFERENCES */}
                <fieldset ref={categorySectionRef} className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <legend className="text-base font-bold text-[#123C2D] sm:text-lg">
                      Step 2 · What kinds of gifts bring you joy?{" "}
                      {availability === "UNAVAILABLE" ? (
                        <span className="text-xs font-normal text-[#10221C]/65">
                          (optional)
                        </span>
                      ) : (
                        <span className="text-[#A61B29]">*</span>
                      )}
                    </legend>
                      <span
                        aria-live="polite"
                        className="rounded-full bg-[#123C2D]/10 px-3 py-1 text-xs font-bold text-[#123C2D]"
                      >
                        {selectedCategoryIds.length}{" "}
                        {selectedCategoryIds.length === 1
                          ? "category"
                          : "categories"}{" "}
                        selected
                      </span>
                    </div>

                    <p className="text-xs text-[#10221C]/75">
                      Pick as many categories as you like, with no limit!
                    </p>

                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {categories.map((cat) => {
                        const checked = selectedCategoryIds.includes(cat.id);
                        return (
                          <label
                            key={cat.id}
                            className={`relative flex cursor-pointer items-start gap-3 rounded-2xl border-2 p-3.5 transition-all ${
                              checked
                                ? "border-[#D4AF37] bg-[#123C2D] text-[#FFF8ED] shadow-md"
                                : "border-[#123C2D]/15 bg-white text-[#10221C] hover:border-[#D4AF37]/70 hover:bg-[#FFF8ED]"
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleCategory(cat.id)}
                              disabled={isClosed}
                              className="visually-hidden"
                            />
                            <div
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                                checked
                                  ? "bg-[#D4AF37] text-[#10221C]"
                                  : "bg-[#123C2D]/10 text-[#123C2D]"
                              }`}
                            >
                              <CategoryIcon
                                iconKey={cat.iconKey}
                                className="h-4 w-4"
                              />
                            </div>
                            <div className="min-w-0 flex-1 pr-5">
                              <span className="block text-sm font-semibold leading-snug">
                                {cat.name}
                              </span>
                              {cat.description && (
                                <span
                                  className={`mt-0.5 block text-[11px] leading-snug ${
                                    checked
                                      ? "text-[#A8BDAE]"
                                      : "text-[#10221C]/65"
                                  }`}
                                >
                                  {cat.description}
                                </span>
                              )}
                            </div>
                            {checked && (
                              <span
                                aria-hidden="true"
                                className="absolute right-3 top-3 flex h-5 w-5 items-center justify-center rounded-full bg-[#D4AF37] text-[#10221C]"
                              >
                                <Check className="h-3 w-3 stroke-[3]" />
                              </span>
                            )}
                          </label>
                        );
                      })}
                    </div>

                    {formErrors.categories && (
                      <p
                        role="alert"
                        className="flex items-center gap-1.5 text-xs font-semibold text-[#A61B29]"
                      >
                        <AlertCircle className="h-4 w-4" aria-hidden="true" />
                        {formErrors.categories}
                      </p>
                    )}
                  </fieldset>

                  {/* STEP 3: ADDITIONAL PREFERENCES */}
                  <div className="space-y-2">
                    <label
                      htmlFor={notesId}
                      className="block text-base font-bold text-[#123C2D] sm:text-lg"
                    >
                      Step 3 · A little note for Santa{" "}
                      <span className="text-xs font-normal text-[#10221C]/65">
                        (optional)
                      </span>
                    </label>
                    <p
                      id={`${notesId}-help`}
                      className="text-xs text-[#10221C]/75"
                    >
                      Feel free to also mention allergies, dietary notes, or items
                      you&apos;d prefer not to receive.
                    </p>
                    <textarea
                      id={notesId}
                      name="notes"
                      rows={4}
                      maxLength={2000}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      disabled={isClosed}
                      aria-describedby={`${notesId}-help`}
                      placeholder="Tell your Secret Santa about your favourite characters, colours, hobbies, specific preferences or anything that was not covered above."
                      className="w-full rounded-2xl border border-[#123C2D]/25 bg-white px-4 py-3 text-base text-[#10221C] placeholder:text-[#10221C]/45 focus:border-[#D4AF37]"
                    />
                  </div>

                  {/* STEP 4: WISHLIST LINKS */}
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-base font-bold text-[#123C2D] sm:text-lg">
                          Step 4 · Have something specific in mind?{" "}
                          <span className="text-xs font-normal text-[#10221C]/65">
                            (optional)
                          </span>
                        </h3>
                        <p className="mt-0.5 text-xs text-[#10221C]/75">
                          Add Amazon, Flipkart, or other secure HTTPS product
                          links. Wishlist links are suggestions, not guaranteed
                          purchases.
                        </p>
                      </div>
                    </div>

                    {links.length > 0 && (
                      <div className="space-y-3">
                        {links.map((item, idx) => (
                          <div
                            key={item.id}
                            className="rounded-2xl border border-[#123C2D]/15 bg-white p-4"
                          >
                            <div className="grid gap-3 sm:grid-cols-12">
                              <div className="sm:col-span-4">
                                <label
                                  htmlFor={`link-title-${item.id}`}
                                  className="mb-1 block text-xs font-semibold text-[#123C2D]"
                                >
                                  Product Name (optional)
                                </label>
                                <input
                                  id={`link-title-${item.id}`}
                                  type="text"
                                  maxLength={120}
                                  value={item.title}
                                  onChange={(e) =>
                                    updateLinkField(item.id, "title", e.target.value)
                                  }
                                  disabled={isClosed}
                                  placeholder={`Item #${idx + 1} name`}
                                  className="min-h-[44px] w-full rounded-xl border border-[#123C2D]/20 px-3 py-2 text-sm text-[#10221C]"
                                />
                              </div>
                              <div className="sm:col-span-7">
                                <label
                                  htmlFor={`link-url-${item.id}`}
                                  className="mb-1 block text-xs font-semibold text-[#123C2D]"
                                >
                                  Product URL (HTTPS)
                                </label>
                                <input
                                  id={`link-url-${item.id}`}
                                  type="url"
                                  value={item.url}
                                  onChange={(e) =>
                                    updateLinkField(item.id, "url", e.target.value)
                                  }
                                  onBlur={() => validateLinkOnBlur(item.id)}
                                  disabled={isClosed}
                                  autoCorrect="off"
                                  autoCapitalize="none"
                                  spellCheck={false}
                                  aria-invalid={Boolean(item.error)}
                                  aria-describedby={
                                    item.error ? `link-err-${item.id}` : undefined
                                  }
                                  placeholder="https://www.amazon.in/dp/..."
                                  className={`min-h-[44px] w-full rounded-xl border px-3 py-2 text-sm text-[#10221C] ${
                                    item.error
                                      ? "border-[#A61B29]"
                                      : "border-[#123C2D]/20"
                                  }`}
                                />
                                {item.error && (
                                  <p
                                    id={`link-err-${item.id}`}
                                    role="alert"
                                    className="mt-1 text-xs font-semibold text-[#A61B29]"
                                  >
                                    {item.error}
                                  </p>
                                )}
                              </div>
                              <div className="flex items-end sm:col-span-1">
                                <button
                                  type="button"
                                  onClick={() => removeLinkRow(item.id)}
                                  disabled={isClosed}
                                  aria-label={`Remove wishlist link ${idx + 1}`}
                                  className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl border border-[#A61B29]/25 text-[#A61B29] transition-colors hover:bg-[#A61B29]/10 sm:w-11"
                                >
                                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                                </button>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={addLinkRow}
                      disabled={isClosed}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-dashed border-[#123C2D]/35 bg-white px-4 py-2 text-sm font-semibold text-[#123C2D] transition-colors hover:border-[#D4AF37] hover:bg-[#D4AF37]/10 disabled:opacity-50"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      <span>Add Another Link</span>
                    </button>
                  </div>
                </>

              {/* STEP 5: SUBMIT */}
              <div className="space-y-4 border-t border-[#123C2D]/15 pt-6">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D4AF37]/40 bg-white/80 px-4 py-3 text-xs text-[#10221C]/80">
                  <span>
                    <strong className="text-[#123C2D]">Gift Exchange:</strong>{" "}
                    {formattedDate} (IST)
                  </span>
                  {formattedBudget && (
                    <span>
                      <strong className="text-[#123C2D]">
                        Configured Gift Budget:
                      </strong>{" "}
                      {formattedBudget}
                    </span>
                  )}
                </div>

                {formErrors.submit && (
                  <div
                    id={errorBannerId}
                    role="alert"
                    className="flex items-start gap-2.5 rounded-xl border border-[#A61B29]/40 bg-[#A61B29]/10 p-3.5 text-xs font-semibold text-[#A61B29]"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{formErrors.submit}</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-3">
                  <button
                    type="submit"
                    disabled={submitting || isClosed}
                    className="inline-flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-2xl bg-[#A61B29] px-7 py-3.5 text-base font-bold text-white shadow-lg transition-all hover:bg-[#8B1420] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                  >
                    <Sparkles className="h-5 w-5 text-[#D4AF37]" aria-hidden="true" />
                    <span>
                      {submitting
                        ? "Delivering to Santa's Workshop..."
                        : availability === "UNAVAILABLE" &&
                          selectedCategoryIds.length === 0 &&
                          !notes.trim() &&
                          links.every((l) => !l.url.trim())
                        ? "Submit my availability"
                        : "Send my wishlist to Santa"}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </motion.form>
        )}
      </main>

      <ConfirmDialog
        open={confirmUpdateOpen}
        title="Update Previous Response?"
        description="You have already submitted your Secret Santa preferences. Your new submission will supersede your previous response. Would you like to continue?"
        confirmLabel="Yes, Update My Response"
        cancelLabel="Keep Saved Response"
        onConfirm={confirmAndOpenEditor}
        onCancel={() => setConfirmUpdateOpen(false)}
      />
    </div>
  );
}

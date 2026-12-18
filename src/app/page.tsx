import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/auth-server";
import {
  APP_NAME,
  APP_TAGLINE,
  DEFAULT_EVENT_DATE,
  DEFAULT_EVENT_TIMEZONE,
} from "@/lib/constants";
import { getRepository } from "@/lib/db";
import {
  isFirebaseAdminConfigured,
  isFirebaseClientConfigured,
  isPersistentDatabaseConfigured,
} from "@/lib/firebase-env";
import { LoginExperience } from "@/components/auth/LoginExperience";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const session = await getServerSession();
  if (session) {
    if (session.role === "SUPER_ADMIN") {
      redirect("/admin");
    }
    redirect("/wishlist");
  }

  let event = {
    name: APP_NAME,
    tagline: APP_TAGLINE,
    eventDate: DEFAULT_EVENT_DATE,
    timezone: DEFAULT_EVENT_TIMEZONE,
    registrationOpen: true,
    giftBudgetInr: null as number | null,
    instructions:
      "Sign in with your official @hiddenbrains.in company email to confirm your availability and share your Christmas wishlist.",
  };

  try {
    const repo = getRepository();
    const cfg = await repo.getEventConfig();
    event = {
      name: cfg.name,
      tagline: cfg.tagline,
      eventDate: cfg.eventDate,
      timezone: cfg.timezone,
      registrationOpen: cfg.registrationOpen,
      giftBudgetInr: cfg.giftBudgetInr,
      instructions: cfg.instructions,
    };
  } catch (err) {
    console.error("[HomePage] Falling back to default event config:", err);
  }

  const googleSignInEnabled =
    isFirebaseAdminConfigured() && isFirebaseClientConfigured();
  const vercelMissingDb =
    Boolean(process.env.VERCEL) && !isPersistentDatabaseConfigured();

  return (
    <LoginExperience
      event={event}
      googleSignInEnabled={googleSignInEnabled}
      vercelMissingDb={vercelMissingDb}
    />
  );
}

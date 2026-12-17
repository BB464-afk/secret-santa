import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/auth-server";
import { getRepository } from "@/lib/db";
import { isFirebaseAdminConfigured } from "@/lib/firebase-admin";
import { isFirebaseClientConfigured } from "@/lib/firebase-client";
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

  const repo = getRepository();
  const cfg = await repo.getEventConfig();
  const googleSignInEnabled =
    isFirebaseAdminConfigured() && isFirebaseClientConfigured();

  return (
    <LoginExperience
      event={{
        name: cfg.name,
        tagline: cfg.tagline,
        eventDate: cfg.eventDate,
        timezone: cfg.timezone,
        registrationOpen: cfg.registrationOpen,
        giftBudgetInr: cfg.giftBudgetInr,
        instructions: cfg.instructions,
      }}
      googleSignInEnabled={googleSignInEnabled}
    />
  );
}

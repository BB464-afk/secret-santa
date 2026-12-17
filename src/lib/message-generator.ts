import { DEFAULT_MESSAGE_TEMPLATE } from "./constants";
import type { EmployeeResponse, EventConfig, SecretSantaAssignment } from "./types";

export function formatEventDateDisplay(
  isoDate: string,
  timezone = "Asia/Kolkata"
): string {
  try {
    // Parse YYYY-MM-DD safely at midday UTC so timezone offsets never shift the calendar day
    const [year, month, day] = isoDate.split("-").map(Number);
    if (!year || !month || !day) return isoDate;
    const date = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
    return new Intl.DateTimeFormat("en-IN", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: timezone,
    }).format(date);
  } catch {
    return isoDate;
  }
}

export function formatInrBudget(budget: number | null): string {
  if (budget === null || budget === undefined || budget <= 0) return "";
  return `₹${new Intl.NumberFormat("en-IN").format(budget)}`;
}

export interface PersonalizedMessageInput {
  assignment: Pick<SecretSantaAssignment, "giverName" | "recipientName">;
  recipientResponse: Pick<
    EmployeeResponse,
    "categoryNames" | "notes" | "wishlistLinks"
  > | null;
  event: Pick<EventConfig, "eventDate" | "timezone" | "giftBudgetInr" | "messageTemplate">;
}

/**
 * Generates the personalized Secret Santa message, automatically omitting empty
 * optional sections (categories, notes, wishlist links, budget).
 */
export function generatePersonalizedMessage({
  assignment,
  recipientResponse,
  event,
}: PersonalizedMessageInput): string {
  const template = event.messageTemplate?.trim() || DEFAULT_MESSAGE_TEMPLATE;
  const formattedDate = formatEventDateDisplay(event.eventDate, event.timezone);
  const formattedBudget = formatInrBudget(event.giftBudgetInr);

  const categories = recipientResponse?.categoryNames?.filter(Boolean) || [];
  const notes = recipientResponse?.notes?.trim() || "";
  const links = recipientResponse?.wishlistLinks?.filter((l) => l.url) || [];

  const giftPreferencesSection =
    categories.length > 0
      ? `🎁 Gift preferences:\n${categories.map((c) => `• ${c}`).join("\n")}\n`
      : "";

  const additionalNotesSection = notes
    ? `📝 A little note from them:\n${notes}\n`
    : "";

  const wishlistLinksSection =
    links.length > 0
      ? `🔗 Wishlist links:\n${links
          .map((l) => (l.title ? `• ${l.title}: ${l.url}` : `• ${l.url}`))
          .join("\n")}\n`
      : "";

  const giftBudgetSection = formattedBudget
    ? `💰 Gift budget: ${formattedBudget}`
    : "";

  let output = template
    .replaceAll("[Secret Santa Name]", assignment.giverName)
    .replaceAll("[Recipient Name]", assignment.recipientName)
    .replaceAll("[Event Date]", formattedDate)
    .replaceAll("[Gift Preferences Section]", giftPreferencesSection)
    .replaceAll("[Additional Notes Section]", additionalNotesSection)
    .replaceAll("[Wishlist Links Section]", wishlistLinksSection)
    .replaceAll("[Gift Budget Section]", giftBudgetSection)
    // Also support raw inline placeholders if organizer customizes the template directly:
    .replaceAll(
      "[Selected Gift Categories]",
      categories.length > 0 ? categories.map((c) => `• ${c}`).join("\n") : ""
    )
    .replaceAll("[Additional Notes]", notes)
    .replaceAll(
      "[Wishlist Links]",
      links.length > 0
        ? links.map((l) => (l.title ? `• ${l.title}: ${l.url}` : `• ${l.url}`)).join("\n")
        : ""
    )
    .replaceAll("[Configured Budget]", formattedBudget);

  // Clean up excessive blank lines left by omitted optional sections
  output = output.replace(/\n{3,}/g, "\n\n").trim();

  return output;
}

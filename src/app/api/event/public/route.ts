import { NextResponse } from "next/server";
import { getRepository } from "@/lib/db";

export async function GET() {
  const repo = getRepository();
  const event = await repo.getEventConfig();
  return NextResponse.json({
    name: event.name,
    tagline: event.tagline,
    eventDate: event.eventDate,
    timezone: event.timezone,
    registrationOpen: event.registrationOpen,
    editingOpen: event.editingOpen,
    giftBudgetInr: event.giftBudgetInr,
    submissionDeadline: event.submissionDeadline,
    instructions: event.instructions,
  });
}

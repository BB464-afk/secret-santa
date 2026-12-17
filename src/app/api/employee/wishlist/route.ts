import { NextResponse } from "next/server";
import {
  handleApiError,
  requireAuthenticatedUser,
} from "@/lib/auth-server";
import { getRepository } from "@/lib/db";
import { checkRateLimit } from "@/lib/rate-limit";
import { submitResponseSchema } from "@/lib/validation";

export async function GET() {
  try {
    const session = await requireAuthenticatedUser();
    const repo = getRepository();
    const [event, categories, response] = await Promise.all([
      repo.getEventConfig(),
      repo.listGiftCategories(undefined, true),
      session.employee
        ? repo.getEmployeeResponse(session.employee.id)
        : Promise.resolve(null),
    ]);

    // Never expose organizer-only fields, other employees, or assignments to employee portal
    return NextResponse.json({
      employee: session.employee,
      event: {
        id: event.id,
        name: event.name,
        tagline: event.tagline,
        eventDate: event.eventDate,
        timezone: event.timezone,
        giftBudgetInr: event.giftBudgetInr,
        submissionDeadline: event.submissionDeadline,
        registrationOpen: event.registrationOpen,
        editingOpen: event.editingOpen,
        instructions: event.instructions,
      },
      categories,
      response,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

async function handleUpsertResponse(request: Request) {
  try {
    const session = await requireAuthenticatedUser();
    if (!session.employee) {
      return NextResponse.json(
        {
          error: "Employee profile not found for your account.",
          code: "EMPLOYEE_NOT_FOUND",
        },
        { status: 403 }
      );
    }

    const limit = checkRateLimit(`wishlist:${session.uid}`, 15, 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        {
          error: "Too many submissions in a short period. Please wait a moment.",
          code: "RATE_LIMITED",
        },
        { status: 429 }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = submitResponseSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || "Invalid wishlist submission.",
          issues: parsed.error.issues,
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      );
    }

    const repo = getRepository();
    const result = await repo.submitOrUpdateResponse({
      employeeId: session.employee.id,
      availability: parsed.data.availability,
      categoryIds: parsed.data.categoryIds,
      notes: parsed.data.notes,
      wishlistLinks: parsed.data.wishlistLinks,
      actor: {
        email: session.email,
        uid: session.uid,
        role: session.role,
      },
    });

    // Never expose assignment details to the employee! Only return their saved response.
    return NextResponse.json({
      response: result.response,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  return handleUpsertResponse(request);
}

export async function PUT(request: Request) {
  return handleUpsertResponse(request);
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, requireSuperAdmin } from "@/lib/auth-server";
import { getRepository } from "@/lib/db";
import {
  eventSettingsUpdateSchema,
  giftCategorySchema,
} from "@/lib/validation";

export async function GET() {
  try {
    await requireSuperAdmin();
    const repo = getRepository();
    const [event, categories] = await Promise.all([
      repo.getEventConfig(),
      repo.listGiftCategories(undefined, false),
    ]);
    return NextResponse.json({ event, categories });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const admin = await requireSuperAdmin();
    const body = await request.json().catch(() => null);
    const parsed = eventSettingsUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || "Invalid event settings.",
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      );
    }

    const repo = getRepository();
    const event = await repo.updateEventConfig({
      patch: parsed.data,
      actor: { email: admin.email, uid: admin.uid, role: admin.role },
    });
    return NextResponse.json({ event });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const admin = await requireSuperAdmin();
    const body = await request.json().catch(() => null);
    const parsed = giftCategorySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || "Invalid category payload.",
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      );
    }

    const repo = getRepository();
    const category = await repo.createGiftCategory({
      ...parsed.data,
      actor: { email: admin.email, uid: admin.uid, role: admin.role },
    });
    return NextResponse.json({ category }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

const categoryUpdateBodySchema = z.object({
  categoryId: z.string().min(1),
  patch: giftCategorySchema.partial(),
});

export async function PUT(request: Request) {
  try {
    const admin = await requireSuperAdmin();
    const body = await request.json().catch(() => null);
    const parsed = categoryUpdateBodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || "Invalid category update.",
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      );
    }

    const repo = getRepository();
    const category = await repo.updateGiftCategory({
      categoryId: parsed.data.categoryId,
      patch: parsed.data.patch,
      actor: { email: admin.email, uid: admin.uid, role: admin.role },
    });
    return NextResponse.json({ category });
  } catch (err) {
    return handleApiError(err);
  }
}

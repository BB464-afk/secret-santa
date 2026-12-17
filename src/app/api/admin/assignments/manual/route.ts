import { NextResponse } from "next/server";
import { handleApiError, requireSuperAdmin } from "@/lib/auth-server";
import { getRepository } from "@/lib/db";
import { manualAssignmentSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const admin = await requireSuperAdmin();
    const body = await request.json().catch(() => null);
    const parsed = manualAssignmentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ||
            "Invalid manual assignment request.",
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      );
    }

    const repo = getRepository();
    const result = await repo.manualAssignOrReassign({
      ...parsed.data,
      actor: { email: admin.email, uid: admin.uid, role: admin.role },
    });

    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}

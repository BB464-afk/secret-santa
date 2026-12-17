import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, requireSuperAdmin } from "@/lib/auth-server";
import { getRepository } from "@/lib/db";

const patchSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("lock") }),
  z.object({ action: z.literal("unlock") }),
  z.object({ action: z.literal("markCopied") }),
  z.object({ action: z.literal("markShared") }),
]);

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireSuperAdmin();
    const { id } = await context.params;
    const body = await request.json().catch(() => null);
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid assignment update action.", code: "VALIDATION_ERROR" },
        { status: 400 }
      );
    }

    const repo = getRepository();
    const actor = { email: admin.email, uid: admin.uid, role: admin.role };

    if (parsed.data.action === "lock" || parsed.data.action === "unlock") {
      const assignment = await repo.toggleAssignmentLock({
        assignmentId: id,
        locked: parsed.data.action === "lock",
        actor,
      });
      return NextResponse.json({ assignment });
    }

    const assignment = await repo.updateAssignmentMessageStatus({
      assignmentId: id,
      messageStatus:
        parsed.data.action === "markShared" ? "MARKED_SHARED" : "COPIED",
      actor,
    });
    return NextResponse.json({ assignment });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireSuperAdmin();
    const { id } = await context.params;
    const repo = getRepository();
    await repo.removeAssignment({
      assignmentId: id,
      actor: { email: admin.email, uid: admin.uid, role: admin.role },
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}

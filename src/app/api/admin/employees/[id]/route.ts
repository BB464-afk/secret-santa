import { NextResponse } from "next/server";
import { handleApiError, requireSuperAdmin } from "@/lib/auth-server";
import { getRepository } from "@/lib/db";
import { employeeUpdateSchema } from "@/lib/validation";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireSuperAdmin();
    const { id } = await context.params;
    const body = await request.json().catch(() => null);
    const parsed = employeeUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || "Invalid employee update.",
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      );
    }

    const repo = getRepository();
    const employee = await repo.updateEmployee({
      employeeId: id,
      patch: parsed.data,
      actor: { email: admin.email, uid: admin.uid, role: admin.role },
    });

    return NextResponse.json({ employee });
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
    await repo.deleteEmployeeSafe({
      employeeId: id,
      actor: { email: admin.email, uid: admin.uid, role: admin.role },
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, requireSuperAdmin } from "@/lib/auth-server";
import { getRepository } from "@/lib/db";

export async function GET(request: Request) {
  try {
    await requireSuperAdmin();
    const { searchParams } = new URL(request.url);
    const historyFor = searchParams.get("historyFor");

    const repo = getRepository();
    if (historyFor) {
      const history = await repo.getResponseHistory(historyFor);
      return NextResponse.json({ history });
    }

    const [employees, responses, assignments] = await Promise.all([
      repo.listEmployees(),
      repo.listAllResponses(),
      repo.listAssignments(),
    ]);

    const responseByEmp = new Map(responses.map((r) => [r.employeeId, r]));
    const assignmentByGiver = new Map(
      assignments.map((a) => [a.giverEmployeeId, a])
    );
    const assignmentByRecipient = new Map<string, number>();
    for (const a of assignments) {
      assignmentByRecipient.set(
        a.recipientEmployeeId,
        (assignmentByRecipient.get(a.recipientEmployeeId) || 0) + 1
      );
    }

    const rows = employees.map((emp) => {
      const resp = responseByEmp.get(emp.id) || null;
      const giverAssignment = assignmentByGiver.get(emp.id) || null;
      const hasRecipientAssignment = (assignmentByRecipient.get(emp.id) || 0) > 0;

      const responseStatus = resp
        ? resp.status === "UPDATED"
          ? "Updated"
          : "Submitted"
        : "Pending";

      const availabilityStatus = resp
        ? resp.availability === "AVAILABLE"
          ? "Available"
          : "Unavailable"
        : "Not responded";

      const assignmentStatus = giverAssignment
        ? giverAssignment.status === "NEEDS_REVIEW"
          ? "Needs Review"
          : "Assigned"
        : "Unassigned";

      return {
        employee: emp,
        response: resp,
        responseStatus,
        availabilityStatus,
        assignmentStatus,
        hasGiverAssignment: Boolean(giverAssignment),
        hasRecipientAssignment,
      };
    });

    const departments = Array.from(
      new Set(employees.map((e) => e.department || "Unassigned"))
    ).sort();

    return NextResponse.json({ rows, departments });
  } catch (err) {
    return handleApiError(err);
  }
}

const ackSchema = z.object({
  responseId: z.string().min(1),
});

export async function PATCH(request: Request) {
  try {
    const admin = await requireSuperAdmin();
    const body = await request.json().catch(() => null);
    const parsed = ackSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request.", code: "BAD_REQUEST" },
        { status: 400 }
      );
    }
    const repo = getRepository();
    await repo.acknowledgeResponseReview({
      responseId: parsed.data.responseId,
      actor: { email: admin.email, uid: admin.uid, role: admin.role },
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}

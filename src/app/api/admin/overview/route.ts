import { NextResponse } from "next/server";
import { handleApiError, requireSuperAdmin } from "@/lib/auth-server";
import { getRepository } from "@/lib/db";

export async function GET() {
  try {
    await requireSuperAdmin();
    const repo = getRepository();
    const [{ summary, preflight }, event, responses, employees, assignments] =
      await Promise.all([
        repo.getDashboardSummary(),
        repo.getEventConfig(),
        repo.listAllResponses(),
        repo.listEmployees(),
        repo.listAssignments(),
      ]);

    const flaggedResponses = responses.filter((r) => r.needsOrganizerReview);
    const flaggedAssignments = assignments.filter(
      (a) =>
        a.status === "NEEDS_REVIEW" || a.messageStatus === "REQUIRES_UPDATE"
    );

    const responseSet = new Set(responses.map((r) => r.employeeId));
    const pendingEmployees = employees
      .filter((e) => e.active && e.invited && !responseSet.has(e.id))
      .map((e) => ({
        id: e.id,
        name: e.name,
        email: e.email,
        department: e.department,
      }));

    return NextResponse.json({
      summary,
      preflight,
      event,
      alerts: {
        flaggedResponses,
        flaggedAssignments,
        pendingCount: pendingEmployees.length,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

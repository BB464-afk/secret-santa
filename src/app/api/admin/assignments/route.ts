import { NextResponse } from "next/server";
import { handleApiError, requireSuperAdmin } from "@/lib/auth-server";
import { getRepository } from "@/lib/db";
import { generatePersonalizedMessage } from "@/lib/message-generator";

export async function GET() {
  try {
    await requireSuperAdmin();
    const repo = getRepository();
    const [
      assignments,
      responses,
      employees,
      event,
      history,
      { summary, preflight },
    ] = await Promise.all([
      repo.listAssignments(),
      repo.listAllResponses(),
      repo.listEmployees(),
      repo.getEventConfig(),
      repo.getAssignmentHistory(),
      repo.getDashboardSummary(),
    ]);

    const responseByEmp = new Map(responses.map((r) => [r.employeeId, r]));

    const enrichedAssignments = assignments.map((a) => {
      const recipientResponse = responseByEmp.get(a.recipientEmployeeId) || null;
      const personalizedMessage = generatePersonalizedMessage({
        assignment: a,
        recipientResponse,
        event,
      });

      return {
        ...a,
        recipientResponse,
        personalizedMessage,
      };
    });

    const eligibleEmployees = employees.filter((e) => {
      if (!e.active || !e.invited) return false;
      const resp = responseByEmp.get(e.id);
      return resp?.availability === "AVAILABLE";
    });

    return NextResponse.json({
      assignments: enrichedAssignments,
      eligibleEmployees,
      history,
      summary,
      preflight,
      event,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

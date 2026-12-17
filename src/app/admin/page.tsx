import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/auth-server";
import { getRepository } from "@/lib/db";
import { generatePersonalizedMessage } from "@/lib/message-generator";
import { isSuperAdminEmail } from "@/lib/validation";
import {
  AdminDashboardClient,
  type InitialAdminDashboardData,
} from "@/components/admin/AdminDashboardClient";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const session = await getServerSession();
  if (!session) {
    redirect("/");
  }
  if (session.role !== "SUPER_ADMIN" || !isSuperAdminEmail(session.email)) {
    redirect("/unauthorized");
  }

  const repo = getRepository();
  const [
    { summary, preflight },
    event,
    categories,
    employees,
    responses,
    assignments,
    auditLogs,
    assignmentHistory,
  ] = await Promise.all([
    repo.getDashboardSummary(),
    repo.getEventConfig(),
    repo.listGiftCategories(undefined, false),
    repo.listEmployees(),
    repo.listAllResponses(),
    repo.listAssignments(),
    repo.listAuditLogs(),
    repo.getAssignmentHistory(),
  ]);

  const responseByEmp = new Map(responses.map((r) => [r.employeeId, r]));
  const assignmentByGiver = new Map(
    assignments.map((a) => [a.giverEmployeeId, a])
  );

  const responseRows = employees.map((emp) => {
    const resp = responseByEmp.get(emp.id) || null;
    const giverAssignment = assignmentByGiver.get(emp.id) || null;

    return {
      employee: emp,
      response: resp,
      responseStatus: (resp
        ? resp.status === "UPDATED"
          ? "Updated"
          : "Submitted"
        : "Pending") as "Pending" | "Submitted" | "Updated",
      availabilityStatus: (resp
        ? resp.availability === "AVAILABLE"
          ? "Available"
          : "Unavailable"
        : "Not responded") as "Available" | "Unavailable" | "Not responded",
      assignmentStatus: (giverAssignment
        ? giverAssignment.status === "NEEDS_REVIEW"
          ? "Needs Review"
          : "Assigned"
        : "Unassigned") as "Assigned" | "Unassigned" | "Needs Review",
    };
  });

  const enrichedAssignments = assignments.map((a) => {
    const recipientResponse = responseByEmp.get(a.recipientEmployeeId) || null;
    return {
      ...a,
      recipientResponse,
      personalizedMessage: generatePersonalizedMessage({
        assignment: a,
        recipientResponse,
        event,
      }),
    };
  });

  const eligibleEmployees = employees.filter((e) => {
    if (!e.active || !e.invited) return false;
    return responseByEmp.get(e.id)?.availability === "AVAILABLE";
  });

  const departments = Array.from(
    new Set(employees.map((e) => e.department || "Unassigned"))
  ).sort();

  const initialData: InitialAdminDashboardData = {
    adminEmail: session.email,
    adminName: session.name,
    summary,
    preflight,
    event,
    categories,
    alerts: {
      flaggedResponses: responses.filter((r) => r.needsOrganizerReview),
      flaggedAssignments: assignments.filter(
        (a) =>
          a.status === "NEEDS_REVIEW" || a.messageStatus === "REQUIRES_UPDATE"
      ),
      pendingCount: summary.pendingResponses,
    },
    employees,
    employeeDepartments: departments,
    responseRows,
    responseDepartments: departments,
    assignments: enrichedAssignments,
    eligibleEmployees,
    auditLogs,
    assignmentHistory,
  };

  return <AdminDashboardClient initialData={initialData} />;
}

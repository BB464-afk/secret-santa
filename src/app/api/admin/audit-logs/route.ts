import { NextResponse } from "next/server";
import { handleApiError, requireSuperAdmin } from "@/lib/auth-server";
import { getRepository } from "@/lib/db";

export async function GET() {
  try {
    await requireSuperAdmin();
    const repo = getRepository();
    const [auditLogs, assignmentHistory] = await Promise.all([
      repo.listAuditLogs(),
      repo.getAssignmentHistory(),
    ]);
    return NextResponse.json({ auditLogs, assignmentHistory });
  } catch (err) {
    return handleApiError(err);
  }
}

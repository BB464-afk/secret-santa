"use client";

import { useCallback, useState } from "react";
import type {
  AssignmentHistoryEntry,
  AuditLogEntry,
  DashboardSummary,
  DrawPreflightSummary,
  Employee,
  EmployeeResponse,
  EventConfig,
  GiftCategory,
  SecretSantaAssignment,
} from "@/lib/types";
import { AdminShell, type AdminSectionId } from "./AdminShell";
import { OverviewSection } from "./OverviewSection";
import { EmployeeMasterSection } from "./EmployeeMasterSection";
import { ResponsesSection, type JoinedResponseRow } from "./ResponsesSection";
import { DrawWorkshopSection } from "./DrawWorkshopSection";
import {
  AssignmentsSection,
  type EnrichedAssignment,
} from "./AssignmentsSection";
import { MessageCenterSection } from "./MessageCenterSection";
import { ReportsSection } from "./ReportsSection";
import { EventSettingsSection } from "./EventSettingsSection";
import { AuditHistorySection } from "./AuditHistorySection";

export interface InitialAdminDashboardData {
  adminEmail: string;
  adminName: string;
  summary: DashboardSummary;
  preflight: DrawPreflightSummary;
  event: EventConfig;
  categories: GiftCategory[];
  alerts: {
    flaggedResponses: EmployeeResponse[];
    flaggedAssignments: SecretSantaAssignment[];
    pendingCount: number;
  };
  employees: Employee[];
  employeeDepartments: string[];
  responseRows: JoinedResponseRow[];
  responseDepartments: string[];
  assignments: EnrichedAssignment[];
  eligibleEmployees: Employee[];
  auditLogs: AuditLogEntry[];
  assignmentHistory: AssignmentHistoryEntry[];
}

export function AdminDashboardClient({
  initialData,
}: {
  initialData: InitialAdminDashboardData;
}) {
  const [section, setSection] = useState<AdminSectionId>("overview");
  const [data, setData] = useState<InitialAdminDashboardData>(initialData);

  const refreshAll = useCallback(async () => {
    const [ovRes, empRes, respRes, assignRes, setRes, auditRes] =
      await Promise.all([
        fetch("/api/admin/overview"),
        fetch("/api/admin/employees"),
        fetch("/api/admin/responses"),
        fetch("/api/admin/assignments"),
        fetch("/api/admin/settings"),
        fetch("/api/admin/audit-logs"),
      ]);

    const [ov, emp, resp, assign, settings, audit] = await Promise.all([
      ovRes.json(),
      empRes.json(),
      respRes.json(),
      assignRes.json(),
      setRes.json(),
      auditRes.json(),
    ]);

    setData((prev) => ({
      ...prev,
      summary: ov.summary ?? prev.summary,
      preflight: ov.preflight ?? prev.preflight,
      event: settings.event ?? ov.event ?? prev.event,
      categories: settings.categories ?? prev.categories,
      alerts: ov.alerts ?? prev.alerts,
      employees: emp.employees ?? prev.employees,
      employeeDepartments: emp.departments ?? prev.employeeDepartments,
      responseRows: resp.rows ?? prev.responseRows,
      responseDepartments: resp.departments ?? prev.responseDepartments,
      assignments: assign.assignments ?? prev.assignments,
      eligibleEmployees: assign.eligibleEmployees ?? prev.eligibleEmployees,
      auditLogs: audit.auditLogs ?? prev.auditLogs,
      assignmentHistory: audit.assignmentHistory ?? prev.assignmentHistory,
    }));
  }, []);

  const handleAcknowledgeResponse = async (responseId: string) => {
    await fetch("/api/admin/responses", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ responseId }),
    });
    await refreshAll();
  };

  const alertCount =
    data.alerts.flaggedResponses.length +
    data.alerts.flaggedAssignments.length +
    data.preflight.duplicateRecipients.length;

  return (
    <AdminShell
      activeSection={section}
      onSelectSection={setSection}
      adminEmail={data.adminEmail}
      adminName={data.adminName}
      alertCount={alertCount}
    >
      {section === "overview" && (
        <OverviewSection
          summary={data.summary}
          preflight={data.preflight}
          event={data.event}
          alerts={data.alerts}
          onNavigate={setSection}
          onAcknowledgeResponse={handleAcknowledgeResponse}
        />
      )}
      {section === "employees" && (
        <EmployeeMasterSection
          employees={data.employees}
          departments={data.employeeDepartments}
          onRefresh={refreshAll}
        />
      )}
      {section === "responses" && (
        <ResponsesSection
          rows={data.responseRows}
          departments={data.responseDepartments}
          onAcknowledgeReview={handleAcknowledgeResponse}
        />
      )}
      {section === "draw" && (
        <DrawWorkshopSection
          preflight={data.preflight}
          eligibleEmployees={data.eligibleEmployees}
          assignments={data.assignments}
          onRefresh={refreshAll}
          onNavigate={setSection}
        />
      )}
      {section === "assignments" && (
        <AssignmentsSection
          assignments={data.assignments}
          eligibleEmployees={data.eligibleEmployees}
          onRefresh={refreshAll}
        />
      )}
      {section === "messages" && (
        <MessageCenterSection
          assignments={data.assignments}
          onRefresh={refreshAll}
        />
      )}
      {section === "reports" && <ReportsSection />}
      {section === "settings" && (
        <EventSettingsSection
          event={data.event}
          categories={data.categories}
          onRefresh={refreshAll}
        />
      )}
      {section === "audit" && (
        <AuditHistorySection
          auditLogs={data.auditLogs}
          assignmentHistory={data.assignmentHistory}
        />
      )}
    </AdminShell>
  );
}

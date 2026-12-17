"use client";

import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Gift,
  MailCheck,
  Percent,
  Shuffle,
  UserCheck,
  UserX,
  Users,
} from "lucide-react";
import type {
  DashboardSummary,
  DrawPreflightSummary,
  EmployeeResponse,
  EventConfig,
  SecretSantaAssignment,
} from "@/lib/types";
import { formatEventDateDisplay, formatInrBudget } from "@/lib/message-generator";
import type { AdminSectionId } from "./AdminShell";

interface OverviewSectionProps {
  summary: DashboardSummary;
  preflight: DrawPreflightSummary;
  event: EventConfig;
  alerts: {
    flaggedResponses: EmployeeResponse[];
    flaggedAssignments: SecretSantaAssignment[];
    pendingCount: number;
  };
  onNavigate: (section: AdminSectionId) => void;
  onAcknowledgeResponse: (responseId: string) => Promise<void>;
}

export function OverviewSection({
  summary,
  preflight,
  event,
  alerts,
  onNavigate,
  onAcknowledgeResponse,
}: OverviewSectionProps) {
  const metrics = [
    {
      label: "Total Invited Employees",
      value: summary.totalInvitedEmployees,
      icon: Users,
      tone: "forest",
    },
    {
      label: "Total Responses Received",
      value: summary.totalResponsesReceived,
      icon: CheckCircle2,
      tone: "forest",
    },
    {
      label: "Pending Responses",
      value: summary.pendingResponses,
      icon: Clock,
      tone: summary.pendingResponses > 0 ? "amber" : "forest",
    },
    {
      label: "Available Employees",
      value: summary.availableEmployees,
      icon: UserCheck,
      tone: "forest",
    },
    {
      label: "Unavailable Employees",
      value: summary.unavailableEmployees,
      icon: UserX,
      tone: "neutral",
    },
    {
      label: "Participation Percentage",
      value: `${summary.participationPercentage}%`,
      icon: Percent,
      tone: "gold",
    },
    {
      label: "Response Completion",
      value: `${summary.responseCompletionPercentage}%`,
      icon: Percent,
      tone: "gold",
    },
    {
      label: "Assigned Secret Santas",
      value: summary.assignedSecretSantas,
      icon: Gift,
      tone: "forest",
    },
    {
      label: "Unassigned Secret Santas",
      value: summary.unassignedSecretSantas,
      icon: Shuffle,
      tone: summary.unassignedSecretSantas > 0 ? "red" : "forest",
    },
    {
      label: "Recipients Awaiting Assignment",
      value: summary.recipientsAwaitingAssignment,
      icon: Users,
      tone: summary.recipientsAwaitingAssignment > 0 ? "red" : "forest",
    },
    {
      label: "Messages Marked as Shared",
      value: summary.messagesMarkedAsShared,
      icon: MailCheck,
      tone: "forest",
    },
    {
      label: "Assignments Requiring Review",
      value: summary.assignmentsRequiringReview,
      icon: AlertTriangle,
      tone: summary.assignmentsRequiringReview > 0 ? "red" : "forest",
    },
  ];

  const sharePct =
    summary.assignedSecretSantas > 0
      ? Math.round(
          (summary.messagesMarkedAsShared / summary.assignedSecretSantas) * 100
        )
      : 0;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#D4AF37]/40 bg-gradient-to-r from-[#123C2D] to-[#10221C] p-6 text-[#FFF8ED] shadow-md">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-[#D4AF37]">
            Santa&apos;s Control Room · Live Overview
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold sm:text-3xl">
            {event.name}
          </h1>
          <p className="mt-1 text-xs text-[#A8BDAE] sm:text-sm">
            {formatEventDateDisplay(event.eventDate, event.timezone)} ·{" "}
            {event.giftBudgetInr
              ? `Budget: ${formatInrBudget(event.giftBudgetInr)}`
              : "No fixed budget set"}{" "}
            · Registration{" "}
            <strong className="text-[#FFF8ED]">
              {event.registrationOpen ? "Open" : "Closed"}
            </strong>
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate("draw")}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#10221C] transition-colors hover:bg-[#c5a02c]"
          >
            <Shuffle className="h-4 w-4" aria-hidden="true" />
            <span>Open Draw Workshop</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate("reports")}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#FFF8ED]/30 bg-white/10 px-4 py-2 text-xs font-semibold text-[#FFF8ED] transition-colors hover:bg-white/20"
          >
            <span>Export Reports</span>
          </button>
        </div>
      </div>

      {/* Actionable Alerts */}
      {(alerts.flaggedResponses.length > 0 ||
        alerts.flaggedAssignments.length > 0 ||
        preflight.duplicateRecipients.length > 0) && (
        <section
          aria-label="Actionable alerts"
          className="rounded-2xl border border-[#A61B29]/35 bg-[#A61B29]/5 p-5"
        >
          <div className="flex items-center gap-2 text-[#A61B29]">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            <h2 className="text-sm font-bold uppercase tracking-wider">
              Organizer Attention Required
            </h2>
          </div>

          <div className="mt-3 space-y-2.5">
            {alerts.flaggedAssignments.map((a) => (
              <div
                key={a.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#A61B29]/25 bg-white px-4 py-3 text-xs"
              >
                <div>
                  <span className="font-bold text-[#123C2D]">
                    {a.giverName} → {a.recipientName}:
                  </span>{" "}
                  <span className="text-[#A61B29]">
                    {a.status === "NEEDS_REVIEW"
                      ? "Assignment flagged because participant availability changed."
                      : "Recipient updated preferences after message was copied/shared — resend updated wishlist!"}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate("assignments")}
                  className="rounded-lg bg-[#123C2D] px-3 py-1.5 font-semibold text-[#FFF8ED] hover:bg-[#10221C]"
                >
                  Review Assignment
                </button>
              </div>
            ))}

            {alerts.flaggedResponses.map((r) => (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#D4AF37]/40 bg-white px-4 py-3 text-xs"
              >
                <div>
                  <span className="font-bold text-[#123C2D]">
                    {r.employeeName} ({r.employeeEmail}):
                  </span>{" "}
                  <span className="text-[#10221C]/80">
                    Updated response while already assigned ({r.reviewReason}).
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigate("responses")}
                    className="rounded-lg border border-[#123C2D]/25 px-3 py-1.5 font-semibold text-[#123C2D]"
                  >
                    View Response
                  </button>
                  <button
                    type="button"
                    onClick={() => onAcknowledgeResponse(r.id)}
                    className="rounded-lg bg-[#123C2D] px-3 py-1.5 font-semibold text-[#FFF8ED]"
                  >
                    Acknowledge
                  </button>
                </div>
              </div>
            ))}

            {preflight.duplicateRecipients.map((dup) => (
              <div
                key={dup.recipientEmployeeId}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#A61B29]/30 bg-white px-4 py-3 text-xs"
              >
                <span className="font-medium text-[#A61B29]">
                  Manual duplicate exception: {dup.recipientName} is currently
                  receiving gifts from {dup.count} Secret Santas.
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate("assignments")}
                  className="rounded-lg bg-[#A61B29] px-3 py-1.5 font-semibold text-white"
                >
                  Inspect Exceptions
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 12 Live KPI Cards */}
      <section aria-label="Key metrics">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {metrics.map((m) => {
            const Icon = m.icon;
            const iconBg =
              m.tone === "red"
                ? "bg-[#A61B29]/15 text-[#A61B29]"
                : m.tone === "gold"
                ? "bg-[#D4AF37]/20 text-[#9A7B16]"
                : m.tone === "amber"
                ? "bg-amber-500/15 text-amber-800"
                : "bg-[#123C2D]/10 text-[#123C2D]";

            return (
              <div
                key={m.label}
                className="rounded-2xl border border-[#D4AF37]/30 bg-white p-4 shadow-sm"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-[#10221C]/65">
                      {m.label}
                    </p>
                    <p className="mt-1.5 font-display text-2xl font-bold tabular-nums text-[#123C2D]">
                      {m.value}
                    </p>
                  </div>
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${iconBg}`}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Progress Visualizations */}
      <section className="grid gap-5 md:grid-cols-2">
        <div className="rounded-2xl border border-[#D4AF37]/30 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#123C2D]">
              Employee Response Completion
            </h2>
            <span className="text-sm font-bold tabular-nums text-[#123C2D]">
              {summary.responseCompletionPercentage}%
            </span>
          </div>
          <p className="mt-1 text-xs text-[#10221C]/65">
            {summary.totalResponsesReceived} of {summary.totalInvitedEmployees}{" "}
            invited employees have responded ({summary.pendingResponses}{" "}
            pending).
          </p>
          <div
            role="progressbar"
            aria-valuenow={summary.responseCompletionPercentage}
            aria-valuemin={0}
            aria-valuemax={100}
            className="mt-3 h-3 w-full overflow-hidden rounded-full bg-[#123C2D]/10"
          >
            <div
              className="h-full rounded-full bg-[#123C2D] transition-all duration-500"
              style={{ width: `${summary.responseCompletionPercentage}%` }}
            />
          </div>
          <div className="mt-3 flex items-center justify-between text-xs text-[#10221C]/70">
            <span>Available: {summary.availableEmployees}</span>
            <span>Unavailable: {summary.unavailableEmployees}</span>
          </div>
        </div>

        <div className="rounded-2xl border border-[#D4AF37]/30 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#123C2D]">
              Draw &amp; Message Distribution Progress
            </h2>
            <span className="text-sm font-bold tabular-nums text-[#123C2D]">
              {sharePct}%
            </span>
          </div>
          <p className="mt-1 text-xs text-[#10221C]/65">
            {summary.messagesMarkedAsShared} of {summary.assignedSecretSantas}{" "}
            assigned Secret Santas have had their message marked as shared.
          </p>
          <div
            role="progressbar"
            aria-valuenow={sharePct}
            aria-valuemin={0}
            aria-valuemax={100}
            className="mt-3 h-3 w-full overflow-hidden rounded-full bg-[#D4AF37]/20"
          >
            <div
              className="h-full rounded-full bg-[#D4AF37] transition-all duration-500"
              style={{ width: `${sharePct}%` }}
            />
          </div>
          <div className="mt-3 flex items-center justify-between text-xs text-[#10221C]/70">
            <span>Copied (not shared): {summary.messagesCopiedNotShared}</span>
            <span>
              Standard 1-to-1 Draw:{" "}
              {summary.standardOneToOneValid ? "Complete & Valid" : "Pending / Exceptions"}
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}

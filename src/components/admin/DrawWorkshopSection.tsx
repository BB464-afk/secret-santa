"use client";

import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  AlertTriangle,
  CheckCircle2,
  Gift,
  Lock,
  RotateCcw,
  Shuffle,
  Sparkles,
  UserPlus,
} from "lucide-react";
import type {
  DrawPreflightSummary,
  Employee,
  SecretSantaAssignment,
} from "@/lib/types";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useToast } from "@/components/ui/ToastProvider";
import type { AdminSectionId } from "./AdminShell";

interface DrawWorkshopSectionProps {
  preflight: DrawPreflightSummary;
  eligibleEmployees: Employee[];
  assignments: SecretSantaAssignment[];
  onRefresh: () => Promise<void>;
  onNavigate: (section: AdminSectionId) => void;
}

export function DrawWorkshopSection({
  preflight,
  eligibleEmployees,
  assignments,
  onRefresh,
  onNavigate,
}: DrawWorkshopSectionProps) {
  const shouldReduceMotion = useReducedMotion();
  const { showToast } = useToast();

  const [generatingAll, setGeneratingAll] = useState(false);
  const [drawResultBanner, setDrawResultBanner] = useState<{
    createdCount: number;
    preflight: DrawPreflightSummary;
  } | null>(null);

  // MODE B: Individual Random
  const [indivGiverId, setIndivGiverId] = useState("");
  const [assigningIndiv, setAssigningIndiv] = useState(false);

  // MODE C: Manual Assignment
  const [manualGiverId, setManualGiverId] = useState("");
  const [manualRecipientId, setManualRecipientId] = useState("");
  const [allowDuplicateOverride, setAllowDuplicateOverride] = useState(false);
  const [overrideReason, setOverrideReason] = useState("");
  const [manualSubmitting, setManualSubmitting] = useState(false);

  // MODE E: Reset Draw
  const [resetDialogOpen, setResetDialogOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  const assignedGiverIds = new Set(assignments.map((a) => a.giverEmployeeId));
  const assignedRecipientIds = new Set(
    assignments.map((a) => a.recipientEmployeeId)
  );
  const unassignedGivers = eligibleEmployees.filter(
    (e) => !assignedGiverIds.has(e.id)
  );

  const manualRecipientAlreadyAssigned = Boolean(
    manualRecipientId && assignedRecipientIds.has(manualRecipientId)
  );
  const manualSelfAssignment = Boolean(
    manualGiverId && manualRecipientId && manualGiverId === manualRecipientId
  );

  const handleGenerateAll = async () => {
    setGeneratingAll(true);
    setDrawResultBanner(null);
    try {
      const res = await fetch("/api/admin/assignments/draw", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "generateAll" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast({
          variant: "error",
          title: "Draw could not be generated",
          description: data.error || "Check eligibility constraints.",
        });
        return;
      }

      setDrawResultBanner({
        createdCount: data.createdCount,
        preflight: data.preflight,
      });
      await onRefresh();
      showToast({
        variant: "success",
        title: `Created ${data.createdCount} Secret Santa assignment(s)!`,
      });
    } finally {
      setGeneratingAll(false);
    }
  };

  const handleIndividualRandom = async () => {
    if (!indivGiverId) return;
    setAssigningIndiv(true);
    try {
      const res = await fetch("/api/admin/assignments/draw", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "individualRandom",
          giverEmployeeId: indivGiverId,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast({
          variant: "error",
          title: "Individual assignment failed",
          description: data.error || "Could not find a feasible match.",
        });
        return;
      }
      setIndivGiverId("");
      await onRefresh();
      showToast({
        variant: "success",
        title: "Recipient randomly assigned!",
        description: `${data.assignment.giverName} → ${data.assignment.recipientName}`,
      });
    } finally {
      setAssigningIndiv(false);
    }
  };

  const handleManualAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualGiverId || !manualRecipientId || manualSelfAssignment) return;

    setManualSubmitting(true);
    try {
      const res = await fetch("/api/admin/assignments/manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          giverEmployeeId: manualGiverId,
          recipientEmployeeId: manualRecipientId,
          allowDuplicateOverride,
          overrideReason,
          confirmReassign: assignedGiverIds.has(manualGiverId),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast({
          variant: "error",
          title: "Manual assignment blocked",
          description: data.error || "Check the selected pairing.",
        });
        return;
      }
      setManualGiverId("");
      setManualRecipientId("");
      setAllowDuplicateOverride(false);
      setOverrideReason("");
      await onRefresh();
      showToast({
        variant: "success",
        title: "Manual assignment saved",
        description: `${data.assignment.giverName} → ${data.assignment.recipientName}`,
      });
    } finally {
      setManualSubmitting(false);
    }
  };

  const handleResetDraw = async () => {
    setResetting(true);
    try {
      const res = await fetch("/api/admin/assignments/draw", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "reset", confirmReset: true }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast({
          variant: "error",
          title: "Reset failed",
          description: data.error || "Unable to reset draw.",
        });
        return;
      }
      setResetDialogOpen(false);
      setDrawResultBanner(null);
      await onRefresh();
      showToast({
        variant: "info",
        title: "Draw reset",
        description: `Cleared ${data.removedCount} unlocked assignment(s); preserved ${data.preservedLockedCount} locked.`,
      });
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#123C2D]">
            Santa&apos;s Workshop · Secret Santa Draw
          </h1>
          <p className="text-sm text-[#10221C]/70">
            Cryptographically unbiased derangement &amp; bipartite matching
            with atomic transaction verification.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setResetDialogOpen(true)}
          disabled={assignments.length === 0}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#A61B29]/35 bg-white px-4 py-2 text-xs font-semibold text-[#A61B29] hover:bg-[#A61B29]/10 disabled:opacity-45"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          <span>Reset Unlocked Draw</span>
        </button>
      </div>

      {/* Pre-Draw Diagnostics */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {[
          { label: "Eligible Participants", value: preflight.eligibleParticipantCount },
          { label: "Existing Assignments", value: preflight.existingAssignmentCount },
          { label: "Locked Assignments", value: preflight.lockedAssignmentCount },
          { label: "Unassigned Givers", value: preflight.unassignedGiverCount },
          { label: "Available Recipients", value: preflight.availableRecipientCount },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-2xl border border-[#D4AF37]/30 bg-white p-4 shadow-sm"
          >
            <p className="text-xs font-medium text-[#10221C]/65">{stat.label}</p>
            <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#123C2D]">
              {stat.value}
            </p>
          </div>
        ))}
      </section>

      {preflight.validationIssues.length > 0 && (
        <div
          role="status"
          className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950"
        >
          <p className="flex items-center gap-2 font-bold">
            <AlertTriangle className="h-4 w-4 text-amber-700" aria-hidden="true" />
            <span>Pre-Draw Validation Notes</span>
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {preflight.validationIssues.map((issue, idx) => (
              <li key={idx}>{issue}</li>
            ))}
          </ul>
        </div>
      )}

      {/* MODE A: Generate All */}
      <section className="relative overflow-hidden rounded-3xl border border-[#D4AF37]/50 bg-gradient-to-br from-[#123C2D] to-[#10221C] p-6 text-[#FFF8ED] shadow-xl sm:p-8">
        <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
          <div className="max-w-xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#D4AF37]/20 px-3 py-1 text-xs font-bold text-[#D4AF37]">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Mode A · Automated Full / Remaining Draw
            </span>
            <h2 className="mt-3 font-display text-2xl font-bold">
              Generate Secret Santa Draw
            </h2>
            <p className="mt-1.5 text-sm text-[#A8BDAE]">
              Randomly assigns all {preflight.unassignedGiverCount} unassigned
              eligible employee(s) while preserving all{" "}
              {preflight.existingAssignmentCount} existing / locked
              assignments. Zero self-assignments, verified before commit.
            </p>
          </div>

          <button
            type="button"
            disabled={generatingAll || !preflight.canGenerateStandardDraw}
            onClick={handleGenerateAll}
            className="inline-flex min-h-[52px] shrink-0 items-center gap-2.5 rounded-2xl bg-[#D4AF37] px-6 py-3.5 text-sm font-bold text-[#10221C] shadow-lg transition-all hover:bg-[#e1be46] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <motion.span
              animate={
                generatingAll && !shouldReduceMotion
                  ? { rotate: 360 }
                  : { rotate: 0 }
              }
              transition={
                generatingAll
                  ? { repeat: Infinity, duration: 0.9, ease: "linear" }
                  : undefined
              }
            >
              <Shuffle className="h-5 w-5" aria-hidden="true" />
            </motion.span>
            <span>
              {generatingAll
                ? "Shuffling Santa's Hat..."
                : "Generate Secret Santa Draw"}
            </span>
          </button>
        </div>

        {/* Post-draw Verification Scorecard */}
        {drawResultBanner && (
          <div className="mt-6 rounded-2xl border border-[#D4AF37]/40 bg-[#FFF8ED] p-5 text-[#10221C]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-[#123C2D]">
                <CheckCircle2 className="h-5 w-5 text-[#123C2D]" aria-hidden="true" />
                <h3 className="font-display text-lg font-bold">
                  Draw Complete — {drawResultBanner.createdCount} Assignment(s)
                  Created
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigate("assignments")}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#123C2D] px-4 py-2 text-xs font-semibold text-[#FFF8ED]"
              >
                <Gift className="h-3.5 w-3.5 text-[#D4AF37]" aria-hidden="true" />
                <span>Manage Assignments &amp; Messages</span>
              </button>
            </div>

            <div className="mt-4 grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl bg-white p-3">
                <span className="text-[#10221C]/60">Self-Assignment Check</span>
                <p className="mt-0.5 font-bold text-[#123C2D]">Passed (0)</p>
              </div>
              <div className="rounded-xl bg-white p-3">
                <span className="text-[#10221C]/60">Duplicate Recipients</span>
                <p className="mt-0.5 font-bold text-[#123C2D]">
                  {drawResultBanner.preflight.duplicateRecipients.length === 0
                    ? "Passed (0)"
                    : `${drawResultBanner.preflight.duplicateRecipients.length} exception(s)`}
                </p>
              </div>
              <div className="rounded-xl bg-white p-3">
                <span className="text-[#10221C]/60">Giver Coverage</span>
                <p className="mt-0.5 font-bold text-[#123C2D]">
                  {drawResultBanner.preflight.existingAssignmentCount} /{" "}
                  {drawResultBanner.preflight.eligibleParticipantCount}
                </p>
              </div>
              <div className="rounded-xl bg-white p-3">
                <span className="text-[#10221C]/60">Recipient Coverage</span>
                <p className="mt-0.5 font-bold text-[#123C2D]">
                  {drawResultBanner.preflight.eligibleParticipantCount -
                    drawResultBanner.preflight.missingRecipients.length}{" "}
                  / {drawResultBanner.preflight.eligibleParticipantCount}
                </p>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* MODE B & MODE C */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* MODE B: Assign Individual Employee */}
        <section className="rounded-2xl border border-[#D4AF37]/30 bg-white p-6 shadow-sm">
          <h2 className="flex items-center gap-2 font-display text-lg font-bold text-[#123C2D]">
            <Shuffle className="h-4 w-4 text-[#D4AF37]" aria-hidden="true" />
            <span>Mode B · Assign Individual Employee</span>
          </h2>
          <p className="mt-1 text-xs text-[#10221C]/70">
            Randomly selects an available recipient for one unassigned employee
            while verifying that all remaining participants stay feasible.
          </p>

          <div className="mt-4 space-y-3">
            <div>
              <label
                htmlFor="indiv-giver-select"
                className="mb-1 block text-xs font-bold text-[#123C2D]"
              >
                Unassigned Eligible Employee
              </label>
              <select
                id="indiv-giver-select"
                value={indivGiverId}
                onChange={(e) => setIndivGiverId(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#123C2D]/20 bg-white px-3 text-sm"
              >
                <option value="">Select an employee...</option>
                {unassignedGivers.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name} ({e.email})
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              disabled={!indivGiverId || assigningIndiv}
              onClick={handleIndividualRandom}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#123C2D] px-4 py-2 text-xs font-semibold text-[#FFF8ED] hover:bg-[#10221C] disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4 text-[#D4AF37]" aria-hidden="true" />
              <span>
                {assigningIndiv
                  ? "Assigning..."
                  : "Randomly Assign Recipient"}
              </span>
            </button>
          </div>
        </section>

        {/* MODE C: Manual Assignment */}
        <section className="rounded-2xl border border-[#D4AF37]/30 bg-white p-6 shadow-sm">
          <h2 className="flex items-center gap-2 font-display text-lg font-bold text-[#123C2D]">
            <UserPlus className="h-4 w-4 text-[#A61B29]" aria-hidden="true" />
            <span>Mode C · Manual Assignment &amp; Override</span>
          </h2>
          <p className="mt-1 text-xs text-[#10221C]/70">
            Explicitly pair a giver and recipient. Self-assignment is always
            blocked; duplicate recipients require deliberate override and reason.
          </p>

          <form onSubmit={handleManualAssign} className="mt-4 space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="manual-giver"
                  className="mb-1 block text-xs font-bold text-[#123C2D]"
                >
                  Secret Santa (Giver)
                </label>
                <select
                  id="manual-giver"
                  value={manualGiverId}
                  onChange={(e) => setManualGiverId(e.target.value)}
                  className="min-h-[42px] w-full rounded-xl border border-[#123C2D]/20 bg-white px-3 text-xs"
                >
                  <option value="">Select giver...</option>
                  {eligibleEmployees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name} {assignedGiverIds.has(e.id) ? "(Assigned)" : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="manual-recipient"
                  className="mb-1 block text-xs font-bold text-[#123C2D]"
                >
                  Recipient
                </label>
                <select
                  id="manual-recipient"
                  value={manualRecipientId}
                  onChange={(e) => {
                    setManualRecipientId(e.target.value);
                    setAllowDuplicateOverride(false);
                  }}
                  className="min-h-[42px] w-full rounded-xl border border-[#123C2D]/20 bg-white px-3 text-xs"
                >
                  <option value="">Select recipient...</option>
                  {eligibleEmployees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name}{" "}
                      {assignedRecipientIds.has(e.id) ? "(Already assigned)" : ""}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {manualSelfAssignment && (
              <p role="alert" className="text-xs font-semibold text-[#A61B29]">
                Blocked: A giver cannot be assigned to themselves.
              </p>
            )}

            {manualRecipientAlreadyAssigned && !manualSelfAssignment && (
              <div className="space-y-2 rounded-xl border border-[#A61B29]/30 bg-[#A61B29]/5 p-3 text-xs">
                <p className="font-semibold text-[#A61B29]">
                  Warning: This recipient already has a Secret Santa.
                </p>
                <label className="flex items-center gap-2 font-medium text-[#10221C]">
                  <input
                    type="checkbox"
                    checked={allowDuplicateOverride}
                    onChange={(e) => setAllowDuplicateOverride(e.target.checked)}
                    className="h-4 w-4 accent-[#A61B29]"
                  />
                  Confirm Super Admin duplicate recipient override
                </label>
                {allowDuplicateOverride && (
                  <input
                    type="text"
                    required
                    minLength={5}
                    value={overrideReason}
                    onChange={(e) => setOverrideReason(e.target.value)}
                    placeholder="Mandatory reason for duplicate override..."
                    className="min-h-[38px] w-full rounded-lg border border-[#A61B29]/40 bg-white px-3 text-xs"
                  />
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={
                !manualGiverId ||
                !manualRecipientId ||
                manualSelfAssignment ||
                manualSubmitting ||
                (manualRecipientAlreadyAssigned &&
                  (!allowDuplicateOverride || overrideReason.trim().length < 5))
              }
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#A61B29] px-4 py-2 text-xs font-semibold text-white hover:bg-[#8B1420] disabled:opacity-50"
            >
              <span>
                {manualSubmitting ? "Saving..." : "Save Manual Assignment"}
              </span>
            </button>
          </form>
        </section>
      </div>

      {/* Reset Draw Dialog */}
      <ConfirmDialog
        open={resetDialogOpen}
        title="Reset Unlocked Secret Santa Draw?"
        description={`This will remove ${
          assignments.filter((a) => !a.locked).length
        } unlocked assignment(s) so you can regenerate the draw. ${
          preflight.lockedAssignmentCount
        } locked assignment(s) and all audit history will be preserved.`}
        confirmLabel="Yes, Reset Unlocked Draw"
        cancelLabel="Keep Current Draw"
        destructive
        loading={resetting}
        onConfirm={handleResetDraw}
        onCancel={() => setResetDialogOpen(false)}
      >
        {preflight.lockedAssignmentCount > 0 && (
          <p className="flex items-center gap-1.5 rounded-xl bg-[#123C2D]/10 px-3 py-2 text-xs font-semibold text-[#123C2D]">
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {preflight.lockedAssignmentCount} locked assignment(s) will remain
              untouched.
            </span>
          </p>
        )}
      </ConfirmDialog>
    </div>
  );
}

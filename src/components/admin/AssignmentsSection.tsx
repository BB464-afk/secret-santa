"use client";

import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Eye,
  Lock,
  MailCheck,
  MessageSquare,
  RefreshCw,
  Trash2,
  Unlock,
} from "lucide-react";
import type {
  Employee,
  EmployeeResponse,
  SecretSantaAssignment,
} from "@/lib/types";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { CopyButton } from "@/components/ui/CopyButton";
import { useToast } from "@/components/ui/ToastProvider";

export interface EnrichedAssignment extends SecretSantaAssignment {
  recipientResponse: EmployeeResponse | null;
  personalizedMessage: string;
}

interface AssignmentsSectionProps {
  assignments: EnrichedAssignment[];
  eligibleEmployees: Employee[];
  onRefresh: () => Promise<void>;
}

function formatDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Asia/Kolkata",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function AssignmentsSection({
  assignments,
  eligibleEmployees,
  onRefresh,
}: AssignmentsSectionProps) {
  const { showToast } = useToast();

  const [wishlistTarget, setWishlistTarget] =
    useState<EnrichedAssignment | null>(null);
  const [messageTarget, setMessageTarget] =
    useState<EnrichedAssignment | null>(null);

  // Reassign modal
  const [reassignTarget, setReassignTarget] =
    useState<EnrichedAssignment | null>(null);
  const [newRecipientId, setNewRecipientId] = useState("");
  const [allowDuplicate, setAllowDuplicate] = useState(false);
  const [overrideReason, setOverrideReason] = useState("");
  const [reassigning, setReassigning] = useState(false);

  // Remove confirmation
  const [removeTarget, setRemoveTarget] =
    useState<EnrichedAssignment | null>(null);
  const [removing, setRemoving] = useState(false);

  const recipientHolders = new Map<string, string[]>();
  for (const a of assignments) {
    const list = recipientHolders.get(a.recipientEmployeeId) || [];
    list.push(a.giverName);
    recipientHolders.set(a.recipientEmployeeId, list);
  }

  const updateAssignmentAction = async (
    id: string,
    action: "lock" | "unlock" | "markCopied" | "markShared"
  ) => {
    const res = await fetch(`/api/admin/assignments/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showToast({
        variant: "error",
        title: "Action failed",
        description: data.error || "Please try again.",
      });
      return;
    }
    await onRefresh();
    if (action !== "markCopied") {
      showToast({
        variant: "success",
        title:
          action === "lock"
            ? "Assignment locked"
            : action === "unlock"
            ? "Assignment unlocked"
            : "Message marked as shared",
      });
    }
  };

  const openReassign = (a: EnrichedAssignment) => {
    setReassignTarget(a);
    setNewRecipientId(a.recipientEmployeeId);
    setAllowDuplicate(false);
    setOverrideReason("");
  };

  const handleConfirmReassign = async () => {
    if (!reassignTarget || !newRecipientId) return;
    setReassigning(true);
    try {
      const res = await fetch("/api/admin/assignments/manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          giverEmployeeId: reassignTarget.giverEmployeeId,
          recipientEmployeeId: newRecipientId,
          allowDuplicateOverride: allowDuplicate,
          overrideReason,
          confirmReassign: true,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast({
          variant: "error",
          title: "Reassignment failed",
          description: data.error || "Check constraints.",
        });
        return;
      }

      setReassignTarget(null);
      await onRefresh();
      showToast({
        variant: data.messageWarning ? "info" : "success",
        title: "Secret Santa reassigned",
        description:
          data.messageWarning ||
          `${data.assignment.giverName} → ${data.assignment.recipientName}`,
      });
    } finally {
      setReassigning(false);
    }
  };

  const handleRemove = async () => {
    if (!removeTarget) return;
    setRemoving(true);
    try {
      const res = await fetch(`/api/admin/assignments/${removeTarget.id}`, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast({
          variant: "error",
          title: "Cannot remove assignment",
          description: data.error || "Unlock assignment first.",
        });
        return;
      }
      setRemoveTarget(null);
      await onRefresh();
      showToast({ variant: "success", title: "Assignment removed" });
    } finally {
      setRemoving(false);
    }
  };

  const reassignDuplicateHolders =
    reassignTarget && newRecipientId
      ? (recipientHolders.get(newRecipientId) || []).filter(
          (name) => name !== reassignTarget.giverName
        )
      : [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#123C2D]">
          Assignment Management
        </h1>
        <p className="text-sm text-[#10221C]/70">
          Inspect pairings, lock verified assignments, preview &amp; copy
          messages, and track sharing status.
        </p>
      </div>

      <div
        tabIndex={0}
        role="region"
        aria-labelledby="assign-table-caption"
        className="table-wrapper rounded-2xl border border-[#D4AF37]/30 bg-white shadow-sm"
      >
        <table className="w-full text-left text-xs">
          <caption id="assign-table-caption" className="visually-hidden">
            Secret Santa Assignments
          </caption>
          <thead className="border-b border-[#123C2D]/15 bg-[#FFF8ED] font-bold uppercase tracking-wider text-[#123C2D]">
            <tr>
              <th scope="col" className="px-3.5 py-3">Secret Santa</th>
              <th scope="col" className="px-3.5 py-3">Recipient</th>
              <th scope="col" className="px-3.5 py-3">Wishlist</th>
              <th scope="col" className="px-3.5 py-3">Method</th>
              <th scope="col" className="px-3.5 py-3">Status</th>
              <th scope="col" className="px-3.5 py-3">Lock</th>
              <th scope="col" className="px-3.5 py-3">Message Status</th>
              <th scope="col" className="px-3.5 py-3">Assigned</th>
              <th scope="col" className="px-3.5 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#123C2D]/10">
            {assignments.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-4 py-8 text-center text-[#10221C]/60">
                  No Secret Santa assignments yet. Generate a draw from the
                  Secret Santa Draw tab.
                </td>
              </tr>
            ) : (
              assignments.map((a) => {
                const resp = a.recipientResponse;
                return (
                  <tr key={a.id} className="hover:bg-[#FFF8ED]/60">
                    <th scope="row" className="px-3.5 py-3 font-medium">
                      <span className="block font-semibold text-[#123C2D]">
                        {a.giverName}
                      </span>
                      <span className="block text-[11px] font-normal text-[#10221C]/65">
                        {a.giverEmail}
                      </span>
                    </th>
                    <td className="px-3.5 py-3">
                      <span className="block font-semibold text-[#123C2D]">
                        {a.recipientName}
                      </span>
                      <span className="block text-[11px] text-[#10221C]/65">
                        {a.recipientEmail}
                      </span>
                    </td>
                    <td className="px-3.5 py-3">
                      <span className="block">
                        {resp?.categoryNames.length || 0} categories
                      </span>
                      <span className="block text-[11px] text-[#10221C]/65">
                        {resp?.wishlistLinks.length || 0} link(s)
                        {resp?.notes ? " · Has note" : ""}
                      </span>
                    </td>
                    <td className="px-3.5 py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-semibold ${
                          a.method === "MANUAL"
                            ? "bg-amber-100 text-amber-900"
                            : "bg-[#123C2D]/10 text-[#123C2D]"
                        }`}
                      >
                        {a.method === "MANUAL" ? "Manual" : "Random"}
                      </span>
                      {a.manualOverride && (
                        <span className="mt-1 block text-[10px] font-bold text-[#A61B29]">
                          Duplicate Override
                        </span>
                      )}
                    </td>
                    <td className="px-3.5 py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-semibold ${
                          a.status === "NEEDS_REVIEW"
                            ? "bg-[#A61B29] text-white"
                            : "bg-[#123C2D]/10 text-[#123C2D]"
                        }`}
                      >
                        {a.status === "NEEDS_REVIEW" ? "Needs Review" : "Active"}
                      </span>
                    </td>
                    <td className="px-3.5 py-3">
                      <button
                        type="button"
                        onClick={() =>
                          updateAssignmentAction(
                            a.id,
                            a.locked ? "unlock" : "lock"
                          )
                        }
                        aria-label={
                          a.locked
                            ? `Unlock assignment for ${a.giverName}`
                            : `Lock assignment for ${a.giverName}`
                        }
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-semibold ${
                          a.locked
                            ? "bg-[#123C2D] text-[#D4AF37]"
                            : "border border-[#123C2D]/20 text-[#10221C]/70 hover:bg-[#123C2D]/5"
                        }`}
                      >
                        {a.locked ? (
                          <>
                            <Lock className="h-3 w-3" aria-hidden="true" />
                            Locked
                          </>
                        ) : (
                          <>
                            <Unlock className="h-3 w-3" aria-hidden="true" />
                            Unlocked
                          </>
                        )}
                      </button>
                    </td>
                    <td className="px-3.5 py-3">
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 font-semibold ${
                          a.messageStatus === "MARKED_SHARED"
                            ? "bg-[#123C2D] text-[#FFF8ED]"
                            : a.messageStatus === "REQUIRES_UPDATE"
                            ? "bg-[#A61B29] text-white"
                            : a.messageStatus === "COPIED"
                            ? "bg-[#D4AF37]/25 text-[#7A5E08]"
                            : "bg-gray-100 text-gray-700"
                        }`}
                      >
                        {a.messageStatus === "MARKED_SHARED"
                          ? "Marked as Shared"
                          : a.messageStatus === "REQUIRES_UPDATE"
                          ? "Requires Update"
                          : a.messageStatus === "COPIED"
                          ? "Copied"
                          : "Not Copied"}
                      </span>
                    </td>
                    <td className="px-3.5 py-3 text-[11px] text-[#10221C]/70">
                      {formatDate(a.assignedAt)}
                    </td>
                    <td className="px-3.5 py-3 text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setWishlistTarget(a)}
                          title="View recipient wishlist"
                          aria-label={`View recipient wishlist for ${a.recipientName}`}
                          className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#123C2D]/20 px-2 py-1 font-semibold text-[#123C2D] hover:bg-[#123C2D]/5"
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>

                        <button
                          type="button"
                          onClick={() => setMessageTarget(a)}
                          title="Preview personalized message"
                          aria-label={`Preview message for ${a.giverName}`}
                          className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#D4AF37]/50 bg-[#FFF8ED] px-2 py-1 font-semibold text-[#123C2D]"
                        >
                          <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>

                        <CopyButton
                          text={a.personalizedMessage}
                          label="Copy"
                          copiedLabel="Copied"
                          ariaLabel={`Copy personalized message for ${a.giverName}`}
                          onCopied={() =>
                            updateAssignmentAction(a.id, "markCopied")
                          }
                        />

                        {a.messageStatus !== "MARKED_SHARED" && (
                          <button
                            type="button"
                            onClick={() =>
                              updateAssignmentAction(a.id, "markShared")
                            }
                            aria-label={`Mark message as shared for ${a.giverName}`}
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#123C2D] px-2.5 py-1 font-semibold text-[#FFF8ED] hover:bg-[#10221C]"
                          >
                            <MailCheck className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Mark Shared</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => openReassign(a)}
                          disabled={a.locked}
                          aria-label={`Reassign recipient for ${a.giverName}`}
                          className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#123C2D]/20 px-2 py-1 font-semibold text-[#123C2D] disabled:opacity-40"
                        >
                          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>

                        <button
                          type="button"
                          onClick={() => setRemoveTarget(a)}
                          disabled={a.locked}
                          aria-label={`Remove assignment for ${a.giverName}`}
                          className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#A61B29]/25 px-2 py-1 font-semibold text-[#A61B29] disabled:opacity-40"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Recipient Wishlist Modal */}
      <ConfirmDialog
        open={Boolean(wishlistTarget)}
        title={
          wishlistTarget
            ? `${wishlistTarget.recipientName}'s Wishlist`
            : "Wishlist"
        }
        confirmLabel="Done"
        cancelLabel="Close"
        onConfirm={() => setWishlistTarget(null)}
        onCancel={() => setWishlistTarget(null)}
      >
        {wishlistTarget && (
          <div className="space-y-4 text-xs">
            <div>
              <p className="font-bold text-[#123C2D]">Selected Categories</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {(wishlistTarget.recipientResponse?.categoryNames || []).map(
                  (c) => (
                    <span
                      key={c}
                      className="rounded-full border border-[#D4AF37]/50 bg-white px-2.5 py-0.5 font-semibold text-[#123C2D]"
                    >
                      {c}
                    </span>
                  )
                )}
              </div>
            </div>
            <div>
              <p className="font-bold text-[#123C2D]">Additional Notes</p>
              <p className="mt-1 whitespace-pre-wrap rounded-xl bg-white p-3">
                {wishlistTarget.recipientResponse?.notes || "None provided."}
              </p>
            </div>
            <div>
              <p className="font-bold text-[#123C2D]">Wishlist Links</p>
              {wishlistTarget.recipientResponse?.wishlistLinks?.length ? (
                <ul className="mt-1 space-y-1.5">
                  {wishlistTarget.recipientResponse.wishlistLinks.map(
                    (l, i) => (
                      <li key={i}>
                        <a
                          href={l.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 font-semibold text-[#123C2D] underline"
                        >
                          <span>{l.title || l.url}</span>
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      </li>
                    )
                  )}
                </ul>
              ) : (
                <p className="mt-1 text-[#10221C]/65">No links provided.</p>
              )}
            </div>
          </div>
        )}
      </ConfirmDialog>

      {/* Personalized Message Preview Modal */}
      <ConfirmDialog
        open={Boolean(messageTarget)}
        title={
          messageTarget
            ? `Message for ${messageTarget.giverName}`
            : "Message Preview"
        }
        confirmLabel="Mark as Shared"
        cancelLabel="Close"
        onConfirm={async () => {
          if (messageTarget) {
            await updateAssignmentAction(messageTarget.id, "markShared");
            setMessageTarget(null);
          }
        }}
        onCancel={() => setMessageTarget(null)}
      >
        {messageTarget && (
          <div className="space-y-3">
            {messageTarget.messageStatus === "REQUIRES_UPDATE" && (
              <div className="flex items-start gap-2 rounded-xl border border-[#A61B29]/40 bg-[#A61B29]/10 p-3 text-xs font-semibold text-[#A61B29]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  This assignment or wishlist changed after a previous message
                  was copied/shared. Copy and resend this updated message.
                </span>
              </div>
            )}
            <pre className="max-h-72 overflow-y-auto whitespace-pre-wrap rounded-xl border border-[#123C2D]/15 bg-white p-4 font-sans text-xs leading-relaxed text-[#10221C]">
              {messageTarget.personalizedMessage}
            </pre>
            <div className="flex items-center justify-between pt-1">
              <CopyButton
                text={messageTarget.personalizedMessage}
                label="Copy Personalized Message"
                copiedLabel="Copied to Clipboard"
                onCopied={() =>
                  updateAssignmentAction(messageTarget.id, "markCopied")
                }
              />
              <span className="flex items-center gap-1 text-xs text-[#10221C]/70">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#123C2D]" aria-hidden="true" />
                Status: {messageTarget.messageStatus}
              </span>
            </div>
          </div>
        )}
      </ConfirmDialog>

      {/* Reassign Dialog */}
      <ConfirmDialog
        open={Boolean(reassignTarget)}
        title={
          reassignTarget
            ? `Reassign Secret Santa: ${reassignTarget.giverName}`
            : "Reassign"
        }
        description="Confirm recipient change. If a message was already copied or shared, it will be flagged as requiring an update."
        confirmLabel="Confirm Reassignment"
        confirmDisabled={
          !newRecipientId ||
          newRecipientId === reassignTarget?.giverEmployeeId ||
          (reassignDuplicateHolders.length > 0 &&
            (!allowDuplicate || overrideReason.trim().length < 5))
        }
        loading={reassigning}
        onConfirm={handleConfirmReassign}
        onCancel={() => setReassignTarget(null)}
      >
        {reassignTarget && (
          <div className="space-y-3 text-xs">
            {(reassignTarget.messageStatus === "COPIED" ||
              reassignTarget.messageStatus === "MARKED_SHARED") && (
              <div className="rounded-xl border border-[#A61B29]/40 bg-[#A61B29]/10 p-3 font-semibold text-[#A61B29]">
                Warning: A message for {reassignTarget.giverName} was already{" "}
                {reassignTarget.messageStatus === "MARKED_SHARED"
                  ? "marked as shared"
                  : "copied"}
                . Reassigning will mark the message as REQUIRES_UPDATE.
              </div>
            )}

            <div>
              <label
                htmlFor="reassign-recipient"
                className="mb-1 block font-bold text-[#123C2D]"
              >
                New Recipient
              </label>
              <select
                id="reassign-recipient"
                value={newRecipientId}
                onChange={(e) => {
                  setNewRecipientId(e.target.value);
                  setAllowDuplicate(false);
                }}
                className="min-h-[42px] w-full rounded-xl border border-[#123C2D]/20 bg-white px-3"
              >
                {eligibleEmployees
                  .filter((e) => e.id !== reassignTarget.giverEmployeeId)
                  .map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name} ({e.email})
                    </option>
                  ))}
              </select>
            </div>

            {reassignDuplicateHolders.length > 0 && (
              <div className="space-y-2 rounded-xl border border-[#A61B29]/30 bg-[#A61B29]/5 p-3">
                <p className="font-semibold text-[#A61B29]">
                  Impact: {reassignDuplicateHolders.join(", ")} already has this
                  recipient.
                </p>
                <label className="flex items-center gap-2 font-medium">
                  <input
                    type="checkbox"
                    checked={allowDuplicate}
                    onChange={(e) => setAllowDuplicate(e.target.checked)}
                    className="h-4 w-4 accent-[#A61B29]"
                  />
                  Allow duplicate recipient override
                </label>
                {allowDuplicate && (
                  <input
                    type="text"
                    value={overrideReason}
                    onChange={(e) => setOverrideReason(e.target.value)}
                    placeholder="Mandatory override reason (min 5 chars)..."
                    className="min-h-[38px] w-full rounded-lg border border-[#A61B29]/35 bg-white px-3"
                  />
                )}
              </div>
            )}
          </div>
        )}
      </ConfirmDialog>

      {/* Remove Assignment Dialog */}
      <ConfirmDialog
        open={Boolean(removeTarget)}
        title="Remove Secret Santa Assignment?"
        description={
          removeTarget
            ? `Remove the pairing ${removeTarget.giverName} → ${removeTarget.recipientName}? Audit history will be preserved.`
            : undefined
        }
        confirmLabel="Remove Assignment"
        destructive
        loading={removing}
        onConfirm={handleRemove}
        onCancel={() => setRemoveTarget(null)}
      />
    </div>
  );
}

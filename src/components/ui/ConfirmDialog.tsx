"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description?: string;
  children?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  loading?: boolean;
  confirmDisabled?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Accessible modal confirmation dialog built on native <dialog> + showModal()
 * per Modern Web Guidance (inert page, Esc handling, focus return, overscroll containment).
 */
export function ConfirmDialog({
  open,
  title,
  description,
  children,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  destructive = false,
  loading = false,
  confirmDisabled = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.returnValue = "";
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const handleClose = () => {
      dialog.returnValue = "";
      if (open) onCancel();
    };
    dialog.addEventListener("close", handleClose);
    return () => dialog.removeEventListener("close", handleClose);
  }, [open, onCancel]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className="w-[calc(100%-2rem)] max-w-lg rounded-2xl border border-[#D4AF37]/40 bg-[#FFF8ED] p-0 text-[#10221C] shadow-2xl"
    >
      <div className="p-6">
        <div className="flex items-start justify-between gap-4">
          <h1
            id={titleId}
            className="font-display text-xl font-bold text-[#123C2D]"
          >
            {title}
          </h1>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close dialog"
            className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-lg text-[#10221C]/60 transition-colors hover:bg-[#123C2D]/10 hover:text-[#10221C]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {description && (
          <p className="mt-2 text-sm leading-relaxed text-[#10221C]/80">
            {description}
          </p>
        )}

        {children && <div className="mt-4">{children}</div>}

        <div className="mt-6 flex flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            autoFocus={destructive}
            onClick={onCancel}
            disabled={loading}
            className="min-h-[44px] rounded-xl border border-[#123C2D]/25 bg-white px-4 py-2 text-sm font-semibold text-[#10221C] transition-colors hover:bg-[#123C2D]/5 disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            autoFocus={!destructive}
            onClick={onConfirm}
            disabled={loading || confirmDisabled}
            className={`min-h-[44px] rounded-xl px-5 py-2 text-sm font-semibold text-white shadow-sm transition-colors disabled:opacity-50 ${
              destructive
                ? "bg-[#A61B29] hover:bg-[#8B1420]"
                : "bg-[#123C2D] hover:bg-[#10221C]"
            }`}
          >
            {loading ? "Processing..." : confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}

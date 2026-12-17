"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, AlertTriangle } from "lucide-react";

interface CopyButtonProps {
  text: string;
  label?: string;
  copiedLabel?: string;
  ariaLabel?: string;
  onCopied?: () => void;
  className?: string;
}

function legacyCopy(text: string): boolean {
  const previousFocus = document.activeElement as HTMLElement | null;
  const field = Object.assign(document.createElement("textarea"), {
    value: text,
  });
  field.setAttribute("readonly", "");
  field.style.cssText = "position:fixed;inset-block-start:0;opacity:0";
  document.body.append(field);
  field.select();
  try {
    return document.execCommand("copy");
  } finally {
    field.remove();
    previousFocus?.focus({ preventScroll: true });
  }
}

let lastAnnouncedMessage = "";

export function CopyButton({
  text,
  label = "Copy Message",
  copiedLabel = "Copied",
  ariaLabel,
  onCopied,
  className = "",
}: CopyButtonProps) {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");
  const [liveText, setLiveText] = useState("");
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const handleCopy = async () => {
    if (!text) return;
    if (timerRef.current) clearTimeout(timerRef.current);

    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      try {
        ok = legacyCopy(text);
      } catch {
        ok = false;
      }
    }

    let message = ok ? copiedLabel : "Copy failed";
    if (message === lastAnnouncedMessage) {
      message = `${message}\u00A0`;
    }
    lastAnnouncedMessage = message;

    setStatus(ok ? "copied" : "failed");
    setLiveText(message);

    if (ok && onCopied) {
      onCopied();
    }

    timerRef.current = setTimeout(() => {
      setStatus("idle");
      setLiveText("");
    }, 2400);
  };

  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        onClick={handleCopy}
        aria-label={ariaLabel || label}
        data-copied={status === "copied" ? "" : undefined}
        data-failed={status === "failed" ? "" : undefined}
        className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
          status === "copied"
            ? "bg-[#123C2D] text-[#FFF8ED]"
            : status === "failed"
            ? "bg-[#A61B29] text-white"
            : "border border-[#D4AF37]/50 bg-[#FFF8ED] text-[#123C2D] hover:bg-[#D4AF37]/15"
        } ${className}`}
      >
        {status === "copied" ? (
          <Check className="h-3.5 w-3.5" aria-hidden="true" />
        ) : status === "failed" ? (
          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
        ) : (
          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
        )}
        <span>
          {status === "copied"
            ? copiedLabel
            : status === "failed"
            ? "Copy failed"
            : label}
        </span>
      </button>
      <span role="status" className="visually-hidden">
        {liveText}
      </span>
    </span>
  );
}

import React from "react";

interface HiddenBrainsMarkProps {
  variant?: "light" | "dark";
  className?: string;
}

export function HiddenBrainsMark({
  variant = "dark",
  className = "",
}: HiddenBrainsMarkProps) {
  return (
    <div
      className={`inline-flex items-center gap-3 ${
        variant === "dark"
          ? "rounded-xl border border-[#D4AF37]/40 bg-[#10221C] px-3 py-1.5 shadow-sm"
          : ""
      } ${className}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/hiddenbrains-logo.png"
        alt="Hidden Brains"
        width={180}
        height={40}
        className="h-8 w-auto object-contain sm:h-9"
      />
      <span className="hidden border-l border-[#D4AF37]/45 pl-3 font-display text-sm font-bold text-[#D4AF37] sm:inline">
        Secret Santa 2026
      </span>
    </div>
  );
}

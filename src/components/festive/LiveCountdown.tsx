"use client";

import { useEffect, useState } from "react";

interface CountdownProps {
  eventDate: string; // YYYY-MM-DD
  timezone?: string;
}

interface TimeParts {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  reached: boolean;
}

function getTargetUtcMillis(eventDate: string): number {
  // Event day starts at 00:00:00 IST (+05:30)
  const [y, m, d] = eventDate.split("-").map(Number);
  if (!y || !m || !d) return Date.UTC(2026, 11, 25, 0, 0, 0) - 5.5 * 3600_000;
  return Date.UTC(y, m - 1, d, 0, 0, 0) - 5.5 * 3600_000;
}

function computeParts(targetMs: number): TimeParts {
  const diff = targetMs - Date.now();
  if (diff <= 0) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, reached: true };
  }
  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return { days, hours, minutes, seconds, reached: false };
}

export function LiveCountdown({ eventDate }: CountdownProps) {
  const targetMs = getTargetUtcMillis(eventDate);
  const [parts, setParts] = useState<TimeParts>(() => computeParts(targetMs));

  useEffect(() => {
    const timer = setInterval(() => {
      setParts(computeParts(targetMs));
    }, 1000);
    return () => clearInterval(timer);
  }, [targetMs]);

  if (parts.reached) {
    return (
      <div className="inline-flex items-center gap-2 rounded-full border border-[#D4AF37]/50 bg-[#123C2D]/90 px-4 py-2 text-sm font-semibold text-[#FFF8ED] shadow-md">
        <span className="h-2 w-2 rounded-full bg-[#D4AF37]" aria-hidden="true" />
        Christmas Gift Exchange Day is Here!
      </div>
    );
  }

  const cells = [
    { label: "Days", value: parts.days },
    { label: "Hours", value: parts.hours },
    { label: "Mins", value: parts.minutes },
    { label: "Secs", value: parts.seconds },
  ];

  return (
    <div aria-label="Countdown to Secret Santa gift exchange">
      <div className="grid grid-cols-4 gap-2 sm:gap-3">
        {cells.map((cell) => (
          <div
            key={cell.label}
            className="flex flex-col items-center rounded-xl border border-[#D4AF37]/35 bg-[#10221C]/75 px-3 py-2.5 backdrop-blur-sm"
          >
            <span className="font-display text-xl font-bold tabular-nums text-[#FFF8ED] sm:text-2xl">
              {String(cell.value).padStart(2, "0")}
            </span>
            <span className="mt-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#A8BDAE]">
              {cell.label}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

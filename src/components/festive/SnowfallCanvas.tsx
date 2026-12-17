"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";

interface Snowflake {
  x: number;
  y: number;
  r: number;
  speedY: number;
  driftX: number;
  opacity: number;
}

export function SnowfallCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [paused, setPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || reducedMotion || paused) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animId = 0;
    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener("resize", resize);

    const count = Math.min(48, Math.max(20, Math.floor(window.innerWidth / 34)));
    const flakes: Snowflake[] = Array.from({ length: count }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: 1.2 + Math.random() * 2.4,
      speedY: 0.35 + Math.random() * 0.75,
      driftX: (Math.random() - 0.5) * 0.35,
      opacity: 0.25 + Math.random() * 0.45,
    }));

    const tick = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const f of flakes) {
        f.y += f.speedY;
        f.x += f.driftX;
        if (f.y > canvas.height + 6) {
          f.y = -6;
          f.x = Math.random() * canvas.width;
        }
        if (f.x > canvas.width + 6) f.x = -6;
        if (f.x < -6) f.x = canvas.width + 6;

        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 248, 237, ${f.opacity})`;
        ctx.fill();
      }
      animId = requestAnimationFrame(tick);
    };

    animId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", resize);
    };
  }, [paused, reducedMotion]);

  if (reducedMotion) {
    return null;
  }

  return (
    <>
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className={`pointer-events-none fixed inset-0 z-10 transition-opacity duration-300 ${
          paused ? "opacity-0" : "opacity-100"
        }`}
      />
      <button
        type="button"
        onClick={() => setPaused((p) => !p)}
        className="fixed bottom-4 left-4 z-30 inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-[#D4AF37]/40 bg-[#10221C]/80 px-3 py-1.5 text-xs font-medium text-[#FFF8ED] backdrop-blur-md transition-colors hover:bg-[#123C2D]"
      >
        {paused ? (
          <>
            <Play className="h-3.5 w-3.5 text-[#D4AF37]" aria-hidden="true" />
            <span>Play snow</span>
          </>
        ) : (
          <>
            <Pause className="h-3.5 w-3.5 text-[#D4AF37]" aria-hidden="true" />
            <span>Pause snow</span>
          </>
        )}
      </button>
    </>
  );
}

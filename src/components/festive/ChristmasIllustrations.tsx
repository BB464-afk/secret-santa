"use client";

import { motion, useReducedMotion } from "framer-motion";

export function FairyLightsGarland({ paused = false }: { paused?: boolean }) {
  const shouldReduceMotion = useReducedMotion();
  const bulbs = [
    { x: 40, y: 18, color: "#D4AF37", delay: "0s" },
    { x: 115, y: 26, color: "#FFF8ED", delay: "0.4s" },
    { x: 195, y: 20, color: "#A61B29", delay: "0.8s" },
    { x: 275, y: 28, color: "#D4AF37", delay: "1.1s" },
    { x: 355, y: 18, color: "#FFF8ED", delay: "1.5s" },
    { x: 435, y: 27, color: "#D4AF37", delay: "0.3s" },
    { x: 515, y: 19, color: "#A61B29", delay: "0.9s" },
    { x: 595, y: 27, color: "#D4AF37", delay: "1.4s" },
    { x: 675, y: 19, color: "#FFF8ED", delay: "0.6s" },
    { x: 755, y: 26, color: "#D4AF37", delay: "1.2s" },
    { x: 835, y: 18, color: "#A61B29", delay: "0.2s" },
    { x: 915, y: 26, color: "#D4AF37", delay: "1.0s" },
    { x: 995, y: 18, color: "#FFF8ED", delay: "0.7s" },
    { x: 1075, y: 26, color: "#D4AF37", delay: "1.6s" },
    { x: 1155, y: 18, color: "#A61B29", delay: "0.5s" },
  ];

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 top-0 z-10 overflow-hidden"
    >
      <svg
        viewBox="0 0 1200 44"
        fill="none"
        preserveAspectRatio="none"
        className="h-9 w-full sm:h-11"
      >
        <path
          d="M0 10 Q 150 34, 300 16 T 600 18 T 900 16 T 1200 12"
          stroke="rgba(212, 175, 55, 0.45)"
          strokeWidth="1.5"
          fill="none"
        />
        {bulbs.map((bulb, idx) => (
          <g key={idx}>
            <rect
              x={bulb.x - 2}
              y={bulb.y - 6}
              width="4"
              height="4"
              rx="1"
              fill="#D4AF37"
              opacity="0.7"
            />
            <circle
              cx={bulb.x}
              cy={bulb.y}
              r="4.5"
              fill={bulb.color}
              className={
                !shouldReduceMotion && !paused
                  ? "fairy-bulb fairy-bulb-animate"
                  : "fairy-bulb"
              }
              style={{ animationDelay: bulb.delay }}
            />
          </g>
        ))}
      </svg>
    </div>
  );
}

export function WrappedGiftIllustration({
  opened = false,
  className = "",
}: {
  opened?: boolean;
  className?: string;
}) {
  const shouldReduceMotion = useReducedMotion();

  return (
    <svg
      role="img"
      aria-label={
        opened ? "Opened Christmas gift box with golden sparkles" : "Wrapped Christmas gift box"
      }
      viewBox="0 0 180 180"
      fill="none"
      className={className}
    >
      {/* Soft warm glow */}
      <circle cx="90" cy="96" r="70" fill="url(#giftGlow)" />

      {/* Sparkles when opened */}
      {opened && (
        <motion.g
          initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.7 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.45, ease: "easeOut" }}
        >
          <path
            d="M90 18L93 27L102 30L93 33L90 42L87 33L78 30L87 27L90 18Z"
            fill="#D4AF37"
          />
          <path
            d="M42 40L44 46L50 48L44 50L42 56L40 50L34 48L40 46L42 40Z"
            fill="#D4AF37"
          />
          <path
            d="M138 38L140 44L146 46L140 48L138 54L136 48L130 46L136 44L138 38Z"
            fill="#A61B29"
          />
        </motion.g>
      )}

      {/* Box base */}
      <rect
        x="38"
        y="80"
        width="104"
        height="72"
        rx="10"
        fill="#A61B29"
        stroke="#D4AF37"
        strokeWidth="2"
      />
      {/* Vertical ribbon */}
      <rect x="81" y="80" width="18" height="72" fill="#D4AF37" />
      <rect x="84" y="80" width="12" height="72" fill="#FFF8ED" opacity="0.25" />

      {/* Gift lid (animates up & tilts when opened) */}
      <motion.g
        initial={false}
        animate={
          opened
            ? shouldReduceMotion
              ? { y: -16, rotate: -6 }
              : { y: -22, rotate: -9 }
            : { y: 0, rotate: 0 }
        }
        transition={{ type: "spring", stiffness: 210, damping: 16 }}
        style={{ transformOrigin: "90px 72px" }}
      >
        <rect
          x="32"
          y="60"
          width="116"
          height="24"
          rx="7"
          fill="#123C2D"
          stroke="#D4AF37"
          strokeWidth="2"
        />
        <rect x="81" y="60" width="18" height="24" fill="#D4AF37" />
        {/* Bow loops */}
        <path
          d="M90 60C77 45 55 44 55 56C55 63 72 62 90 60Z"
          fill="#D4AF37"
          stroke="#FFF8ED"
          strokeWidth="1.2"
        />
        <path
          d="M90 60C103 45 125 44 125 56C125 63 108 62 90 60Z"
          fill="#D4AF37"
          stroke="#FFF8ED"
          strokeWidth="1.2"
        />
        <circle cx="90" cy="59" r="5.5" fill="#FFF8ED" stroke="#D4AF37" strokeWidth="2" />
      </motion.g>

      <defs>
        <radialGradient id="giftGlow" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(90 96) rotate(90) scale(70)">
          <stop stopColor="#D4AF37" stopOpacity="0.34" />
          <stop offset="1" stopColor="#D4AF37" stopOpacity="0" />
        </radialGradient>
      </defs>
    </svg>
  );
}

export function FestiveOrnamentDivider() {
  return (
    <div
      aria-hidden="true"
      className="my-6 flex items-center justify-center gap-3 text-[#D4AF37]"
    >
      <span className="h-px flex-1 bg-gradient-to-r from-transparent to-[#D4AF37]/50" />
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
        <path
          d="M12 2L13.8 8.2L20 10L13.8 11.8L12 18L10.2 11.8L4 10L10.2 8.2L12 2Z"
          fill="#D4AF37"
        />
      </svg>
      <span className="h-px flex-1 bg-gradient-to-l from-transparent to-[#D4AF37]/50" />
    </div>
  );
}

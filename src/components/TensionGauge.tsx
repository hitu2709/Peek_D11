"use client";

import { motion, useReducedMotion } from "framer-motion";
import { levelOf } from "./ui";

/** Semicircle 0-100 gauge. Colour + label + number, so it never relies on colour alone. */
export function TensionGauge({ value, size = 220 }: { value: number; size?: number }) {
  const reduce = useReducedMotion();
  const meta = levelOf(value);
  const r = 80;
  const c = Math.PI * r; // half circumference
  const pct = Math.max(0, Math.min(100, value)) / 100;
  return (
    <div role="meter" aria-label="Tension" aria-valuemin={0} aria-valuemax={100} aria-valuenow={value} aria-valuetext={`${value}, ${meta.label}`} className="relative mx-auto" style={{ width: size, height: size * 0.62 }}>
      <svg viewBox="0 0 200 120" className="h-full w-full overflow-visible">
        <defs>
          <linearGradient id="gauge-track" x1="0" x2="1">
            <stop offset="0%" stopColor="var(--color-relax)" stopOpacity="0.25" />
            <stop offset="55%" stopColor="var(--color-watch)" stopOpacity="0.25" />
            <stop offset="100%" stopColor="var(--color-look)" stopOpacity="0.25" />
          </linearGradient>
        </defs>
        <path d="M 20 105 A 80 80 0 0 1 180 105" fill="none" stroke="url(#gauge-track)" strokeWidth="14" strokeLinecap="round" />
        <motion.path
          d="M 20 105 A 80 80 0 0 1 180 105"
          fill="none"
          stroke={meta.color}
          strokeWidth="14"
          strokeLinecap="round"
          strokeDasharray={c}
          initial={false}
          animate={{ strokeDashoffset: c * (1 - pct) }}
          transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 90, damping: 18 }}
          style={{ filter: value >= 70 ? `drop-shadow(0 0 8px ${meta.color})` : undefined }}
        />
        {[40, 70].map((t) => {
          const a = Math.PI * (1 - t / 100);
          return <line key={t} x1={100 + 66 * Math.cos(a)} y1={105 - 66 * Math.sin(a)} x2={100 + 72 * Math.cos(a)} y2={105 - 72 * Math.sin(a)} stroke="var(--color-dim)" strokeWidth="1.5" />;
        })}
      </svg>
      <div className="absolute inset-x-0 bottom-0 flex flex-col items-center">
        <span className="font-display text-5xl leading-none font-bold tabular">{value}</span>
        <span className={`mt-1 font-display text-sm font-bold tracking-[0.2em] uppercase ${meta.text}`}>{meta.label}</span>
      </div>
    </div>
  );
}

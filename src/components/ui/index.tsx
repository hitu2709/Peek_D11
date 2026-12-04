"use client";

import { motion } from "framer-motion";
import type { ReactNode } from "react";
import { tensionLevel, type TensionLevel } from "@/lib/model";
import { cn } from "@/lib/utils";

export const LEVEL_META: Record<TensionLevel, { label: string; color: string; text: string; bg: string; ring: string }> = {
  relax: { label: "Relax", color: "var(--color-relax)", text: "text-relax", bg: "bg-relax/10", ring: "ring-relax/30" },
  watch: { label: "Keep an eye", color: "var(--color-watch)", text: "text-watch", bg: "bg-watch/10", ring: "ring-watch/30" },
  look: { label: "LOOK NOW", color: "var(--color-look)", text: "text-look", bg: "bg-look/10", ring: "ring-look/30" },
};
export const levelOf = (t: number) => LEVEL_META[tensionLevel(t)];

export function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  label,
  size = "md",
}: {
  value: T;
  options: { value: T; label: ReactNode }[];
  onChange: (v: T) => void;
  label: string;
  size?: "sm" | "md";
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-xl bg-muted p-1 neu-inset">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={String(o.value)}
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={cn(
              "cursor-pointer rounded-lg font-semibold transition-all duration-200",
              size === "sm" ? "min-h-9 px-2.5 text-xs" : "min-h-10 px-3.5 text-sm",
              active ? "bg-card text-fg neu-sm" : "text-dim hover:text-fg",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <label className="flex min-h-12 cursor-pointer items-center justify-between gap-4 py-1">
      <span>
        <span className="block text-sm font-semibold">{label}</span>
        {hint && <span className="block text-xs text-dim">{hint}</span>}
      </span>
      <button
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={cn("relative h-7 w-12 shrink-0 cursor-pointer rounded-full neu-inset transition-colors duration-200", checked ? "bg-accent" : "bg-muted")}
      >
        <span className={cn("absolute top-1 left-1 h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200", checked && "translate-x-5")} />
      </button>
    </label>
  );
}

export function AiBadge({ ai, className = "" }: { ai: boolean; className?: string }) {
  return (
    <span
      className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold tracking-wide", ai ? "bg-ai/10 text-ai" : "bg-muted text-dim", className)}
      title={ai ? "Written by AI (Groq) from verified match facts" : "Offline template (AI unavailable)"}
    >
      {ai ? "AI" : "Template"}
    </span>
  );
}

/** Raised soft-UI surface. Fades up once on mount. */
export function Card({ children, className = "", delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay, ease: [0.22, 1, 0.36, 1] }}
      className={cn("rounded-[1.25rem] bg-card neu", className)}
    >
      {children}
    </motion.section>
  );
}

export function CardHeader({ title, description, right, className }: { title: ReactNode; description?: ReactNode; right?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-start justify-between gap-4", className)}>
      <div className="min-w-0">
        <h2 className="text-[15px] font-semibold tracking-tight text-fg">{title}</h2>
        {description && <p className="mt-0.5 text-xs text-dim">{description}</p>}
      </div>
      {right}
    </div>
  );
}

/** Button looks shared across the app. */
export const btn = {
  primary:
    "inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-fg font-semibold text-on-dark shadow-[0_6px_16px_-6px_rgb(15_23_42/0.45)] transition-all duration-150 hover:bg-fg/90 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40",
  soft: "inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-card font-semibold text-fg neu-sm transition-all duration-150 hover:text-accent active:neu-inset disabled:cursor-not-allowed disabled:opacity-40",
  ghost: "inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl font-semibold text-dim transition-colors duration-150 hover:bg-muted hover:text-fg",
};

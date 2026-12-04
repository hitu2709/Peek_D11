"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Eye, LockOpen } from "lucide-react";
import { clockAt, type Peek } from "../usePeek";
import { AiBadge } from "../ui";

export function LockScreen({ p }: { p: Peek }) {
  const reduce = useReducedMotion();
  const since = p.away ?? -1;
  const pings = p.alerts.filter((a) => a.index > since).reverse();
  const date = p.tl ? new Date(p.tl.match.date + "T12:00:00").toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" }) : "";
  const missed = Math.max(0, p.cursor - since);
  return (
    <div className="lock-wallpaper relative flex min-h-full flex-1 flex-col px-4 pt-6 pb-6">
      <div className="text-center">
        <p className="text-sm font-medium text-fg/80">{date}</p>
        <p className="font-display text-7xl leading-none font-semibold tracking-tight tabular" aria-label={`Time ${clockAt(p.current ?? undefined)}`}>
          {clockAt(p.current ?? undefined)}
        </p>
        <p className="mx-auto mt-3 inline-flex items-center gap-1.5 rounded-full bg-white/60 px-3 py-1 text-xs font-medium text-fg/80 ring-1 ring-white/70 backdrop-blur">
          <Eye className="h-3.5 w-3.5 text-accent" aria-hidden />
          Peek is watching · {p.rules.length} rule{p.rules.length === 1 ? "" : "s"}
          {p.smartAlerts ? " + smart alerts" : ""}
        </p>
      </div>

      <ul className="mt-6 flex-1 space-y-2" aria-live="polite" aria-label="Notifications">
        <AnimatePresence initial={false}>
          {pings.map((a) => (
            <motion.li
              key={a.id}
              layout
              initial={reduce ? false : { opacity: 0, y: -24, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ type: "spring", stiffness: 380, damping: 30 }}
              className="relative overflow-hidden rounded-2xl bg-white/75 p-3 pl-4 shadow-[0_10px_24px_-14px_rgb(15_23_42/0.35)] ring-1 ring-white/80 backdrop-blur-xl"
            >
              <span className={`absolute inset-y-0 left-0 w-1 ${a.level === "look" ? "bg-look" : "bg-watch"}`} aria-hidden />
              <div className="flex items-center gap-2 text-[11px] text-dim">
                <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-accent text-on-dark">
                  <Eye className="h-3 w-3" strokeWidth={3} aria-hidden />
                </span>
                <span className="font-semibold tracking-wide">PEEK</span>
                <span>· {p.tl?.snapshots[a.index].label} ov</span>
                <AiBadge ai={a.ai} className="ml-auto" />
              </div>
              <p className="mt-1.5 text-[15px] leading-snug font-bold">{a.title}</p>
              <p className="text-sm leading-snug text-fg/85">{a.body}</p>
            </motion.li>
          ))}
        </AnimatePresence>
        {pings.length === 0 && (
          <li className="pt-10 text-center text-sm text-dim">
            No pings. Nothing worth your attention yet.
            <br />
            Go do your thing.
          </li>
        )}
      </ul>

      <div className="mt-4 text-center">
        <button
          onClick={p.comeBack}
          className="inline-flex min-h-14 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-fg text-base font-bold text-on-dark shadow-[0_12px_30px_-12px_rgb(15_23_42/0.55)] transition-transform duration-150 active:scale-[0.98]"
        >
          <LockOpen className="h-5 w-5" aria-hidden /> I&apos;m back
        </button>
        <p className="mt-2 text-xs text-dim">{missed > 0 ? `${missed} deliveries since you left. Unlock for your catch-up.` : "Unlock any time"}</p>
      </div>
    </div>
  );
}

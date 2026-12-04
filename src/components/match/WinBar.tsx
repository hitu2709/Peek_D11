"use client";

import { motion } from "framer-motion";
import { matchColors } from "@/lib/matches";
import { short } from "@/lib/rules";
import type { MatchTimeline, Snapshot } from "@/lib/types";

export function WinBar({ tl, s }: { tl: MatchTimeline; s: Snapshot | null }) {
  const [a, b] = tl.teams;
  const [ca, cb] = matchColors(a, b);
  const p = s ? s.pFirst : 0.5;
  const pa = Math.round(p * 100);
  return (
    <div>
      <div className="mb-2 flex items-center justify-between text-sm font-semibold tabular">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: ca }} aria-hidden />
          {short(a)} {pa}%
        </span>
        <span className="text-xs font-medium text-dim">Win probability</span>
        <span className="inline-flex items-center gap-1.5">
          {100 - pa}% {short(b)}
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: cb }} aria-hidden />
        </span>
      </div>
      <div className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-muted p-0.5 neu-inset" role="img" aria-label={`${a} ${pa} percent, ${b} ${100 - pa} percent`}>
        <motion.div className="h-full rounded-full" style={{ background: ca }} initial={false} animate={{ width: `${pa}%` }} transition={{ type: "spring", stiffness: 120, damping: 20 }} />
        <div className="h-full flex-1 rounded-full" style={{ background: cb }} />
      </div>
    </div>
  );
}

"use client";

import { AnimatePresence, motion } from "framer-motion";
import { CloudRain } from "lucide-react";
import { oversText } from "@/lib/engine";
import { matchColors } from "@/lib/matches";
import { short } from "@/lib/rules";
import type { MatchTimeline, Snapshot } from "@/lib/types";
import { Card } from "../ui";

function glyphClass(g: string) {
  if (g === "W") return "bg-look text-on-dark";
  if (g === "6") return "bg-ai text-on-dark";
  if (g === "4") return "bg-accent text-on-dark";
  if (/wd|nb|lb|b/.test(g)) return "bg-watch/10 text-watch";
  if (g === "0") return "bg-muted text-dim";
  return "bg-card text-fg neu-sm";
}

export function Scoreboard({ tl, s, delay = 0 }: { tl: MatchTimeline; s: Snapshot | null; delay?: number }) {
  const [a, b] = tl.teams;
  const [ca, cb] = matchColors(a, b);
  const color = (team: string) => (team === a ? ca : cb);
  const firstFinal = tl.snapshots.findLast((x) => x.inn === 0);
  const inn0 = s ? (s.inn === 0 ? s : firstFinal) : null;
  const inn1 = s && s.inn === 1 ? s : null;
  const ball = s ? tl.match.balls[s.index] : null;

  const row = (team: string, snap: Snapshot | null | undefined, active: boolean, yetToBat: boolean) => (
    <div className={`flex items-baseline justify-between gap-3 ${active ? "" : "opacity-60"}`}>
      <div className="flex items-center gap-2.5">
        <span className="h-7 w-1.5 rounded-full" style={{ background: color(team) }} aria-hidden />
        <span className="font-display text-2xl font-bold tracking-wide">{short(team)}</span>
        <span className="hidden text-sm text-dim sm:inline">{team}</span>
      </div>
      <div className="font-display tabular">
        {yetToBat || !snap ? (
          <span className="text-base text-dim">Yet to bat</span>
        ) : (
          <>
            <span className="text-4xl font-bold">
              {snap.score}/{snap.wickets}
            </span>
            <span className="ml-2 text-lg text-dim">({oversText(snap.legalBalls)})</span>
          </>
        )}
      </div>
    </div>
  );

  return (
    <Card className="p-5" delay={delay}>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-xs font-semibold tracking-[0.16em] text-dim uppercase">The match you&apos;re not watching</h2>
        {s && !s.matchOver && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-look/10 px-2.5 py-1 text-[11px] font-bold tracking-wider text-look">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-look" aria-hidden />
            REPLAYING LIVE
          </span>
        )}
      </div>

      <div className="space-y-2">
        {row(a, inn0, !s || s.inn === 0, false)}
        {row(b, inn1, !!s && s.inn === 1, !inn1)}
      </div>

      {!s && <p className="mt-4 text-sm text-dim">{tl.match.hook} Press play or lock the phone to start.</p>}

      {s && (
        <>
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-line/60 pt-3 text-sm tabular">
            {s.matchOver ? (
              <span className="font-semibold text-accent">{tl.match.result}</span>
            ) : s.inn === 1 && s.runsNeeded != null ? (
              <>
                <span className="font-semibold">
                  Need <span className="text-fg">{s.runsNeeded}</span> off {s.ballsLeft}
                </span>
                <span className="text-dim">RRR {s.rrr?.toFixed(2)}</span>
                <span className="text-dim">CRR {s.crr.toFixed(2)}</span>
                <span className="text-dim">Target {s.target}{s.maxBalls !== 120 ? ` (${s.maxBalls / 6} ov)` : ""}</span>
              </>
            ) : (
              <>
                <span className="text-dim">CRR {s.crr.toFixed(2)}</span>
                <span className="text-dim">{s.ballsLeft} balls left</span>
              </>
            )}
          </div>

          {!s.matchOver && (
            <div className="mt-3 grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
              <div className="rounded-xl bg-card-2 px-3 py-2.5 neu-inset">
                {[s.striker, s.nonStriker].map(
                  (p, i) =>
                    p && (
                      <div key={p.name} className={`flex justify-between tabular ${p.out ? "text-dim line-through" : ""}`}>
                        <span>
                          {p.name}
                          {i === 0 && !p.out ? " *" : ""}
                        </span>
                        <span>
                          {p.runs} <span className="text-dim">({p.balls})</span>
                        </span>
                      </div>
                    ),
                )}
              </div>
              <div className="rounded-xl bg-card-2 px-3 py-2.5 neu-inset">
                {s.bowler && (
                  <div className="flex justify-between tabular">
                    <span>{s.bowler.name}</span>
                    <span>
                      {oversText(s.bowler.balls)}-{s.bowler.runs}-{s.bowler.wickets}
                    </span>
                  </div>
                )}
                <div className="mt-1.5 flex flex-wrap gap-1" aria-label="This over">
                  {s.thisOver.map((g, i) => (
                    <span key={i} className={`inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-[11px] font-bold ${glyphClass(g)}`}>
                      {g}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}

          <div className="mt-3 min-h-6" aria-live="off">
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.p
                key={s.index}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2 }}
                className="text-sm"
              >
                <span className="mr-2 font-display font-bold text-dim tabular">{s.label}</span>
                <span className={s.event.kind === "wicket" ? "font-semibold text-look" : s.event.kind === "six" || s.event.kind === "four" ? "font-semibold" : ""}>
                  {s.event.text}
                </span>
                {s.event.milestone && <span className="ml-2 rounded-full bg-accent/10 px-2 py-0.5 text-xs font-semibold text-accent">{s.event.milestone}</span>}
              </motion.p>
            </AnimatePresence>
          </div>
          {ball?.note && (
            <p className="mt-2 flex items-center gap-2 rounded-xl bg-watch/10 px-3 py-2 text-sm text-watch">
              <CloudRain className="h-4 w-4 shrink-0" aria-hidden /> {ball.note}
            </p>
          )}
        </>
      )}
    </Card>
  );
}

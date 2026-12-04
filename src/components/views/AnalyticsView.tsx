"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Activity, BellRing, ChevronRight, Gauge, Percent, TrendingDown, TrendingUp, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { topSwings } from "@/lib/analytics";
import { oversText } from "@/lib/engine";
import { short } from "@/lib/rules";
import { myWinPct } from "@/lib/story";
import { cn } from "@/lib/utils";
import { ManhattanChart, ScoringMix, WinProbChart, WormChart } from "../analytics/Charts";
import { TensionChart } from "../match/TensionChart";
import { PageTitle } from "../shell/Shell";
import { Card, CardHeader, levelOf } from "../ui";
import { SPEEDS, type Peek } from "../usePeek";

function Kpi({ icon: Icon, label, value, sub, tone, delay }: { icon: LucideIcon; label: string; value: ReactNode; sub: ReactNode; tone?: string; delay: number }) {
  return (
    <Card className="p-4" delay={delay}>
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium text-dim">{label}</p>
        <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-card-2 neu-inset">
          <Icon className="h-4 w-4 text-dim" aria-hidden />
        </span>
      </div>
      <div className={cn("mt-2 font-display text-[28px] leading-none font-bold tabular", tone)}>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span key={String(value)} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.18 }} className="inline-block">
            {value}
          </motion.span>
        </AnimatePresence>
      </div>
      <p className="mt-1.5 truncate text-xs text-dim">{sub}</p>
    </Card>
  );
}

export function AnalyticsView({ p, onExplain }: { p: Peek; onExplain: (index: number) => void }) {
  const tl = p.tl;
  if (!tl) return null;
  const s = p.current;
  const side = p.settings.side;
  // charts re-animate on every ball: keep the motion shorter than the gap between balls
  const animMs = Math.min(500, Math.round(SPEEDS[p.speedIdx].ms * 0.7));
  const win = s ? myWinPct(s, tl, side) : null;
  const prev = s && p.cursor >= 6 ? myWinPct(tl.snapshots[p.cursor - 6], tl, side) : null;
  const trend = win != null && prev != null ? win - prev : 0;
  const peak = tl.snapshots.slice(0, p.cursor + 1).reduce((m, x) => Math.max(m, x.tension), 0);
  const swings = topSwings(tl, p.cursor, side);

  return (
    <div className="space-y-5">
      <PageTitle title="Match analytics" description={`Everything Peek's model sees, ball by ball. Charts only show what has happened so far, so nothing is spoiled. Supporting ${side}.`} />

      <div className="grid grid-cols-2 gap-4 @3xl:grid-cols-4">
        <Kpi
          icon={Activity}
          label={s ? `${short(s.battingTeam)} batting` : "Score"}
          value={s ? `${s.score}/${s.wickets}` : "–"}
          sub={s ? (s.matchOver ? tl.match.result : `${oversText(s.legalBalls)} ov${s.runsNeeded != null ? ` · need ${s.runsNeeded} off ${s.ballsLeft}` : ` · CRR ${s.crr.toFixed(2)}`}`) : "Press Start match"}
          delay={0}
        />
        <Kpi
          icon={Percent}
          label={`${short(side)} win chance`}
          value={win != null ? `${win}%` : "–"}
          sub={
            win == null ? (
              "Updates every ball"
            ) : (
              <span className={cn("inline-flex items-center gap-1", trend > 1 ? "text-relax" : trend < -1 ? "text-look" : "")}>
                {trend >= 0 ? <TrendingUp className="h-3.5 w-3.5" aria-hidden /> : <TrendingDown className="h-3.5 w-3.5" aria-hidden />}
                {trend > 0 ? "+" : ""}
                {trend} pts in the last 6 balls
              </span>
            )
          }
          delay={0.05}
        />
        <Kpi icon={Gauge} label="Tension now" value={s ? s.tension : "–"} tone={s ? levelOf(s.tension).text : undefined} sub={s ? `${levelOf(s.tension).label} · peak ${peak}` : "0 to 100"} delay={0.1} />
        <Kpi icon={BellRing} label="Pings sent" value={p.alerts.length} sub={`${Math.max(p.cursor + 1, 0)} balls watched for you`} delay={0.15} />
      </div>

      <WinProbChart tl={tl} cursor={p.cursor} side={side} animMs={animMs} delay={0.1} />

      <div className="grid gap-5 @4xl:grid-cols-2">
        <ManhattanChart tl={tl} cursor={p.cursor} animMs={animMs} delay={0.15} />
        <WormChart tl={tl} cursor={p.cursor} animMs={animMs} delay={0.2} />
      </div>

      <TensionChart tl={tl} cursor={p.cursor} alerts={p.alerts} onPick={onExplain} animMs={animMs} delay={0.2} />

      <div className="grid gap-5 @4xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <ScoringMix tl={tl} cursor={p.cursor} animMs={animMs} delay={0.25} />
        <Card className="p-5" delay={0.3}>
          <CardHeader title="Biggest swings" description={`The balls that moved ${short(side)}'s chances most. Click one to ask why.`} />
          {swings.length === 0 ? (
            <p className="mt-6 rounded-2xl bg-card-2 px-4 py-8 text-center text-sm text-dim neu-inset">No balls bowled yet.</p>
          ) : (
            <ol className="mt-3 space-y-2">
              {swings.map((w, n) => (
                <motion.li key={w.i} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25, delay: n * 0.04 }}>
                  <button onClick={() => onExplain(w.i)} className="group flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors hover:bg-card-2">
                    <span
                      className={cn(
                        "inline-flex w-16 shrink-0 justify-center rounded-lg px-2 py-1 text-xs font-bold tabular",
                        w.delta >= 0 ? "bg-relax/10 text-relax" : "bg-look/10 text-look",
                      )}
                    >
                      {w.delta > 0 ? "+" : ""}
                      {w.delta.toFixed(1)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{w.text}</span>
                      <span className="block text-xs text-dim tabular">
                        {short(w.team)} batting · over {w.label}
                      </span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-dim transition-transform group-hover:translate-x-0.5" aria-hidden />
                  </button>
                </motion.li>
              ))}
            </ol>
          )}
          <p className="mt-3 text-[11px] text-dim">Points of win probability for {short(side)}. Positive is good news for you.</p>
        </Card>
      </div>
    </div>
  );
}

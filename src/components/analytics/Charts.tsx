"use client";

import { useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Label, Line, LineChart, Pie, PieChart, ReferenceDot, ReferenceLine, XAxis, YAxis } from "recharts";
import { ballSeries, overSeries, scoringMix, type BallPoint, type OverRow } from "@/lib/analytics";
import { matchColors } from "@/lib/matches";
import { short } from "@/lib/rules";
import type { MatchTimeline } from "@/lib/types";
import { Card, CardHeader, Segmented } from "../ui";
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from "../ui/chart";

interface Common {
  tl: MatchTimeline;
  cursor: number;
  animMs: number;
  delay?: number;
}

function Empty({ show, text = "Start the match to fill this chart." }: { show: boolean; text?: string }) {
  if (!show) return null;
  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
      <span className="rounded-full bg-card/90 px-3 py-1.5 text-xs text-dim neu-sm">{text}</span>
    </div>
  );
}

/* ------------------------------------------------------------------ win probability */
export function WinProbChart({ tl, cursor, side, animMs, delay }: Common & { side: string }) {
  const data = ballSeries(tl, cursor, side);
  const config = { win: { label: `${short(side)} win chance`, color: "var(--color-accent)" } } satisfies ChartConfig;
  const inningsBreak = tl.snapshots.findIndex((s) => s.inn === 1);
  const wickets = data.filter((d) => d.wicket && d.win != null);
  const now = cursor >= 0 ? data[cursor]?.win : null;
  return (
    <Card className="p-5" delay={delay}>
      <CardHeader
        title="Win probability"
        description={`${short(side)}'s chance of winning after every ball. Dots mark wickets.`}
        right={
          <div className="text-right tabular">
            <div className="font-display text-3xl leading-none font-bold">{now != null ? `${Math.round(now)}%` : "–"}</div>
            <div className="mt-1 text-[11px] text-dim">{short(side)} now</div>
          </div>
        }
      />
      <div className="relative">
        <ChartContainer config={config} className="mt-3 aspect-auto h-64 w-full">
          <AreaChart data={data} margin={{ top: 12, right: 8, bottom: 0, left: -20 }} accessibilityLayer>
            <defs>
              <linearGradient id="win-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--color-win)" stopOpacity={0.22} />
                <stop offset="100%" stopColor="var(--color-win)" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} strokeDasharray="3 6" />
            <XAxis dataKey="i" type="number" domain={[0, tl.snapshots.length - 1]} hide />
            <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} interval={0} tickFormatter={(v) => `${v}%`} tickLine={false} axisLine={false} tickMargin={4} />
            <ReferenceLine y={50} stroke="var(--color-dim)" strokeDasharray="4 4" strokeOpacity={0.5} />
            {inningsBreak > 0 && <ReferenceLine x={inningsBreak - 0.5} stroke="var(--color-line)" label={{ value: "Innings break", fill: "var(--color-dim)", fontSize: 10, position: "insideTopRight" }} />}
            <ChartTooltip
              cursor={{ strokeDasharray: "3 3" }}
              content={
                <ChartTooltipContent
                  indicator="line"
                  labelFormatter={(_, payload) => (payload[0]?.payload as BallPoint | undefined)?.label ?? ""}
                  formatter={(v) => (
                    <>
                      <span className="text-dim">{short(side)} win chance</span>
                      <span className="ml-auto pl-3 font-semibold tabular">{Number(v).toFixed(1)}%</span>
                    </>
                  )}
                />
              }
            />
            <Area type="monotone" dataKey="win" baseValue={50} stroke="var(--color-win)" strokeWidth={2.25} fill="url(#win-fill)" connectNulls={false} isAnimationActive={animMs > 0} animationDuration={animMs} animationEasing="ease-out" />
            {wickets.map((w) => (
              <ReferenceDot key={w.i} x={w.i} y={w.win!} r={4} fill="var(--color-look)" stroke="var(--color-card)" strokeWidth={2} />
            ))}
          </AreaChart>
        </ChartContainer>
        <Empty show={cursor < 0} />
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ runs per over */
export function ManhattanChart({ tl, cursor, animMs, delay }: Common) {
  const [a, b] = tl.teams;
  const [ca, cb] = matchColors(a, b);
  const data = overSeries(tl, cursor);
  const config = { a: { label: short(a), color: ca }, b: { label: short(b), color: cb } } satisfies ChartConfig;
  return (
    <Card className="p-5" delay={delay}>
      <CardHeader title="Runs per over" description="The Manhattan. Tall bars are big overs; hover for wickets." />
      <div className="relative">
        <ChartContainer config={config} className="mt-3 aspect-auto h-60 w-full">
          <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: -24 }} barGap={2} accessibilityLayer>
            <CartesianGrid vertical={false} strokeDasharray="3 6" />
            <XAxis dataKey="over" tickLine={false} axisLine={false} tickMargin={6} interval="preserveStartEnd" />
            <YAxis tickLine={false} axisLine={false} allowDecimals={false} tickMargin={4} />
            <ChartTooltip
              content={
                <ChartTooltipContent
                  labelFormatter={(l) => `Over ${l}`}
                  formatter={(v, key, item) => {
                    const row = item.payload as unknown as OverRow;
                    const w = key === "a" ? row.aW : row.bW;
                    return (
                      <>
                        <span className="text-dim">{config[key as "a" | "b"].label}</span>
                        <span className="ml-auto pl-3 font-semibold tabular">
                          {String(v)} run{v === 1 ? "" : "s"}
                          {w ? <span className="text-look"> · {w} wkt{w > 1 ? "s" : ""}</span> : null}
                        </span>
                      </>
                    );
                  }}
                />
              }
            />
            <ChartLegend content={<ChartLegendContent />} />
            <Bar dataKey="a" fill="var(--color-a)" radius={[4, 4, 0, 0]} isAnimationActive={animMs > 0} animationDuration={animMs} />
            <Bar dataKey="b" fill="var(--color-b)" radius={[4, 4, 0, 0]} isAnimationActive={animMs > 0} animationDuration={animMs} />
          </BarChart>
        </ChartContainer>
        <Empty show={cursor < 0} />
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ cumulative runs */
export function WormChart({ tl, cursor, animMs, delay }: Common) {
  const [a, b] = tl.teams;
  const [ca, cb] = matchColors(a, b);
  const data = overSeries(tl, cursor);
  const target = tl.snapshots.find((s) => s.inn === 1)?.target ?? null;
  const showTarget = target != null && cursor >= 0 && tl.snapshots[cursor].inn === 1;
  const config = { aTotal: { label: short(a), color: ca }, bTotal: { label: short(b), color: cb } } satisfies ChartConfig;
  return (
    <Card className="p-5" delay={delay}>
      <CardHeader title="The worm" description="Cumulative runs, over by over. Where the chase sits against the first innings." />
      <div className="relative">
        <ChartContainer config={config} className="mt-3 aspect-auto h-60 w-full">
          <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -18 }} accessibilityLayer>
            <CartesianGrid vertical={false} strokeDasharray="3 6" />
            <XAxis dataKey="over" tickLine={false} axisLine={false} tickMargin={6} interval="preserveStartEnd" />
            <YAxis tickLine={false} axisLine={false} allowDecimals={false} tickMargin={4} />
            {showTarget && <ReferenceLine y={target} stroke="var(--color-dim)" strokeDasharray="4 4" label={{ value: `Target ${target}`, fill: "var(--color-dim)", fontSize: 10, position: "insideTopLeft" }} />}
            <ChartTooltip cursor={{ strokeDasharray: "3 3" }} content={<ChartTooltipContent indicator="line" labelFormatter={(l) => `After over ${l}`} />} />
            <ChartLegend content={<ChartLegendContent />} />
            <Line type="monotone" dataKey="aTotal" stroke="var(--color-aTotal)" strokeWidth={2.25} dot={false} activeDot={{ r: 4 }} connectNulls={false} isAnimationActive={animMs > 0} animationDuration={animMs} />
            <Line type="monotone" dataKey="bTotal" stroke="var(--color-bTotal)" strokeWidth={2.25} dot={false} activeDot={{ r: 4 }} connectNulls={false} isAnimationActive={animMs > 0} animationDuration={animMs} />
          </LineChart>
        </ChartContainer>
        <Empty show={cursor < 0} />
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ how runs came */
const MIX_COLORS: Record<string, string> = { dots: "#cbd5e1", running: "#64748b", fours: "#10b981", sixes: "#047857", extras: "#f59e0b" };

export function ScoringMix({ tl, cursor, animMs, delay }: Common) {
  // follows the innings in progress until the fan picks one
  const [pick, setPick] = useState<0 | 1 | null>(null);
  const shown = pick ?? (cursor >= 0 ? tl.snapshots[cursor].inn : 0);
  const mix = scoringMix(tl, cursor, shown);
  const runs = mix.reduce((n, s) => n + s.runs, 0);
  const boundaryRuns = mix.filter((s) => s.key === "fours" || s.key === "sixes").reduce((n, s) => n + s.runs, 0);
  const balls = mix.filter((s) => s.key !== "extras").reduce((n, s) => n + s.balls, 0);
  const data = mix.filter((s) => s.balls > 0).map((s) => ({ ...s, fill: MIX_COLORS[s.key] }));
  const config = Object.fromEntries(mix.map((s) => [s.key, { label: s.label, color: MIX_COLORS[s.key] }])) satisfies ChartConfig;
  return (
    <Card className="p-5" delay={delay}>
      <CardHeader
        title="How the runs came"
        description="Share of deliveries by outcome."
        right={<Segmented size="sm" label="Innings" value={shown} onChange={setPick} options={tl.teams.map((t, i) => ({ value: i as 0 | 1, label: short(t) }))} />}
      />
      <div className="relative mt-2 grid items-center gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
        <ChartContainer config={config} className="mx-auto aspect-square h-52">
          <PieChart>
            <ChartTooltip
              content={
                <ChartTooltipContent
                  hideLabel
                  nameKey="key"
                  formatter={(v, key, item) => {
                    const s = item.payload as unknown as (typeof data)[number];
                    return (
                      <>
                        <span className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: s.fill }} aria-hidden />
                        <span className="text-dim">{s.label}</span>
                        <span className="ml-auto pl-3 font-semibold tabular">
                          {String(v)} balls{s.runs ? ` · ${s.runs} runs` : ""}
                        </span>
                      </>
                    );
                  }}
                />
              }
            />
            <Pie data={data} dataKey="balls" nameKey="key" innerRadius={58} outerRadius={84} paddingAngle={2} cornerRadius={4} strokeWidth={0} isAnimationActive={animMs > 0} animationDuration={Math.max(animMs, 500)}>
              {data.map((d) => (
                <Cell key={d.key} fill={d.fill} />
              ))}
              <Label
                content={({ viewBox }) => {
                  if (!viewBox || !("cx" in viewBox)) return null;
                  const { cx, cy } = viewBox as { cx: number; cy: number };
                  return (
                    <text x={cx} y={cy} textAnchor="middle" dominantBaseline="middle">
                      <tspan x={cx} y={cy - 6} className="fill-fg text-2xl font-bold">
                        {runs}
                      </tspan>
                      <tspan x={cx} y={cy + 16} className="fill-dim text-[11px]">
                        runs, {balls} balls
                      </tspan>
                    </text>
                  );
                }}
              />
            </Pie>
          </PieChart>
        </ChartContainer>
        <ul className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs sm:grid-cols-1">
          {mix.map((s) => (
            <li key={s.key} className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: MIX_COLORS[s.key] }} aria-hidden />
              <span className="text-dim">{s.label}</span>
              <span className="ml-auto pl-2 font-semibold tabular">{s.balls}</span>
            </li>
          ))}
          <li className="col-span-2 mt-1 border-t border-line/60 pt-1.5 text-dim sm:col-span-1">
            Boundaries: <span className="font-semibold text-fg tabular">{runs ? Math.round((boundaryRuns / runs) * 100) : 0}%</span> of runs
          </li>
        </ul>
        <Empty show={balls === 0} text={cursor < 0 ? "Start the match to fill this chart." : "This innings hasn't started yet."} />
      </div>
    </Card>
  );
}

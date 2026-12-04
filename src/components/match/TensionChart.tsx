"use client";

import { Area, AreaChart, CartesianGrid, ReferenceDot, ReferenceLine, XAxis, YAxis } from "recharts";
import { short } from "@/lib/rules";
import type { Alert, MatchTimeline } from "@/lib/types";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "../ui/chart";
import { Card, CardHeader, levelOf } from "../ui";

interface Point {
  i: number;
  t: number | null;
  label: string;
  score: string;
}

const config = { t: { label: "Tension", color: "var(--color-watch)" } } satisfies ChartConfig;

export function TensionChart({
  tl,
  cursor,
  alerts,
  onPick,
  animMs = 400,
  delay = 0,
  height = "h-56",
}: {
  tl: MatchTimeline;
  cursor: number;
  alerts: Alert[];
  onPick: (index: number) => void;
  animMs?: number;
  delay?: number;
  height?: string;
}) {
  const data: Point[] = tl.snapshots.map((s) => ({
    i: s.index,
    t: s.index <= cursor ? s.tension : null,
    label: `${short(s.battingTeam)} ${s.label}`,
    score: `${s.score}/${s.wickets}`,
  }));
  const inningsBreak = tl.snapshots.findIndex((s) => s.inn === 1);
  const cur = cursor >= 0 ? tl.snapshots[cursor] : null;
  const peak = tl.snapshots.slice(0, cursor + 1).reduce((m, s) => Math.max(m, s.tension), 0);
  const seen = alerts.filter((a) => a.index <= cursor);

  return (
    <Card className="p-5" delay={delay}>
      <CardHeader
        title="Tension curve"
        description="How much the next ball can swing the result. Click any point to ask why."
        right={
          <div className="text-right tabular">
            <div className={`font-display text-3xl leading-none font-bold ${cur ? levelOf(cur.tension).text : "text-dim"}`}>{cur ? cur.tension : "–"}</div>
            <div className="mt-1 text-[11px] text-dim">peak {peak}</div>
          </div>
        }
      />
      <ChartContainer config={config} className={`mt-3 aspect-auto w-full ${height}`}>
        <AreaChart
          data={data}
          margin={{ top: 12, right: 8, bottom: 0, left: -26 }}
          onClick={(e) => {
            const i = Number((e as { activeLabel?: string | number } | null)?.activeLabel);
            if (Number.isFinite(i) && i <= cursor) onPick(i);
          }}
          style={{ cursor: "pointer" }}
          accessibilityLayer
        >
          <defs>
            <linearGradient id="tension-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-look)" stopOpacity={0.28} />
              <stop offset="40%" stopColor="var(--color-watch)" stopOpacity={0.16} />
              <stop offset="100%" stopColor="var(--color-relax)" stopOpacity={0.03} />
            </linearGradient>
            <linearGradient id="tension-stroke" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-look)" />
              <stop offset="45%" stopColor="var(--color-watch)" />
              <stop offset="100%" stopColor="var(--color-relax)" />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} strokeDasharray="3 6" />
          <XAxis dataKey="i" type="number" domain={[0, tl.snapshots.length - 1]} hide />
          <YAxis domain={[0, 100]} ticks={[0, 40, 70, 100]} interval={0} tickLine={false} axisLine={false} tickMargin={4} />
          <ReferenceLine y={70} stroke="var(--color-look)" strokeDasharray="4 4" strokeOpacity={0.5} label={{ value: "LOOK NOW", fill: "var(--color-look)", fontSize: 10, position: "insideTopLeft" }} />
          <ReferenceLine y={40} stroke="var(--color-watch)" strokeDasharray="4 4" strokeOpacity={0.4} label={{ value: "KEEP AN EYE", fill: "var(--color-watch)", fontSize: 10, position: "insideTopLeft" }} />
          {inningsBreak > 0 && <ReferenceLine x={inningsBreak - 0.5} stroke="var(--color-line)" label={{ value: "Innings break", fill: "var(--color-dim)", fontSize: 10, position: "insideTopRight" }} />}
          <ChartTooltip
            cursor={{ strokeDasharray: "3 3" }}
            content={
              <ChartTooltipContent
                hideIndicator
                labelFormatter={(_, payload) => {
                  const p = payload[0]?.payload as Point | undefined;
                  return p ? `${p.label} · ${p.score}` : "";
                }}
                formatter={(v) => {
                  const t = Number(v);
                  return (
                    <span className={`font-semibold ${levelOf(t).text}`}>
                      Tension {t} · {levelOf(t).label}
                    </span>
                  );
                }}
              />
            }
          />
          <Area type="monotone" dataKey="t" stroke="url(#tension-stroke)" strokeWidth={2.5} fill="url(#tension-fill)" connectNulls={false} isAnimationActive={animMs > 0} animationDuration={animMs} animationEasing="ease-out" />
          {seen.map((a) => (
            <ReferenceDot key={a.id} x={a.index} y={tl.snapshots[a.index].tension} r={6} fill={a.level === "look" ? "var(--color-look)" : "var(--color-watch)"} stroke="var(--color-card)" strokeWidth={2.5} />
          ))}
        </AreaChart>
      </ChartContainer>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-dim">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-look" aria-hidden /> Peek pinged you (urgent)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-watch" aria-hidden /> Heads-up
        </span>
        <span className="ml-auto tabular">
          {seen.length} ping{seen.length === 1 ? "" : "s"} · {Math.max(cursor + 1, 0)} balls watched for you
        </span>
      </div>
    </Card>
  );
}

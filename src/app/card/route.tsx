/**
 * "Peek watched it for me" share card (1080x1350 PNG, sized for WhatsApp status / Instagram).
 * The client sends only ids and numbers; every word on the card comes from our own match data,
 * so the endpoint can't be used to render arbitrary text.
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import type { NextRequest } from "next/server";
import { buildTimeline, matchMinutes } from "@/lib/engine";
import { loadMatch } from "@/lib/library";
import { matchColors } from "@/lib/matches";
import { short } from "@/lib/rules";

const W = 1080;
const H = 1350;
const C = { bg: "#020617", card: "#0e1223", line: "#334155", fg: "#f8fafc", dim: "#94a3b8", accent: "#22c55e", watch: "#f59e0b", look: "#ef4444" };

const font = (f: string) => readFile(join(process.cwd(), "assets/fonts", f));
const fontsP = Promise.all([font("BarlowCondensed-Bold.ttf"), font("Barlow-Medium.ttf"), font("Barlow-Bold.ttf")]);

const int = (v: string | null, lo: number, hi: number) => {
  const n = Number(v);
  return Number.isInteger(n) && n >= lo && n <= hi ? n : null;
};

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  // library matches are static files on our own origin: fetch them like any visitor would
  const match = await loadMatch(q.get("m") ?? "", req.nextUrl.origin).catch(() => null);
  if (!match) return new Response("Unknown match", { status: 404 });
  const tl = buildTimeline(match);
  const n = tl.snapshots.length;
  const watched = int(q.get("w"), 1, n) ?? n;
  const side = tl.teams[int(q.get("s"), 0, 1) ?? 1];
  const pings = (q.get("a") ?? "")
    .split(",")
    .map((x) => int(x, 0, watched - 1))
    .filter((x): x is number => x !== null)
    .slice(0, 30);

  const snaps = tl.snapshots.slice(0, watched);
  const last = snaps[snaps.length - 1];
  const peak = Math.max(...snaps.map((s) => s.tension));
  const minutes = matchMinutes(snaps[0], last);
  const saved = minutes >= 60 ? `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m` : `${minutes} min`;
  const won = last.matchOver ? tl.match.winner === side : null;
  const colors = matchColors(tl.teams[0], tl.teams[1], "dark");
  const sideColor = side === tl.teams[0] ? colors[0] : colors[1];
  // the ball that swung the match most while Peek was watching
  let moment = snaps[0];
  let swing = -1;
  snaps.forEach((s, i) => {
    const d = i ? Math.abs(s.pFirst - snaps[i - 1].pFirst) : 0;
    if (d > swing) [swing, moment] = [d, s];
  });

  // tension sparkline
  const cw = 840;
  const ch = 270;
  const x = (i: number) => (i / Math.max(1, n - 1)) * cw;
  const y = (t: number) => ch - (t / 100) * ch;
  const pts = snaps.map((s, i) => `${x(i).toFixed(1)},${y(s.tension).toFixed(1)}`);
  const line = `M${pts.join(" L")}`;
  const area = `${line} L${x(snaps.length - 1).toFixed(1)},${ch} L0,${ch} Z`;
  const breakAt = tl.snapshots.findIndex((s) => s.inn === 1);

  const [cond, med, bold] = await fontsP;
  const stat = (value: string, label: string, color: string = C.fg) => (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, background: C.card, borderRadius: 28, padding: "26px 28px", border: `2px solid ${C.line}55` }}>
      <div style={{ fontFamily: "Cond", fontSize: 64, color, lineHeight: 1 }}>{value}</div>
      <div style={{ fontSize: 26, color: C.dim, marginTop: 10 }}>{label}</div>
    </div>
  );

  return new ImageResponse(
    (
      <div style={{ width: W, height: H, display: "flex", flexDirection: "column", background: `radial-gradient(ellipse at 50% -10%, #14532d 0%, ${C.bg} 55%)`, color: C.fg, fontFamily: "Barlow", padding: "70px 80px" }}>
        {/* brand */}
        <div style={{ display: "flex", alignItems: "center", gap: 22, flexShrink: 0 }}>
          <div style={{ display: "flex", width: 84, height: 84, borderRadius: 24, background: C.accent, alignItems: "center", justifyContent: "center" }}>
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke={C.bg} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0" />
              <circle cx="12" cy="12" r="3" />
            </svg>
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontFamily: "Cond", fontSize: 54, lineHeight: 1 }}>Peek</div>
            <div style={{ fontSize: 26, color: C.dim }}>Know exactly when to look</div>
          </div>
          <div style={{ display: "flex", marginLeft: "auto", fontSize: 26, fontWeight: 700, color: sideColor, border: `2px solid ${sideColor}88`, borderRadius: 999, padding: "10px 24px" }}>
            {`Supporting ${short(side)}`}
          </div>
        </div>

        {/* headline */}
        <div style={{ display: "flex", flexDirection: "column", marginTop: 60, flexShrink: 0 }}>
          <div style={{ fontFamily: "Cond", fontSize: 92, lineHeight: 1, letterSpacing: -1 }}>{`I didn't watch ${watched} balls.`}</div>
          <div style={{ fontFamily: "Cond", fontSize: 92, lineHeight: 1, color: C.accent, marginTop: 6 }}>
            {pings.length ? `Peek pinged me ${pings.length} time${pings.length === 1 ? "" : "s"}.` : "Peek kept me posted."}
          </div>
        </div>
        <div style={{ display: "flex", fontSize: 32, color: C.dim, marginTop: 26, flexShrink: 0 }}>
          {`${tl.match.title} · ${short(tl.teams[0])} vs ${short(tl.teams[1])}`}
        </div>
        <div style={{ display: "flex", fontSize: 32, fontWeight: 700, marginTop: 6, flexShrink: 0, color: won === null ? C.fg : won ? C.accent : C.look }}>
          {last.matchOver ? tl.match.result : `${short(last.battingTeam)} ${last.score}/${last.wickets} and counting`}
        </div>

        {/* tension curve */}
        <div style={{ display: "flex", flexDirection: "column", marginTop: 40, flexShrink: 0, background: C.card, borderRadius: 32, padding: "28px 0", border: `2px solid ${C.line}55` }}>
          <div style={{ display: "flex", justifyContent: "space-between", padding: "0 40px", fontSize: 26, color: C.dim }}>
            <span style={{ fontWeight: 700, color: C.fg }}>Tension curve</span>
            <span>{`peak ${peak}`}</span>
          </div>
          <div style={{ display: "flex", padding: "20px 40px 0 40px" }}>
            <svg width={cw} height={ch} viewBox={`0 0 ${cw} ${ch}`}>
              <defs>
                <linearGradient id="f" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={C.look} stopOpacity="0.6" />
                  <stop offset="40%" stopColor={C.watch} stopOpacity="0.35" />
                  <stop offset="100%" stopColor={C.accent} stopOpacity="0.06" />
                </linearGradient>
                <linearGradient id="s" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={C.look} />
                  <stop offset="45%" stopColor={C.watch} />
                  <stop offset="100%" stopColor={C.accent} />
                </linearGradient>
              </defs>
              <line x1="0" y1={y(70)} x2={cw} y2={y(70)} stroke={C.look} strokeOpacity="0.6" strokeWidth="2" strokeDasharray="10 10" />
              {breakAt > 0 && <line x1={x(breakAt)} y1="0" x2={x(breakAt)} y2={ch} stroke={C.line} strokeWidth="2" />}
              <path d={area} fill="url(#f)" />
              <path d={line} fill="none" stroke="url(#s)" strokeWidth="5" strokeLinejoin="round" />
              {pings.map((i) => (
                <circle key={i} cx={x(i)} cy={y(snaps[i].tension)} r="13" fill={snaps[i].tension >= 70 ? C.look : C.watch} stroke={C.card} strokeWidth="5" />
              ))}
            </svg>
          </div>
        </div>

        {/* stats */}
        <div style={{ display: "flex", gap: 22, marginTop: 28, flexShrink: 0 }}>
          {stat(saved, "of match I got back")}
          {stat(String(pings.length), pings.length === 1 ? "ping, right on time" : "pings, right on time", C.accent)}
          {stat(String(peak), "peak tension", peak >= 70 ? C.look : C.watch)}
        </div>

        <div style={{ display: "flex", flexDirection: "column", marginTop: 34, flexShrink: 0, borderLeft: `6px solid ${C.accent}`, paddingLeft: 24 }}>
          <div style={{ fontSize: 24, color: C.dim, textTransform: "uppercase", letterSpacing: 3 }}>The ball I looked up for</div>
          <div style={{ fontSize: 34, fontWeight: 700, marginTop: 6 }}>{`${short(moment.battingTeam)} ${moment.label}: ${moment.event.text}`}</div>
        </div>

        <div style={{ display: "flex", marginTop: "auto", fontSize: 24, color: C.dim, justifyContent: "space-between" }}>
          <span>Win model trained on 2,190 real T20 matches</span>
          <span>Data: Cricsheet</span>
        </div>
      </div>
    ),
    {
      width: W,
      height: H,
      fonts: [
        { name: "Cond", data: cond, weight: 700, style: "normal" },
        { name: "Barlow", data: med, weight: 500, style: "normal" },
        { name: "Barlow", data: bold, weight: 700, style: "normal" },
      ],
      headers: { "Cache-Control": "public, max-age=86400, immutable" },
    },
  );
}

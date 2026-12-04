import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { buildTimeline } from "@/lib/engine";
import { FEATURED } from "@/lib/matches";

export const alt = "Peek: know exactly when to look at the match";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image() {
  const [cond, med] = await Promise.all(["BarlowCondensed-Bold.ttf", "Barlow-Medium.ttf"].map((f) => readFile(join(process.cwd(), "assets/fonts", f))));
  const snaps = buildTimeline(FEATURED[0]).snapshots;
  const cw = 1040;
  const ch = 170;
  const pts = snaps.map((s, i) => `${((i / (snaps.length - 1)) * cw).toFixed(1)},${(ch - (s.tension / 100) * ch).toFixed(1)}`);
  const line = `M${pts.join(" L")}`;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "radial-gradient(ellipse at 20% -20%, #14532d 0%, #020617 60%)", color: "#f8fafc", fontFamily: "Barlow", padding: "56px 80px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <div style={{ display: "flex", width: 72, height: 72, borderRadius: 20, background: "#22c55e", alignItems: "center", justifyContent: "center" }}>
            <svg width="42" height="42" viewBox="0 0 24 24" fill="none" stroke="#020617" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0" />
              <circle cx="12" cy="12" r="3" />
            </svg>
          </div>
          <div style={{ fontFamily: "Cond", fontSize: 56 }}>Peek</div>
        </div>
        <div style={{ display: "flex", fontFamily: "Cond", fontSize: 92, lineHeight: 1, marginTop: 34 }}>Know exactly when to look.</div>
        <div style={{ display: "flex", fontSize: 32, color: "#94a3b8", marginTop: 18, maxWidth: 980 }}>
          Tell it in plain words when to ping you. It watches the cricket so you don&apos;t have to.
        </div>
        <div style={{ display: "flex", marginTop: "auto" }}>
          <svg width={cw} height={ch} viewBox={`0 0 ${cw} ${ch}`}>
            <defs>
              <linearGradient id="s" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#ef4444" />
                <stop offset="45%" stopColor="#f59e0b" />
                <stop offset="100%" stopColor="#22c55e" />
              </linearGradient>
            </defs>
            <line x1="0" y1={ch * 0.3} x2={cw} y2={ch * 0.3} stroke="#ef4444" strokeOpacity="0.5" strokeWidth="2" strokeDasharray="10 10" />
            <path d={line} fill="none" stroke="url(#s)" strokeWidth="5" strokeLinejoin="round" />
          </svg>
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Cond", data: cond, weight: 700, style: "normal" },
        { name: "Barlow", data: med, weight: 500, style: "normal" },
      ],
    },
  );
}

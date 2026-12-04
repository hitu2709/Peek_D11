// Dev only: decode every library match and run the full engine on it; report failures and odd stats.
import fs from "node:fs";
import { buildTimeline } from "@/lib/engine";
import { decode } from "@/lib/library";
const dir = "public/library/m";
const files = fs.readdirSync(dir);
let bad = 0;
let maxT = 0;
const t0 = performance.now();
for (const f of files) {
  try {
    const m = decode(JSON.parse(fs.readFileSync(`${dir}/${f}`, "utf8")));
    const tl = buildTimeline(m);
    const last = tl.snapshots[tl.snapshots.length - 1];
    if (!last.matchOver || tl.snapshots.some((s) => !Number.isFinite(s.pFirst) || !Number.isFinite(s.tension) || s.ballsLeft < 0)) {
      bad++;
      if (bad < 6) console.log("odd", f, last.label, last.ballsLeft, tl.snapshots.find((s) => !Number.isFinite(s.pFirst) || !Number.isFinite(s.tension) || s.ballsLeft < 0)?.label, m.innings);
    }
    maxT = Math.max(maxT, ...tl.snapshots.map((s) => s.tension));
  } catch (e) {
    bad++;
    if (bad < 6) console.log("fail", f, (e as Error).message);
  }
}
console.log(`${files.length} matches, ${bad} problems, max tension ${maxT}, ${((performance.now() - t0) / files.length).toFixed(1)} ms/match`);

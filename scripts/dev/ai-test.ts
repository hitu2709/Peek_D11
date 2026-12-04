// Dev only: exercises the 4 AI routes against a running dev server with real match facts.
import { buildTimeline } from "@/lib/engine";
import fs from "node:fs";
import { catchupDigest, factsFor, recentBalls, toneLine } from "@/lib/story";

const BASE = "http://localhost:3000";
async function post(path: string, body: unknown) {
  const t = Date.now();
  const r = await fetch(BASE + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => null);
  console.log(`\n## ${path} ${r.status} ${Date.now() - t}ms`);
  console.log(JSON.stringify(j, null, 1));
}

const m = JSON.parse(fs.readFileSync("src/data/matches/ipl-2023-final.json", "utf8"));
const tl = buildTimeline(m);
const side = tl.teams.includes("Chennai Super Kings") ? "Chennai Super Kings" : tl.teams[0];
const squads = m.squads;
const style = toneLine("hype", "hinglish");
const idx = tl.snapshots.findIndex((s) => s.inn === 1 && s.tension >= 70);

(async () => {
  if (process.argv[2] !== "catchup") {
  for (const text of ["Dhoni aaye toh batana", "ping me if we need less than 20 off the last 2 overs", "jab match close ho tab bulana", "every Gujarat wicket"])
    await post("/api/parse-rule", { text, teams: tl.teams, side, squads });
  await post("/api/alert", { facts: factsFor(tl.snapshots[idx], tl, side), recent: recentBalls(tl, idx), reasons: ["Tension hit " + tl.snapshots[idx].tension], level: "look", style });
  await post("/api/explain", { facts: factsFor(tl.snapshots[idx], tl, side), recent: recentBalls(tl, idx), style: toneLine("calm", "english") });
  }
  const i2 = tl.snapshots.findIndex((s) => s.inn === 1);
  await post("/api/catchup", { digest: catchupDigest(tl, 60, i2 + 40, side), fanSupports: side, style: toneLine("calm", "english") });
  const from = tl.snapshots.findIndex((s) => s.inn === 1) + 5;
  await post("/api/catchup", { digest: catchupDigest(tl, from, tl.snapshots.length - 1, side), fanSupports: side, style });
})();

import { buildTimeline } from "../../src/lib/engine";
import fs from "node:fs";
for (const id of ["ipl-2023-final", "ind-pak-2022", "kkr-gt-2023"]) {
  const m = JSON.parse(fs.readFileSync(`src/data/matches/${id}.json`, "utf8"));
  const t0 = performance.now();
  const tl = buildTimeline(m);
  const ms = (performance.now() - t0).toFixed(0);
  const s = tl.snapshots;
  const ends = s.filter((x) => x.label.endsWith(".6") || x.event.inningsEnd || x.event.kind === "wicket");
  console.log(`\n== ${id} (${ms} ms) teams=${tl.teams}`);
  console.log(ends.map((x) => `${x.inn}:${x.label} ${x.score}/${x.wickets} p1=${x.pFirst.toFixed(2)} T=${x.tension}${x.event.kind === "wicket" ? " W" : ""}`).join(" | "));
  const top = [...s].sort((a, b) => b.tension - a.tension).slice(0, 5).map((x) => `${x.inn}:${x.label} T=${x.tension} lev=${x.leverage.toFixed(3)}`);
  console.log("top:", top.join(", "));
}

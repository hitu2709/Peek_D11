// Dev only: hit /api/parse-rule repeatedly with one phrase to check consistency.
import fs from "node:fs";
const m = JSON.parse(fs.readFileSync(`src/data/matches/${process.argv[2]}.json`, "utf8"));
const teams = [m.innings[0].team, m.innings[1].team];
(async () => {
  for (let i = 0; i < 4; i++) {
    const r = await fetch("http://localhost:3000/api/parse-rule", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: process.argv[3], teams, side: teams[1], squads: m.squads }) });
    console.log(r.status, JSON.stringify(await r.json()));
  }
})();

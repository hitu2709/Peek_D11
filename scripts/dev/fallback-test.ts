// Dev only: offline parser sanity check (no AI).
import fs from "node:fs";
import { buildTimeline } from "@/lib/engine";
import { fallbackParse } from "@/lib/rules";
for (const [id, side, text] of [
  ["kkr-gt-2023", "Kolkata Knight Riders", "Batana jab Rinku aaye"],
  ["ipl-2023-final", "Chennai Super Kings", "thala aaye toh batana"],
  ["ipl-2023-final", "Chennai Super Kings", "tell me when Rashid comes on to bowl"],
  ["ind-pak-2022", "India", "wake me if Kohli gets to 50"],
]) {
  const tl = buildTimeline(JSON.parse(fs.readFileSync(`src/data/matches/${id}.json`, "utf8")));
  console.log(text, "->", JSON.stringify(fallbackParse(text, tl, side)?.trigger));
}

import iplFinal from "@/data/matches/ipl-2023-final.json";
import indPak from "@/data/matches/ind-pak-2022.json";
import kkrGt from "@/data/matches/kkr-gt-2023.json";
import type { RawMatch } from "./types";

/** Hand-annotated drama picks that ship with the app bundle (the rest of the library loads on demand). */
export const FEATURED = [iplFinal, indPak, kkrGt] as unknown as RawMatch[];

/** Default "fan side": the chasing side, so the drama is ours. */
export const defaultSide = (m: RawMatch) => m.innings[1].team;

type Mode = "light" | "dark";

/** [light UI, dark share card]. Light values are mid-tones that hold up as bars and lines on a pale surface. */
const KNOWN_COLOR: Record<string, [string, string]> = {
  "Chennai Super Kings": ["#d4a106", "#facc15"],
  "Gujarat Titans": ["#1e3a8a", "#60a5fa"],
  "Kolkata Knight Riders": ["#6d28d9", "#c4b5fd"],
  "Mumbai Indians": ["#2563eb", "#3b82f6"],
  "Royal Challengers Bangalore": ["#dc2626", "#f87171"],
  "Royal Challengers Bengaluru": ["#dc2626", "#f87171"],
  "Sunrisers Hyderabad": ["#ea580c", "#fb923c"],
  "Delhi Capitals": ["#1d4ed8", "#93c5fd"],
  "Delhi Daredevils": ["#1d4ed8", "#93c5fd"],
  "Rajasthan Royals": ["#db2777", "#f472b6"],
  "Punjab Kings": ["#b91c1c", "#fca5a5"],
  "Kings XI Punjab": ["#b91c1c", "#fca5a5"],
  "Lucknow Super Giants": ["#0891b2", "#67e8f9"],
  "Deccan Chargers": ["#475569", "#cbd5e1"],
  India: ["#0284c7", "#38bdf8"],
  Pakistan: ["#15803d", "#4ade80"],
  Australia: ["#ca8a04", "#fde047"],
  England: ["#1e40af", "#93c5fd"],
  "New Zealand": ["#334155", "#e2e8f0"],
  "South Africa": ["#047857", "#34d399"],
  "West Indies": ["#9f1239", "#f9a8d4"],
  "Sri Lanka": ["#3730a3", "#818cf8"],
  Bangladesh: ["#16a34a", "#86efac"],
  Afghanistan: ["#0369a1", "#7dd3fc"],
};
const PALETTE: Record<Mode, string[]> = {
  light: ["#2563eb", "#d97706", "#db2777", "#059669", "#7c3aed", "#ea580c", "#0891b2", "#dc2626"],
  dark: ["#38bdf8", "#facc15", "#f472b6", "#4ade80", "#c4b5fd", "#fb923c", "#67e8f9", "#fca5a5"],
};

function hash(s: string) {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
}

export const teamColor = (team: string, mode: Mode = "light") => KNOWN_COLOR[team]?.[mode === "light" ? 0 : 1] ?? PALETTE[mode][hash(team) % PALETTE[mode].length];

/** Colours for both sides of one match, never the same for both. */
export function matchColors(a: string, b: string, mode: Mode = "light"): [string, string] {
  const ca = teamColor(a, mode);
  let cb = teamColor(b, mode);
  if (cb === ca) cb = PALETTE[mode].find((c) => c !== ca)!;
  return [ca, cb];
}

/** Example rules shown as rotating placeholders. */
const HAND_PICKED: Record<string, string[]> = {
  "ipl-2023-final": ["Dhoni aaye toh batana", "Ping me if we need under 20 off 2 overs", "Tell me if Rashid comes on to bowl"],
  "ind-pak-2022": ["Wake me if Kohli gets to 50", "Ping me if it gets close", "Tell me every Indian wicket"],
  "kkr-gt-2023": ["Only ping me for a last-over thriller", "Batana jab Rinku aaye", "Tell me if we need 30 off the last over"],
};

export function examplesFor(m: RawMatch): string[] {
  if (HAND_PICKED[m.id]) return HAND_PICKED[m.id];
  const chase = m.squads[m.innings[1].team] ?? [];
  const bowl = m.squads[m.innings[0].team] ?? [];
  const batter = chase[4] ?? chase[3];
  const bowler = bowl[bowl.length - 3];
  return [
    ...(batter ? [`Tell me when ${batter} walks in`] : []),
    "Ping me if we need under 20 off 2 overs",
    "Only ping me if it gets close",
    ...(bowler ? [`Batana jab ${bowler} bowling aaye`] : []),
  ];
}

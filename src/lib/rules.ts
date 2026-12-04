import { z } from "zod";
import { playerHints } from "./players";
import type { Condition, EventType, MatchTimeline, Metric, Rule, Settings, Side, Snapshot, Trigger } from "./types";

// ---------------------------------------------------------------- schema (validates AI output)

const metric = z.enum([
  "runs_needed",
  "balls_left",
  "wickets_lost",
  "wickets_in_hand",
  "required_rate",
  "current_rate",
  "score",
  "over",
  "my_win_prob",
  "tension",
]);
const op = z.enum(["<=", ">=", "<", ">", "=="]);
const condition = z.object({ metric, op, value: z.number().finite() });
const eventType = z.enum(["wicket", "four", "six", "boundary", "fifty", "hundred", "batter_in", "bowler_on", "innings_break", "match_end"]);

export const triggerSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("situation"),
    conditions: z.array(condition).min(1).max(4),
    innings: z.union([z.literal(1), z.literal(2)]).optional().nullable(),
  }),
  z.object({
    type: z.literal("event"),
    event: eventType,
    side: z.enum(["mine", "opponent", "any"]).default("any"),
    player: z.string().max(60).optional().nullable(),
  }),
  z.object({ type: z.literal("tension"), min: z.number().min(1).max(100) }),
]);

export const parsedRuleSchema = z.object({
  ok: z.boolean(),
  summary: z.string().max(140).optional(),
  trigger: triggerSchema.optional(),
  once: z.boolean().optional(),
  reason: z.string().max(200).optional(),
});

export function cleanTrigger(t: z.infer<typeof triggerSchema>): Trigger {
  if (t.type === "situation") return { type: "situation", conditions: t.conditions, ...(t.innings ? { innings: t.innings } : {}) };
  if (t.type === "event") return { type: "event", event: t.event, side: t.side, ...(t.player ? { player: t.player } : {}) };
  return t;
}

// ---------------------------------------------------------------- human-readable summaries

const METRIC_LABEL: Record<Metric, string> = {
  runs_needed: "Runs needed",
  balls_left: "Balls left",
  wickets_lost: "Wickets down",
  wickets_in_hand: "Wickets in hand",
  required_rate: "Required rate",
  current_rate: "Run rate",
  score: "Score",
  over: "Over",
  my_win_prob: "Our win chance %",
  tension: "Tension",
};
const OP_LABEL: Record<string, string> = { "<=": "≤", ">=": "≥", "<": "<", ">": ">", "==": "=" };
const EVENT_LABEL: Record<EventType, string> = {
  wicket: "Wicket",
  four: "Four",
  six: "Six",
  boundary: "Boundary",
  fifty: "Fifty",
  hundred: "Hundred",
  batter_in: "Walks in to bat",
  bowler_on: "Comes on to bowl",
  innings_break: "Innings break",
  match_end: "Result",
};

export function describeTrigger(t: Trigger, teams: [string, string], side: string): string[] {
  const other = teams[0] === side ? teams[1] : teams[0];
  if (t.type === "tension") return [`Tension ≥ ${t.min}`];
  if (t.type === "situation") {
    const parts = t.conditions.map((c) => `${METRIC_LABEL[c.metric]} ${OP_LABEL[c.op]} ${c.value}`);
    if (t.innings) parts.unshift(t.innings === 2 ? "In the chase" : "1st innings");
    return parts;
  }
  const who = t.player ? t.player : t.side === "mine" ? short(side) : t.side === "opponent" ? short(other) : "Any team";
  const parts = [EVENT_LABEL[t.event]];
  if (!["innings_break", "match_end"].includes(t.event)) parts.unshift(who);
  return parts;
}

// Keep in sync with SHORT / short() in scripts/build_library.py
export const TEAM_SHORT: Record<string, string> = {
  "Chennai Super Kings": "CSK",
  "Gujarat Titans": "GT",
  "Kolkata Knight Riders": "KKR",
  "Mumbai Indians": "MI",
  "Royal Challengers Bangalore": "RCB",
  "Royal Challengers Bengaluru": "RCB",
  "Sunrisers Hyderabad": "SRH",
  "Delhi Capitals": "DC",
  "Delhi Daredevils": "DD",
  "Rajasthan Royals": "RR",
  "Punjab Kings": "PBKS",
  "Kings XI Punjab": "KXIP",
  "Lucknow Super Giants": "LSG",
  "Deccan Chargers": "DCH",
  "Gujarat Lions": "GL",
  "Rising Pune Supergiant": "RPS",
  "Rising Pune Supergiants": "RPS",
  "Pune Warriors": "PWI",
  "Kochi Tuskers Kerala": "KTK",
  India: "IND",
  Pakistan: "PAK",
  Netherlands: "NED",
  Bangladesh: "BAN",
  "United Arab Emirates": "UAE",
  "United States of America": "USA",
  "Papua New Guinea": "PNG",
  "Hong Kong": "HK",
};

export function short(team: string) {
  if (TEAM_SHORT[team]) return TEAM_SHORT[team];
  const words = team.split(/\s+/);
  return words.length > 1 ? words.map((w) => w[0]).join("").toUpperCase() : team.slice(0, 3).toUpperCase();
}

// ---------------------------------------------------------------- evaluation

export function metricValue(m: Metric, s: Snapshot, myTeamBatsFirst: boolean): number | null {
  switch (m) {
    case "runs_needed":
      return s.runsNeeded;
    case "balls_left":
      return s.ballsLeft;
    case "wickets_lost":
      return s.wickets;
    case "wickets_in_hand":
      return 10 - s.wickets;
    case "required_rate":
      return s.rrr;
    case "current_rate":
      return s.crr;
    case "score":
      return s.score;
    case "over":
      return s.legalBalls / 6;
    case "my_win_prob":
      return Math.round(100 * (myTeamBatsFirst ? s.pFirst : 1 - s.pFirst));
    case "tension":
      return s.tension;
  }
}

function test(c: Condition, s: Snapshot, mine: boolean) {
  const v = metricValue(c.metric, s, mine);
  if (v == null || s.matchOver) return false;
  switch (c.op) {
    case "<=":
      return v <= c.value;
    case ">=":
      return v >= c.value;
    case "<":
      return v < c.value;
    case ">":
      return v > c.value;
    case "==":
      return v === c.value;
  }
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z ]/g, "").trim();
export function samePlayer(a: string, b: string) {
  const x = norm(a);
  const y = norm(b);
  if (!x || !y) return false;
  if (x === y) return true;
  const lx = x.split(" ").pop()!;
  const ly = y.split(" ").pop()!;
  return lx === ly && lx.length > 2;
}

/** Does this rule fire on the transition prev -> cur? Edge-triggered so it doesn't repeat every ball. */
export function fires(rule: Rule, prev: Snapshot | null, cur: Snapshot, tl: MatchTimeline, settings: Settings): boolean {
  const t = rule.trigger;
  const mineFirst = tl.teams[0] === settings.side;
  if (t.type === "tension") return cur.tension >= t.min && (prev?.tension ?? 0) < t.min;
  if (t.type === "situation") {
    if (t.innings && cur.inn !== t.innings - 1) return false;
    const now = t.conditions.every((c) => test(c, cur, mineFirst));
    const before = prev && prev.inn === cur.inn ? t.conditions.every((c) => test(c, prev, mineFirst)) : false;
    return now && !before;
  }
  // event triggers
  const ev = cur.event;
  const battingIsMine = cur.battingTeam === settings.side;
  const sideOk = (s: Side) => s === "any" || (s === "mine" ? battingIsMine : !battingIsMine);
  const bowlingSideOk = (s: Side) => s === "any" || (s === "mine" ? !battingIsMine : battingIsMine);
  const ball = tl.match.balls[cur.index];
  switch (t.event) {
    case "wicket":
      return ev.kind === "wicket" && sideOk(t.side) && (!t.player || samePlayer(t.player, ball.w?.out ?? ""));
    case "four":
    case "six":
    case "boundary": {
      const hit = t.event === "boundary" ? ev.kind === "four" || ev.kind === "six" : ev.kind === t.event;
      return hit && sideOk(t.side) && (!t.player || samePlayer(t.player, ball.bat));
    }
    case "fifty":
    case "hundred": {
      const m = t.event === "fifty" ? "reaches 50" : "reaches 100";
      return !!ev.milestone?.endsWith(m) && sideOk(t.side) && (!t.player || samePlayer(t.player, ball.bat));
    }
    case "batter_in":
      return !!ev.newBatters?.some((n) => (!t.player || samePlayer(t.player, n)) && sideOk(t.side)) && (prev !== null || !!t.player);
    case "bowler_on":
      return !!ev.newBowler && bowlingSideOk(t.side) && (!t.player || samePlayer(t.player, ev.newBowler));
    case "innings_break":
      return !!ev.inningsEnd && cur.inn === 0;
    case "match_end":
      return cur.matchOver;
  }
}

// ---------------------------------------------------------------- offline fallback parser (used when the AI is unavailable)

const MINE = /\b(our|we|us|my|mine|hamar[ae]?|apn[ae]|apni)\b/i;
const THEIRS = /\b(their|them|opponent|opposition|unk[ae]|unki|they)\b/i;

export function fallbackParse(text: string, tl: MatchTimeline, side: string): Omit<Rule, "id"> | null {
  const t = text.toLowerCase();
  const sideOf = (): Side => (MINE.test(t) ? "mine" : THEIRS.test(t) ? "opponent" : "any");
  const done = (trigger: Trigger, once = true): Omit<Rule, "id"> => ({
    text,
    trigger,
    once,
    summary: describeTrigger(trigger, tl.teams, side).join(" · "),
    source: "fallback",
  });

  // "need under 30 off 18", "30 off 3 overs", "less than 20 in 2 overs"
  const m = t.match(/(?:under|less than|below|<|within)?\s*(\d{1,3})\s*(?:runs?\s*)?(?:off|in|from)\s*(?:the\s*)?(?:last\s*)?(\d{1,3})\s*(balls?|overs?|ov)/);
  if (m) {
    const runs = +m[1];
    const balls = /ov/.test(m[3]) ? +m[2] * 6 : +m[2];
    return done({ type: "situation", innings: 2, conditions: [{ metric: "runs_needed", op: "<=", value: runs }, { metric: "balls_left", op: "<=", value: balls }] });
  }
  const last = t.match(/last\s*(\d{1,2})\s*overs?/);
  if (last) return done({ type: "situation", innings: 2, conditions: [{ metric: "balls_left", op: "<=", value: +last[1] * 6 }] });

  // player-based rules
  const player = Object.values(playerHints(t, tl.match.squads))[0];
  if (player) {
    if (/bowl|over|attack|spell|daal/.test(t)) return done({ type: "event", event: "bowler_on", side: "any", player });
    if (/out|wicket|gone|dismiss|gaya|gira/.test(t)) return done({ type: "event", event: "wicket", side: "any", player });
    if (/fifty|50|half/.test(t)) return done({ type: "event", event: "fifty", side: "any", player });
    if (/hundred|century|100|ton/.test(t)) return done({ type: "event", event: "hundred", side: "any", player });
    if (/six|chakk/.test(t)) return done({ type: "event", event: "six", side: "any", player }, false);
    return done({ type: "event", event: "batter_in", side: "any", player });
  }

  if (/close|tight|thrill|nail|exciting|interesting|tense|kaant|drama|worth watching|mazaa/.test(t)) return done({ type: "tension", min: 65 });
  if (/wicket|\bout\b|gira|collapse/.test(t)) return done({ type: "event", event: "wicket", side: sideOf() }, false);
  if (/\bsix|chakk/.test(t)) return done({ type: "event", event: "six", side: sideOf() }, false);
  if (/\bfour|chauk/.test(t)) return done({ type: "event", event: "four", side: sideOf() }, false);
  if (/boundar/.test(t)) return done({ type: "event", event: "boundary", side: sideOf() }, false);
  if (/fifty|half.?century/.test(t)) return done({ type: "event", event: "fifty", side: sideOf() }, false);
  if (/century|hundred|\bton\b/.test(t)) return done({ type: "event", event: "hundred", side: sideOf() }, false);
  if (/innings break|first innings|chase start/.test(t)) return done({ type: "event", event: "innings_break", side: "any" });
  if (/result|finish|end|won|win|khatam|jeet/.test(t)) return done({ type: "event", event: "match_end", side: "any" });
  return null;
}

// ---------------------------------------------------------------- presets

export function presets(tl: MatchTimeline, side: string): { label: string; rule: Omit<Rule, "id"> }[] {
  const make = (label: string, text: string, trigger: Trigger, once = true) => ({
    label,
    rule: { text, trigger, once, summary: describeTrigger(trigger, tl.teams, side).join(" · "), source: "preset" as const },
  });
  return [
    make("Only the finish", "Only ping me for a close finish", { type: "tension", min: 70 }),
    make("Our wickets", "Tell me when we lose a wicket", { type: "event", event: "wicket", side: "mine" }, false),
    make("Final 3 overs", "Ping me when the chase hits the last 3 overs", { type: "situation", innings: 2, conditions: [{ metric: "balls_left", op: "<=", value: 18 }] }),
    make("Result", "Tell me the result", { type: "event", event: "match_end", side: "any" }),
  ];
}

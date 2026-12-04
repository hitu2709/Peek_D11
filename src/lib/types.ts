// ---------------------------------------------------------------- raw match data (src/data/matches/*.json)

export interface RawBall {
  inn: 0 | 1;
  ov: number; // 0-based over number
  bn: number; // legal balls bowled in this over so far (after this delivery)
  bat: string;
  non: string;
  bowl: string;
  r: number; // runs off the bat
  t: number; // total runs from this delivery
  s: number; // innings score after this delivery
  k: number; // innings wickets after this delivery
  lb: number; // legal balls bowled in the innings after this delivery
  il?: 1; // illegal delivery (wide / no-ball)
  x?: Record<string, number>;
  w?: { out: string; kind: string };
  note?: string;
}

export interface RawInnings {
  team: string;
  maxBalls: number;
  target: number | null;
  original?: { target: number; maxBalls: number; untilDelivery: number };
}

export interface RawMatch {
  id: string;
  title: string;
  subtitle: string;
  hook: string;
  event: string;
  date: string;
  venue: string;
  result: string;
  winner: string;
  innings: RawInnings[];
  squads: Record<string, string[]>;
  balls: RawBall[];
}

// ---------------------------------------------------------------- derived per-delivery snapshot

export interface BatterLine {
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  out: boolean;
}

export interface BowlerLine {
  name: string;
  balls: number;
  runs: number;
  wickets: number;
}

export interface Snapshot {
  index: number; // index into match.balls
  inn: 0 | 1;
  label: string; // "17.3"
  battingTeam: string;
  bowlingTeam: string;
  score: number;
  wickets: number;
  legalBalls: number;
  maxBalls: number;
  ballsLeft: number;
  target: number | null;
  runsNeeded: number | null;
  crr: number; // current run rate (per over)
  rrr: number | null; // required run rate (per over)
  /** probability that innings[0].team (the side batting first) wins */
  pFirst: number;
  /** 0-100: how much the next ball can swing the result */
  tension: number;
  /** raw leverage: expected absolute change in win probability from the next ball */
  leverage: number;
  striker: BatterLine | null;
  nonStriker: BatterLine | null;
  bowler: BowlerLine | null;
  thisOver: string[]; // ball glyphs of the current over: "0","1","4","6","W","wd"...
  event: BallEvent;
  matchOver: boolean;
}

export type BallEventKind = "dot" | "runs" | "four" | "six" | "wicket" | "extra";

export interface BallEvent {
  kind: BallEventKind;
  text: string; // short human text, e.g. "Rashid Khan to MS Dhoni, SIX"
  glyph: string;
  milestone?: string; // "V Kohli reaches 50"
  newBatters?: string[]; // batters appearing at the crease for the first time on this delivery
  newBowler?: string; // set on the first delivery of each over
  inningsEnd?: boolean;
  note?: string;
}

export interface MatchTimeline {
  match: RawMatch;
  teams: [string, string]; // [batting first, batting second]
  snapshots: Snapshot[];
}

// ---------------------------------------------------------------- rules

export type Metric =
  | "runs_needed"
  | "balls_left"
  | "wickets_lost"
  | "wickets_in_hand"
  | "required_rate"
  | "current_rate"
  | "score"
  | "over"
  | "my_win_prob"
  | "tension";

export type Op = "<=" | ">=" | "<" | ">" | "==";

export interface Condition {
  metric: Metric;
  op: Op;
  value: number;
}

export type EventType =
  | "wicket"
  | "four"
  | "six"
  | "boundary"
  | "fifty"
  | "hundred"
  | "batter_in"
  | "bowler_on"
  | "innings_break"
  | "match_end";

export type Side = "mine" | "opponent" | "any";

export type Trigger =
  | { type: "situation"; conditions: Condition[]; innings?: 1 | 2 }
  | { type: "event"; event: EventType; side: Side; player?: string }
  | { type: "tension"; min: number };

export interface Rule {
  id: string;
  text: string; // what the fan typed
  summary: string; // plain-English reading of the parsed rule, shown on the chip
  trigger: Trigger;
  once: boolean;
  source: "ai" | "fallback" | "preset" | "shared";
}

// ---------------------------------------------------------------- alerts & settings

export type Tone = "hype" | "calm";
export type Lang = "english" | "hinglish";

export interface Settings {
  side: string; // team the fan supports
  tone: Tone;
  lang: Lang;
  meetingMode: boolean;
}

export interface Alert {
  id: string;
  index: number; // snapshot index it fired on
  ruleId: string | null; // null = tension spike
  reason: string; // which rule fired, human readable
  title: string;
  body: string;
  level: "watch" | "look";
  ai: boolean;
}

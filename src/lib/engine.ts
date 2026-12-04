import { leverage, pFirstWins, tensionFromLeverage, type ModelState } from "./model";
import type { BallEvent, BatterLine, BowlerLine, MatchTimeline, RawBall, RawMatch, Snapshot } from "./types";

const BOWLER_WICKETS = new Set(["bowled", "caught", "lbw", "stumped", "caught and bowled", "hit wicket"]);

function glyphOf(b: RawBall): string {
  if (b.w) return "W";
  if (b.x?.wd) return b.t > 1 ? `${b.t}wd` : "wd";
  if (b.x?.nb) return b.r ? `nb+${b.r}` : "nb";
  if (b.x?.lb || b.x?.b) return `${b.t}${b.x.lb ? "lb" : "b"}`;
  return String(b.r);
}

function eventOf(b: RawBall): Pick<BallEvent, "kind" | "text" | "glyph"> {
  const glyph = glyphOf(b);
  // worded so nobody (human or model) can mistake who did what: "Jadeja hit a SIX off Mohit Sharma"
  if (b.w) {
    const how = b.w.kind === "caught and bowled" ? "caught & bowled" : b.w.kind;
    return { kind: "wicket", glyph, text: `OUT! ${b.w.out} ${how}${BOWLER_WICKETS.has(b.w.kind) ? `, bowler ${b.bowl}` : ""}` };
  }
  if (b.il) return { kind: "extra", glyph, text: `${b.bowl} bowled a ${b.x?.wd ? "wide" : "no-ball"}${b.r ? `, ${b.bat} scored ${b.r} off it` : ""}` };
  if (b.r === 6) return { kind: "six", glyph, text: `${b.bat} hit a SIX off ${b.bowl}` };
  if (b.r === 4) return { kind: "four", glyph, text: `${b.bat} hit a FOUR off ${b.bowl}` };
  if (b.t === 0) return { kind: "dot", glyph, text: `${b.bowl} to ${b.bat}, dot ball` };
  return { kind: "runs", glyph, text: `${b.bat} took ${b.t} run${b.t > 1 ? "s" : ""}${b.t !== b.r ? " (extras)" : ""} off ${b.bowl}` };
}

export function buildTimeline(match: RawMatch): MatchTimeline {
  const teams: [string, string] = [match.innings[0].team, match.innings[1].team];
  const snaps: Snapshot[] = [];
  let batters = new Map<string, BatterLine>();
  let bowlers = new Map<string, BowlerLine>();
  let thisOver: string[] = [];
  let lastOver = -1;
  let curInn = -1;
  let nInInnings = 0;
  let prevTension = 0;
  let announced = new Set<string>();

  const bat = (name: string) => {
    let l = batters.get(name);
    if (!l) {
      l = { name, runs: 0, balls: 0, fours: 0, sixes: 0, out: false };
      batters.set(name, l);
    }
    return l;
  };

  match.balls.forEach((b, i) => {
    if (b.inn !== curInn) {
      curInn = b.inn;
      batters = new Map();
      bowlers = new Map();
      thisOver = [];
      lastOver = -1;
      nInInnings = 0;
      announced = new Set();
    }
    nInInnings++;
    const innMeta = match.innings[b.inn];
    const useOriginal = innMeta.original && nInInnings < innMeta.original.untilDelivery;
    const maxBalls = useOriginal ? innMeta.original!.maxBalls : innMeta.maxBalls;
    const target = useOriginal ? innMeta.original!.target : innMeta.target;

    const ev: BallEvent = { ...eventOf(b) };
    if (b.note) ev.note = b.note;

    // new batters: openers on the first ball; after a wicket, the incoming batter is announced
    // on the wicket ball itself (a live feed shows who walks in before the next delivery)
    const fresh = [b.bat, b.non].filter((n) => !batters.has(n) && !announced.has(n));
    const nextBall = match.balls[i + 1];
    if (b.w && nextBall && nextBall.inn === b.inn) {
      for (const n of [nextBall.bat, nextBall.non]) if (!batters.has(n) && n !== b.bat && n !== b.non && !announced.has(n)) fresh.push(n);
    }
    fresh.forEach((n) => announced.add(n));
    if (fresh.length) ev.newBatters = fresh;
    if (b.ov !== lastOver) {
      thisOver = [];
      lastOver = b.ov;
      ev.newBowler = b.bowl;
    }

    // batter
    const s = bat(b.bat);
    bat(b.non);
    const before = s.runs;
    s.runs += b.r;
    if (!b.x?.wd) s.balls += 1;
    if (b.r === 4) s.fours++;
    if (b.r === 6) s.sixes++;
    for (const m of [50, 100]) if (before < m && s.runs >= m) ev.milestone = `${s.name} reaches ${m}`;
    if (b.w) bat(b.w.out).out = true;

    // bowler
    let bw = bowlers.get(b.bowl);
    if (!bw) {
      bw = { name: b.bowl, balls: 0, runs: 0, wickets: 0 };
      bowlers.set(b.bowl, bw);
    }
    if (!b.il) bw.balls++;
    bw.runs += b.r + (b.x?.wd ?? 0) + (b.x?.nb ?? 0);
    if (b.w && BOWLER_WICKETS.has(b.w.kind)) bw.wickets++;

    thisOver = [...thisOver, ev.glyph];

    const next = match.balls[i + 1];
    const matchOver = !next;
    ev.inningsEnd = matchOver || next.inn !== b.inn;

    const ballsLeft = Math.max(0, maxBalls - b.lb);
    const state: ModelState = { inn: b.inn, score: b.s, wickets: b.k, ballsLeft, maxBalls, target };
    let pFirst: number;
    let lev: number;
    if (matchOver) {
      pFirst = match.winner === teams[0] ? 1 : match.winner === teams[1] ? 0 : 0.5; // plain tie: nobody won
      lev = 0;
    } else if (ev.inningsEnd) {
      const chase = match.innings[1];
      const chaseMax = chase.original?.maxBalls ?? chase.maxBalls;
      const start: ModelState = { inn: 1, score: 0, wickets: 0, ballsLeft: chaseMax, maxBalls: chaseMax, target: b.s + 1 };
      pFirst = pFirstWins(start);
      lev = leverage(start);
    } else {
      pFirst = pFirstWins(state);
      lev = leverage(state);
    }
    const raw = tensionFromLeverage(lev);
    const tension = matchOver ? 0 : Math.round(0.7 * raw + 0.3 * prevTension);
    prevTension = tension;

    snaps.push({
      index: i,
      inn: b.inn,
      label: `${b.ov}.${b.bn}`,
      battingTeam: teams[b.inn],
      bowlingTeam: teams[1 - b.inn],
      score: b.s,
      wickets: b.k,
      legalBalls: b.lb,
      maxBalls,
      ballsLeft,
      target,
      runsNeeded: target != null ? Math.max(target - b.s, 0) : null,
      crr: b.lb ? (b.s * 6) / b.lb : 0,
      rrr: target != null && ballsLeft > 0 ? (Math.max(target - b.s, 0) * 6) / ballsLeft : null,
      pFirst,
      tension,
      leverage: lev,
      striker: { ...s },
      nonStriker: { ...bat(b.non) },
      bowler: { ...bw },
      thisOver,
      event: ev,
      matchOver,
    });
  });

  return { match, teams, snapshots: snaps };
}

export const oversText = (legalBalls: number) => `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;

/** Approximate real-world minutes of match time between two snapshots (~4 min per over). */
export function matchMinutes(a: Snapshot, b: Snapshot) {
  const balls = a.inn === b.inn ? b.legalBalls - a.legalBalls : a.maxBalls - a.legalBalls + b.legalBalls + 60; // +10 min break
  return Math.max(1, Math.round((balls / 6) * 4));
}

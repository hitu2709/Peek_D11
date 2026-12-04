/**
 * Turns match snapshots into compact, factual digests for the AI, plus template
 * fallbacks that work with no AI at all. The AI only ever sees facts computed here,
 * so it narrates; it never invents numbers.
 */
import { oversText, matchMinutes } from "./engine";
import { short } from "./rules";
import type { Lang, MatchTimeline, Settings, Snapshot, Tone } from "./types";

export const myWinPct = (s: Snapshot, tl: MatchTimeline, side: string) =>
  Math.round(100 * (tl.teams[0] === side ? s.pFirst : 1 - s.pFirst));

export function situationLine(s: Snapshot, tl: MatchTimeline): string {
  const bat = short(s.battingTeam);
  const base = `${bat} ${s.score}/${s.wickets} (${oversText(s.legalBalls)} ov)`;
  if (s.matchOver) return `${base}. ${tl.match.result}.`;
  if (s.inn === 1 && s.runsNeeded != null) return `${base}, need ${s.runsNeeded} off ${s.ballsLeft} balls`;
  return `${base}, run rate ${s.crr.toFixed(1)}`;
}

export function factsFor(s: Snapshot, tl: MatchTimeline, side: string) {
  const ball = tl.match.balls[s.index];
  return {
    match: `${tl.match.title}: ${tl.teams[0]} vs ${tl.teams[1]}`,
    fanSupports: side,
    situation: situationLine(s, tl),
    innings: s.inn === 0 ? "first innings" : "chase (second innings)",
    target: s.target,
    runsNeeded: s.runsNeeded,
    ballsLeft: s.ballsLeft,
    requiredRate: s.rrr != null ? +s.rrr.toFixed(2) : null,
    wicketsInHand: 10 - s.wickets,
    fanTeamWinChancePct: myWinPct(s, tl, side),
    tension: s.tension,
    lastBall: s.event.text,
    striker: s.striker ? `${s.striker.name} ${s.striker.runs}(${s.striker.balls})${s.striker.out ? " out" : ""}` : null,
    nonStriker: s.nonStriker ? `${s.nonStriker.name} ${s.nonStriker.runs}(${s.nonStriker.balls})` : null,
    bowler: s.bowler ? `${s.bowler.name} ${oversText(s.bowler.balls)}-${s.bowler.runs}-${s.bowler.wickets}` : null,
    thisOver: s.thisOver.join(" "),
    walkingIn: s.event.newBatters?.length ? s.event.newBatters.join(", ") : null,
    milestone: s.event.milestone ?? null,
    note: ball.note ?? null,
  };
}

export function recentBalls(tl: MatchTimeline, index: number, n = 8) {
  return tl.snapshots
    .slice(Math.max(0, index - n + 1), index + 1)
    .map((s) => `${s.label}: ${s.event.text}${s.event.milestone ? ` (${s.event.milestone})` : ""}`);
}

export interface CatchupDigest {
  minutesAway: number;
  oversMissed: string;
  before: string;
  now: string;
  inningsChanged: boolean;
  /** key moments in the order they happened: the AI must narrate in this order */
  events: string[];
  wickets: string[];
  wicketNames: string[];
  boundaries: Record<string, { fours: number; sixes: number }>;
  milestones: string[];
  notes: string[];
  biggestSwing: string | null;
  peakTension: { at: string; value: number; what: string } | null;
  fanTeamWinChance: { before: number; now: number };
  currentBatters: string[];
  bowlerNow: string | null;
  result: string | null;
  /** completed first innings, stated outright so the AI never guesses it from the target */
  firstInnings: string | null;
  /** what the chasing side needs, flagged when DLS changed it from the first-innings total */
  chaseTarget: string | null;
  /** the most recent delivery; when the match is over, the ball that ended it */
  finalBall: string;
  /** every boundary count the AI may quote (team, batter, over, streak); the server checks counts against these */
  boundaryFacts: string[];
}

const plural = (n: number, word: "six" | "four") => `${n} ${n === 1 ? word : word === "six" ? "sixes" : "fours"}`;

/**
 * Exact boundary counts for the missed span, phrased "N sixes" / "N fours" / "N sixes in a row" so both the
 * model and the server-side fact check (lib/factcheck.ts) read the same numbers.
 */
function boundaryFacts(tl: MatchTimeline, span: Snapshot[]): string[] {
  const team = new Map<string, { f: number; s: number }>();
  const bat = new Map<string, { f: number; s: number }>();
  const over = new Map<string, { f: number; s: number }>();
  const streaks: string[] = [];
  let run: { kind: "four" | "six"; n: number; from: string; to: string; batters: Set<string>; team: string } | null = null;
  const close = () => {
    if (run && run.n >= 2) {
      const who = run.batters.size === 1 ? [...run.batters][0] : run.team;
      streaks.push(`${who}: ${plural(run.n, run.kind === "six" ? "six" : "four")} in a row (${run.from} to ${run.to})`);
    }
    run = null;
  };
  const bump = (m: Map<string, { f: number; s: number }>, k: string, kind: "four" | "six") => {
    const v = m.get(k) ?? { f: 0, s: 0 };
    if (kind === "four") v.f++;
    else v.s++;
    m.set(k, v);
  };
  for (const s of span) {
    const ball = tl.match.balls[s.index];
    const t = short(s.battingTeam);
    const kind = s.event.kind === "four" || s.event.kind === "six" ? s.event.kind : null;
    if (!kind) {
      if (!ball.il) close(); // a wide or no-ball does not break a run of boundaries
      continue;
    }
    bump(team, t, kind);
    bump(bat, `${ball.bat} (${t})`, kind);
    bump(over, `${t} over ${ball.ov + 1}`, kind);
    if (run && (run.kind !== kind || run.team !== t)) close();
    if (!run) run = { kind, n: 0, from: s.label, to: s.label, batters: new Set(), team: t };
    run.n++;
    run.to = s.label;
    run.batters.add(ball.bat);
  }
  close();
  const line = (k: string, v: { f: number; s: number }) => `${k}: ${plural(v.s, "six")}, ${plural(v.f, "four")} (${v.s + v.f} ${v.s + v.f === 1 ? "boundary" : "boundaries"})`;
  return [
    ...[...team].map(([k, v]) => line(`${k} total while you were away`, v)),
    ...[...bat].map(([k, v]) => line(k, v)),
    // only the overs worth talking about, to keep the prompt small
    ...[...over].filter(([, v]) => v.s >= 2 || v.s + v.f >= 3).map(([k, v]) => line(k, v)),
    ...streaks,
  ];
}

/** "214/4 in 20.0 overs (not all out)": spelled out so "bowled out" is never inferred */
function inningsTotal(s: Snapshot) {
  return `${s.score}/${s.wickets} in ${oversText(s.legalBalls)} overs (${s.wickets >= 10 ? "all out" : "not all out"})`;
}

function chaseFacts(tl: MatchTimeline, b: Snapshot) {
  if (b.inn !== 1) return { firstInnings: null, chaseTarget: null };
  const end = tl.snapshots.findLast((s) => s.inn === 0);
  if (!end) return { firstInnings: null, chaseTarget: null };
  const first = `${short(end.battingTeam)} ${inningsTotal(end)}`;
  const chase = tl.match.innings[1];
  const target = chase.target ?? end.score + 1;
  const revised = target !== end.score + 1 || chase.maxBalls !== tl.match.innings[0].maxBalls;
  return {
    firstInnings: first,
    chaseTarget:
      `${short(b.battingTeam)} target ${target} in ${oversText(chase.maxBalls)} overs` +
      (revised ? ` (revised by DLS after a rain delay; this is NOT ${short(end.battingTeam)}'s score, they made ${end.score})` : ""),
  };
}

/** Keep the first two and the latest moments of a long list, saying how many were skipped. */
function trimMoments(list: string[], max: number) {
  if (list.length <= max) return list;
  return [...list.slice(0, 2), `(${list.length - max + 1} more moments)`, ...list.slice(-(max - 3))];
}

export function catchupDigest(tl: MatchTimeline, from: number, to: number, side: string): CatchupDigest {
  const a = tl.snapshots[from];
  const b = tl.snapshots[to];
  const span = tl.snapshots.slice(from + 1, to + 1);
  const boundaries: CatchupDigest["boundaries"] = {};
  const wickets: string[] = [];
  const wicketNames: string[] = [];
  const milestones: string[] = [];
  const notes: string[] = [];
  // key moments per innings, so a whole-match catch-up never mixes up who batted when
  const byInn: [string[], string[]] = [[], []];
  let inningsBreak: string | null = null;
  let swing: { d: number; s: Snapshot } | null = null;
  let peak: Snapshot | null = null;
  let prevP = a.pFirst;
  for (const s of span) {
    const team = short(s.battingTeam);
    const tag = `${s.inn === 0 ? "1st innings" : "Chase"} (${team} batting) ${s.label}`;
    const events = byInn[s.inn];
    boundaries[team] ??= { fours: 0, sixes: 0 };
    if (s.event.kind === "four") boundaries[team].fours++;
    if (s.event.kind === "six") boundaries[team].sixes++;
    if (s.event.kind === "wicket") {
      const ball = tl.match.balls[s.index];
      const outLine = s.striker?.name === ball.w?.out ? s.striker : s.nonStriker;
      if (ball.w) wicketNames.push(`${ball.w.out}${outLine ? ` ${outLine.runs}` : ""}`);
      wickets.push(`${s.label} ${ball.w?.out} ${outLine ? `${outLine.runs}(${outLine.balls})` : ""} ${ball.w?.kind}, bowler ${ball.bowl}. Score ${s.score}/${s.wickets}`.replace(/\s+/g, " "));
    }
    if (s.event.milestone) milestones.push(`${s.event.milestone} (${s.label})`);
    if (s.event.note) notes.push(s.event.note);
    // fours count only when they mattered (tight moments, or the ball that ended it), so a winning four is never lost
    const keyFour = s.event.kind === "four" && (s.tension >= 40 || s.matchOver || s === b);
    if (s.event.kind === "wicket") events.push(`${tag}: WICKET ${wickets[wickets.length - 1]}`);
    else if (s.event.kind === "six" || keyFour || s.event.milestone || s.event.note || s === b)
      events.push(`${tag}: ${s.event.text}${s.event.milestone ? ` (${s.event.milestone})` : ""}${s.event.note ? ` [${s.event.note}]` : ""}. Score ${s.score}/${s.wickets}`);
    // after the ball itself, so "innings ended" never comes before the wicket that ended it; the match end is in result
    if (s.event.inningsEnd && !s.matchOver) inningsBreak = `INNINGS BREAK: ${team} finished on ${inningsTotal(s)}`;
    const d = Math.abs(s.pFirst - prevP);
    if (!s.matchOver && (!swing || d > swing.d)) swing = { d, s };
    prevP = s.pFirst;
    if (!s.matchOver && (!peak || s.tension > peak.tension)) peak = s;
  }
  return {
    minutesAway: matchMinutes(a, b),
    oversMissed: a.inn === b.inn ? oversText(b.legalBalls - a.legalBalls) : "an innings break and more",
    before: situationLine(a, tl),
    now: situationLine(b, tl),
    inningsChanged: a.inn !== b.inn,
    events: a.inn === b.inn
      ? trimMoments(byInn[b.inn], 14)
      : [...trimMoments(byInn[0], 6), ...(inningsBreak ? [inningsBreak] : []), ...trimMoments(byInn[1], 9)],
    wickets,
    wicketNames,
    boundaries,
    milestones,
    notes,
    biggestSwing: swing && swing.d > 0.06 ? `${swing.s.inn === 0 ? "1st innings" : "Chase"} ${swing.s.label}: ${swing.s.event.text} (win chance moved ${Math.round(swing.d * 100)} pts)` : null,
    peakTension: peak ? { at: peak.label, value: peak.tension, what: peak.event.text } : null,
    fanTeamWinChance: { before: myWinPct(a, tl, side), now: myWinPct(b, tl, side) },
    currentBatters: [b.striker, b.nonStriker].filter((x) => x && !x.out).map((x) => `${x!.name} ${x!.runs}(${x!.balls})`),
    bowlerNow: b.bowler ? b.bowler.name : null,
    result: b.matchOver ? tl.match.result : null,
    ...chaseFacts(tl, b),
    finalBall: `${b.label}: ${b.event.text}${b.matchOver ? " (the ball that ended the match)" : ""}. Score ${b.score}/${b.wickets}`,
    boundaryFacts: boundaryFacts(tl, span),
  };
}

// ---------------------------------------------------------------- template fallbacks (no AI needed)

export function fallbackAlert(s: Snapshot, tl: MatchTimeline, settings: Settings, reason: string, level: "watch" | "look") {
  const mine = short(settings.side);
  const pct = myWinPct(s, tl, settings.side);
  const hing = settings.lang === "hinglish";
  const hype = settings.tone === "hype";
  let title: string;
  if (s.matchOver) {
    const won = tl.match.winner === settings.side;
    title = won ? (hing ? `${mine} jeet gaye!` : `${mine} WIN!`) : hing ? `${mine} haar gaye` : `${mine} lose`;
  } else if (level === "look") title = hype ? (hing ? "Abhi dekho!" : "LOOK NOW") : hing ? "Ab dekhna banta hai" : "Worth a look now";
  else title = hing ? "Ek nazar daalo" : "Heads up";
  const chase = s.inn === 1 && s.runsNeeded != null && !s.matchOver;
  const walk = s.event.newBatters?.length ? ` ${s.event.newBatters.join(" & ")} walking in.` : "";
  const line = chase
    ? `${short(s.battingTeam)} need ${s.runsNeeded} off ${s.ballsLeft}. ${s.event.text}.${walk}`
    : `${situationLine(s, tl)}. ${s.event.text}.${walk}`;
  const tail = s.matchOver ? "" : hing ? ` ${mine} ke chances: ${pct}%.` : ` ${mine} win chance ${pct}%.`;
  return { title, body: `${line}${tail}`.slice(0, 180), reason };
}

export function fallbackCatchup(d: CatchupDigest, settings: Settings) {
  const hing = settings.lang === "hinglish";
  const lines: string[] = [];
  lines.push(hing ? `Tum ${d.minutesAway} min ke liye gaye the. Tab: ${d.before}.` : `You were away ~${d.minutesAway} min. When you left: ${d.before}.`);
  if (d.wicketNames.length)
    lines.push(`${d.wicketNames.length} wicket${d.wicketNames.length > 1 ? "s" : ""} fell${d.wicketNames.length > 4 ? ", latest" : ""}: ${d.wicketNames.slice(-4).join(", ")}.`);
  if (d.milestones.length) lines.push(d.milestones.join(". ") + ".");
  if (d.notes.length) lines.push(d.notes.join(" "));
  if (d.biggestSwing) lines.push(`Turning point: ${d.biggestSwing}.`);
  return {
    headline: d.result ?? d.now,
    story: lines,
    watchNext: d.result ? null : d.currentBatters.length ? `${d.currentBatters.join(" & ")} at the crease${d.bowlerNow ? `, ${d.bowlerNow} bowling` : ""}.` : null,
  };
}

export const toneLine = (tone: Tone, lang: Lang) =>
  `${tone === "hype" ? "Excited, punchy, like a passionate fan texting a friend" : "Calm, clear, reassuring"}; ${
    lang === "hinglish" ? "write in natural Hinglish (Hindi words in Roman script mixed with English), the way Indian fans text" : "write in simple English"
  }.`;

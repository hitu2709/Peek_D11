/**
 * Chart-ready series derived from the timeline. Everything is cut at the replay cursor,
 * so the analytics never spoil balls the fan hasn't "seen" yet.
 */
import type { MatchTimeline } from "./types";

export interface OverRow {
  over: number; // 1-based
  a: number | null; // runs in this over, team batting first
  b: number | null; // runs in this over, chasing team
  aTotal: number | null; // cumulative score at end of over
  bTotal: number | null;
  aW: number; // wickets in this over
  bW: number;
}

export function overSeries(tl: MatchTimeline, cursor: number): OverRow[] {
  const maxOvers = Math.max(20, ...tl.match.balls.map((b) => b.ov + 1));
  const rows: OverRow[] = Array.from({ length: maxOvers }, (_, i) => ({ over: i + 1, a: null, b: null, aTotal: null, bTotal: null, aW: 0, bW: 0 }));
  for (let i = 0; i <= cursor && i < tl.match.balls.length; i++) {
    const ball = tl.match.balls[i];
    const row = rows[ball.ov];
    if (!row) continue;
    if (ball.inn === 0) {
      row.a = (row.a ?? 0) + ball.t;
      row.aTotal = ball.s;
      if (ball.w) row.aW++;
    } else {
      row.b = (row.b ?? 0) + ball.t;
      row.bTotal = ball.s;
      if (ball.w) row.bW++;
    }
  }
  return rows;
}

export interface BallPoint {
  i: number;
  label: string;
  team: string;
  win: number | null; // fan side win %, 0-100
  tension: number | null;
  wicket: boolean;
}

export function ballSeries(tl: MatchTimeline, cursor: number, side: string): BallPoint[] {
  const firstIsMine = side === tl.teams[0];
  return tl.snapshots.map((s) => {
    const seen = s.index <= cursor;
    return {
      i: s.index,
      label: `${s.battingTeam === tl.teams[0] ? "1st" : "2nd"} inns ${s.label}`,
      team: s.battingTeam,
      win: seen ? Math.round((firstIsMine ? s.pFirst : 1 - s.pFirst) * 1000) / 10 : null,
      tension: seen ? s.tension : null,
      wicket: s.event.kind === "wicket",
    };
  });
}

export interface ScoringSlice {
  key: "dots" | "running" | "fours" | "sixes" | "extras";
  label: string;
  runs: number;
  balls: number;
}

/** How each side scored: balls and runs by type, for the innings seen so far. */
export function scoringMix(tl: MatchTimeline, cursor: number, inn: 0 | 1): ScoringSlice[] {
  const out: Record<ScoringSlice["key"], ScoringSlice> = {
    dots: { key: "dots", label: "Dots", runs: 0, balls: 0 },
    running: { key: "running", label: "Running", runs: 0, balls: 0 },
    fours: { key: "fours", label: "Fours", runs: 0, balls: 0 },
    sixes: { key: "sixes", label: "Sixes", runs: 0, balls: 0 },
    extras: { key: "extras", label: "Extras", runs: 0, balls: 0 },
  };
  for (let i = 0; i <= cursor && i < tl.match.balls.length; i++) {
    const b = tl.match.balls[i];
    if (b.inn !== inn) continue;
    const extra = b.t - b.r;
    if (extra > 0) {
      out.extras.runs += extra;
      out.extras.balls++;
    }
    if (b.il && b.r === 0) continue;
    const slot = b.r === 6 ? out.sixes : b.r === 4 ? out.fours : b.r > 0 ? out.running : extra ? null : out.dots;
    if (!slot) continue;
    slot.runs += b.r;
    slot.balls++;
  }
  return [out.dots, out.running, out.fours, out.sixes, out.extras];
}

export interface Swing {
  i: number;
  label: string;
  text: string;
  delta: number; // change in fan-side win %, signed
  team: string;
}

/** Biggest single-ball swings in win probability so far, from the fan's side. */
export function topSwings(tl: MatchTimeline, cursor: number, side: string, n = 5): Swing[] {
  const firstIsMine = side === tl.teams[0];
  const list: Swing[] = [];
  for (let k = 1; k < tl.snapshots.length && tl.snapshots[k].index <= cursor; k++) {
    const s = tl.snapshots[k];
    const prev = tl.snapshots[k - 1];
    const d = (s.pFirst - prev.pFirst) * 100 * (firstIsMine ? 1 : -1);
    list.push({ i: s.index, label: s.label, text: s.event.text, delta: Math.round(d * 10) / 10, team: s.battingTeam });
  }
  return list.sort((x, y) => Math.abs(y.delta) - Math.abs(x.delta)).slice(0, n);
}

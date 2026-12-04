/**
 * Win probability + tension model.
 *
 * Mirrors scripts/build_data.py. The per-ball outcome probabilities were learned from
 * 2,190 real T20 matches (Cricsheet). Win probability is computed exactly by dynamic
 * programming over every possible future ball, then calibrated with a logistic layer
 * fitted on training matches and checked on 20% held-out matches.
 *
 * Tension = leverage: the expected absolute swing in win probability caused by the
 * very next ball. It is high when the next ball matters, regardless of who is ahead.
 */
import modelData from "@/data/model.json";

type Dist = number[]; // probabilities over OUTCOMES

interface ModelJson {
  outcomes: string[];
  chase: Dist[][][]; // [phase][wicketBucket][rateBucket]
  first: Dist[][]; // [phase][wicketBucket]
  chaseCalibration: number[];
  firstCalibration: number[];
  trainedOnMatches: number;
  trainedOnBalls: number;
  holdout: {
    chase: { states: number; logLoss: number; accuracy: number; brier: number; uncalibratedLogLoss: number };
    first: { states: number; logLoss: number; accuracy: number };
  };
}

const M = modelData as unknown as ModelJson;
export const MODEL_INFO = {
  matches: M.trainedOnMatches,
  balls: M.trainedOnBalls,
  chaseAccuracy: M.holdout.chase.accuracy,
  chaseLogLoss: M.holdout.chase.logLoss,
  chaseBrier: M.holdout.chase.brier,
  firstAccuracy: M.holdout.first.accuracy,
  heldOutStates: M.holdout.chase.states,
};

// Outcome order: "0","1","2","3","4","6","W","X"
const RUNS = [0, 1, 2, 3, 4, 6, 0, 1];
const MAXR = 400;
const MAXADD = 300;
const MAXB = 120;

export const phaseBucket = (ballsLeft: number) => (ballsLeft > 72 ? 0 : ballsLeft > 36 ? 1 : ballsLeft > 12 ? 2 : 3);
export const wktBucket = (w: number) => (w <= 2 ? 0 : w <= 5 ? 1 : w <= 7 ? 2 : 3);
export const rrrBucket = (runsNeeded: number, ballsLeft: number) => {
  const rpo = (runsNeeded * 6) / Math.max(ballsLeft, 1);
  return rpo < 6 ? 0 : rpo < 8 ? 1 : rpo < 10 ? 2 : rpo < 13 ? 3 : 4;
};

const sigmoid = (z: number) => 1 / (1 + Math.exp(-Math.max(-35, Math.min(35, z))));
const logit = (p: number) => {
  const q = Math.min(Math.max(p, 1e-6), 1 - 1e-6);
  return Math.log(q / (1 - q));
};
function calibrate(coef: number[], p: number, ballsLeft: number, maxBalls: number) {
  const z = logit(p);
  const f = ballsLeft / maxBalls;
  return sigmoid(coef[0] + coef[1] * z + coef[2] * z * f + coef[3] * f);
}

// ---------------------------------------------------------------- DP tables (built lazily, ~30 ms)

let chaseT: Float64Array | null = null; // [b][w][r]
let firstT: Float64Array | null = null; // [b][w][k]
const cIdx = (b: number, w: number, r: number) => (b * 11 + w) * (MAXR + 1) + r;
const fIdx = (b: number, w: number, k: number) => (b * 11 + w) * (MAXADD + 1) + k;

function buildChase() {
  const P = new Float64Array(121 * 11 * (MAXR + 1));
  for (let b = 0; b <= MAXB; b++) {
    for (let w = 0; w <= 10; w++) {
      for (let r = 0; r <= MAXR; r++) {
        if (r <= 0) {
          P[cIdx(b, w, r)] = 1;
          continue;
        }
        if (b === 0 || w >= 10) {
          P[cIdx(b, w, r)] = r === 1 && b === 0 ? 0.5 : 0;
          continue;
        }
        const d = M.chase[phaseBucket(b)][wktBucket(w)][rrrBucket(r, b)];
        let acc = 0;
        for (let i = 0; i < 6; i++) {
          const nr = r - RUNS[i];
          acc += d[i] * (nr > 0 ? P[cIdx(b - 1, w, nr)] : 1);
        }
        acc += d[6] * P[cIdx(b - 1, w + 1, r)];
        acc += d[7] * (r - 1 > 0 ? P[cIdx(b, w, r - 1)] : 1);
        P[cIdx(b, w, r)] = acc;
      }
    }
  }
  return P;
}

function buildFirst() {
  const F = new Float64Array(121 * 11 * (MAXADD + 1));
  const g = new Float64Array(MAXADD + 1);
  for (let b = 0; b <= MAXB; b++) {
    for (let w = 0; w <= 10; w++) {
      if (b === 0 || w >= 10) {
        F[fIdx(b, w, 0)] = 1;
        continue;
      }
      const d = M.first[phaseBucket(b)][wktBucket(w)];
      g.fill(0);
      for (let i = 0; i < 6; i++) {
        const sh = RUNS[i];
        for (let k = sh; k <= MAXADD; k++) g[k] += d[i] * F[fIdx(b - 1, w, k - sh)];
      }
      for (let k = 0; k <= MAXADD; k++) g[k] += d[6] * F[fIdx(b - 1, w + 1, k)];
      let prev = 0;
      for (let k = 0; k <= MAXADD; k++) {
        prev = g[k] + d[7] * prev;
        F[fIdx(b, w, k)] = prev;
      }
    }
  }
  return F;
}

function tables() {
  if (!chaseT) chaseT = buildChase();
  if (!firstT) firstT = buildFirst();
  return { P: chaseT, F: firstT };
}

// ---------------------------------------------------------------- public API

/** P(chasing side wins). */
export function chaseWinProb(runsNeeded: number, ballsLeft: number, wicketsLost: number, maxBalls: number) {
  if (runsNeeded <= 0) return 1;
  if (wicketsLost >= 10 || ballsLeft <= 0) return runsNeeded === 1 ? 0.5 : 0;
  const { P } = tables();
  const raw = P[cIdx(Math.min(ballsLeft, MAXB), wicketsLost, Math.min(runsNeeded, MAXR))];
  return calibrate(M.chaseCalibration, raw, ballsLeft, maxBalls);
}

const startCache = new Map<number, Float64Array>();
function chaseStartVector(maxBalls: number) {
  let v = startCache.get(maxBalls);
  if (!v) {
    v = new Float64Array(MAXR + 1);
    for (let r = 0; r <= MAXR; r++) v[r] = chaseWinProb(r, maxBalls, 0, maxBalls);
    startCache.set(maxBalls, v);
  }
  return v;
}

/** P(side batting first wins), during the first innings. */
export function firstWinProb(runs: number, ballsLeft: number, wicketsLost: number, maxBalls = 120) {
  const { F } = tables();
  const b = Math.max(0, Math.min(ballsLeft, MAXB));
  const w = Math.min(wicketsLost, 10);
  const start = chaseStartVector(maxBalls);
  let raw = 0;
  for (let k = 0; k <= MAXADD; k++) {
    const pk = F[fIdx(b, w, k)];
    if (pk > 1e-9) raw += pk * (1 - start[Math.min(runs + k + 1, MAXR)]);
  }
  return calibrate(M.firstCalibration, raw, b, maxBalls);
}

export interface ModelState {
  inn: 0 | 1;
  score: number;
  wickets: number;
  ballsLeft: number;
  maxBalls: number;
  target: number | null;
}

/** P(side batting first wins) for any state. */
export function pFirstWins(s: ModelState): number {
  if (s.inn === 0) return firstWinProb(s.score, s.ballsLeft, s.wickets, s.maxBalls);
  return 1 - chaseWinProb((s.target ?? 0) - s.score, s.ballsLeft, s.wickets, s.maxBalls);
}

function nextState(s: ModelState, outcome: number): ModelState {
  if (outcome === 7) return { ...s, score: s.score + 1 }; // extra, ball re-bowled
  if (outcome === 6) return { ...s, wickets: s.wickets + 1, ballsLeft: s.ballsLeft - 1 };
  return { ...s, score: s.score + RUNS[outcome], ballsLeft: s.ballsLeft - 1 };
}

function isTerminal(s: ModelState) {
  return s.ballsLeft <= 0 || s.wickets >= 10 || (s.inn === 1 && s.target != null && s.score >= s.target);
}

/** Expected absolute change in win probability from the next ball. */
export function leverage(s: ModelState): number {
  if (isTerminal(s)) return 0;
  const now = pFirstWins(s);
  const d =
    s.inn === 0
      ? M.first[phaseBucket(s.ballsLeft)][wktBucket(s.wickets)]
      : M.chase[phaseBucket(s.ballsLeft)][wktBucket(s.wickets)][rrrBucket((s.target ?? 0) - s.score, s.ballsLeft)];
  let lev = 0;
  for (let i = 0; i < 8; i++) {
    const n = nextState(s, i);
    let p: number;
    if (s.inn === 1 && n.target != null && n.score >= n.target) p = 0;
    else if (s.inn === 1 && (n.wickets >= 10 || n.ballsLeft <= 0)) p = n.target != null && n.score === n.target - 1 ? 0.5 : 1;
    else p = pFirstWins(n);
    lev += d[i] * Math.abs(p - now);
  }
  return lev;
}

/**
 * Map leverage to a 0-100 "worth watching" score.
 * LEV_REF is roughly the leverage of a genuinely tense death-over ball.
 */
const LEV_REF = 0.075;
export function tensionFromLeverage(lev: number) {
  return Math.round(100 * (1 - Math.exp(-lev / LEV_REF)));
}

export type TensionLevel = "relax" | "watch" | "look";
export const tensionLevel = (t: number): TensionLevel => (t >= 70 ? "look" : t >= 40 ? "watch" : "relax");

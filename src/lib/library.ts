/**
 * The full match library: 4,800+ real T20s from Cricsheet, served as static files from /library and
 * loaded only when a fan picks one. Files are compact (player table + ball arrays); decode() turns them
 * into the RawMatch shape the engine already understands.
 */
import { FEATURED } from "./matches";
import type { RawBall, RawMatch } from "./types";

/** One row of the spoiler-free index (no results, just who and where). */
export interface LibraryEntry {
  i: string; // id
  d: string; // date
  t: string; // title
  a: string; // team batting first
  b: string; // team chasing
  v: string; // city / venue
  k: "ipl" | "t20i";
  f?: ("SO" | "LB" | "LO" | "DLS")[]; // super over, went to last ball, last-over finish, rain
}

interface CompactMatch extends Omit<RawMatch, "balls"> {
  v: 1;
  p: string[];
  b: [number, number, number, number, number, number, number, (Record<string, number> | 0)?, [number, string]?][];
  notes?: Record<string, string>;
}

export const MATCH_ID = /^[a-z0-9-]{1,40}$/;

export function decode(c: CompactMatch): RawMatch {
  const balls: RawBall[] = [];
  let inn = -1;
  let s = 0;
  let k = 0;
  let lb = 0;
  let over = -1;
  let bn = 0;
  c.b.forEach(([i, ov, bat, non, bowl, r, t, x, w], n) => {
    if (i !== inn) [inn, s, k, lb, over] = [i, 0, 0, 0, -1];
    if (ov !== over) [over, bn] = [ov, 0];
    const illegal = !!x && (x.wd !== undefined || x.nb !== undefined);
    if (!illegal) {
      bn++;
      lb++;
    }
    s += t;
    if (w) k++;
    const ball: RawBall = { inn: i as 0 | 1, ov, bn, bat: c.p[bat], non: c.p[non], bowl: c.p[bowl], r, t, s, k, lb };
    if (illegal) ball.il = 1;
    if (x) ball.x = x;
    if (w) ball.w = { out: c.p[w[0]], kind: w[1] };
    const note = c.notes?.[String(n)];
    if (note) ball.note = note;
    balls.push(ball);
  });
  const { id, title, subtitle, hook, event, date, venue, result, winner, innings, squads } = c;
  return { id, title, subtitle, hook, event, date, venue, result, winner, innings, squads, balls };
}

const cache = new Map<string, Promise<RawMatch>>();

/** Featured matches come with the bundle; anything else is fetched once and cached. */
export function loadMatch(id: string, origin = ""): Promise<RawMatch> {
  const featured = FEATURED.find((m) => m.id === id);
  if (featured) return Promise.resolve(featured);
  if (!MATCH_ID.test(id)) return Promise.reject(new Error("bad match id"));
  let p = cache.get(id);
  if (!p) {
    p = fetch(`${origin}/library/m/${id}.json`).then((r) => {
      if (!r.ok) throw new Error(`match ${id}: ${r.status}`);
      return r.json().then(decode);
    });
    p.catch(() => cache.delete(id));
    cache.set(id, p);
  }
  return p;
}

let indexP: Promise<LibraryEntry[]> | null = null;
export function loadIndex(): Promise<LibraryEntry[]> {
  indexP ??= fetch("/library/index.json").then((r) => {
    if (!r.ok) throw new Error("index");
    return r.json();
  });
  indexP.catch(() => (indexP = null));
  return indexP;
}

export const FLAG_LABEL: Record<NonNullable<LibraryEntry["f"]>[number], string> = {
  SO: "Super Over",
  LB: "Last-ball finish",
  LO: "Last-over finish",
  DLS: "Rain / DLS",
};
export const isThriller = (e: LibraryEntry) => !!e.f?.some((f) => f !== "DLS");

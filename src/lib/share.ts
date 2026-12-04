/**
 * Rule packs: a fan's alert rules squeezed into a link, so one friend sets Peek up for the whole group chat.
 * Everything is re-validated on the way in; a pack can only ever contain triggers our engine understands.
 */
import { z } from "zod";
import { cleanTrigger, describeTrigger, triggerSchema } from "./rules";
import type { MatchTimeline, Rule } from "./types";

const packSchema = z.object({
  v: z.literal(1),
  m: z.string().max(40),
  s: z.union([z.literal(0), z.literal(1)]),
  r: z.array(z.tuple([z.string().max(160), z.string().max(140), z.boolean(), z.unknown()])).max(8),
});

const toB64url = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromB64url = (s: string) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)));

export function packUrl(origin: string, matchId: string, sideIdx: 0 | 1, rules: Rule[]) {
  const pack = { v: 1, m: matchId, s: sideIdx, r: rules.slice(0, 8).map((r) => [r.text.slice(0, 160), r.summary.slice(0, 140), r.once, r.trigger]) };
  return `${origin}/?pack=${toB64url(JSON.stringify(pack))}`;
}

export function readPack(raw: string): { matchId: string; sideIdx: 0 | 1; items: { text: string; summary: string; once: boolean; trigger: Rule["trigger"] }[] } | null {
  try {
    const p = packSchema.parse(JSON.parse(fromB64url(raw)));
    const items = p.r.flatMap(([text, summary, once, trig]) => {
      const t = triggerSchema.safeParse(trig);
      return t.success ? [{ text, summary, once, trigger: cleanTrigger(t.data) }] : [];
    });
    return items.length ? { matchId: p.m, sideIdx: p.s, items } : null;
  } catch {
    return null;
  }
}

export const describeOr = (summary: string, trigger: Rule["trigger"], tl: MatchTimeline, side: string) =>
  summary.trim() || describeTrigger(trigger, tl.teams, side).join(" · ");

/** Query string for the server-rendered share card: ids and numbers only, never text. */
export function cardQuery(matchId: string, sideIdx: number, watched: number, alertIdx: number[]) {
  return `/card?m=${encodeURIComponent(matchId)}&s=${sideIdx}&w=${watched}&a=${alertIdx.slice(0, 30).join(",")}`;
}

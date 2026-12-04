import { fires } from "./rules";
import type { MatchTimeline, Rule, Settings, Snapshot } from "./types";

export interface AlertState {
  firedOnce: Set<string>; // rule ids with once=true that already fired
  lastAlertIndex: number;
  smartArmed: boolean; // tension alert re-arms after tension drops back
  smartLevel: number; // tension at the last smart alert (for escalation pings)
  lastRepeat: Record<string, number>; // last index each repeating rule fired
}

export const newAlertState = (): AlertState => ({ firedOnce: new Set(), lastAlertIndex: -99, smartArmed: true, smartLevel: 0, lastRepeat: {} });

export interface FiredAlert {
  ruleIds: string[];
  reasons: string[];
  level: "watch" | "look";
}

export const SMART_THRESHOLD = 70;

/** Decide whether the delivery `cur` should notify the fan. Mutates state. */
export function evaluateAlerts(
  rules: Rule[],
  prev: Snapshot | null,
  cur: Snapshot,
  tl: MatchTimeline,
  settings: Settings,
  smartAlerts: boolean,
  st: AlertState,
): FiredAlert | null {
  const level: "watch" | "look" = cur.tension >= SMART_THRESHOLD || cur.matchOver ? "look" : "watch";
  const ruleIds: string[] = [];
  const reasons: string[] = [];
  for (const r of rules) {
    if (r.once && st.firedOnce.has(r.id)) continue;
    if (!fires(r, prev, cur, tl, settings)) continue;
    if (settings.meetingMode && level !== "look") continue;
    // repeating rules (every wicket, every six) get a short cooldown so a collapse doesn't buzz 4 times in a row
    if (!r.once && cur.index - (st.lastRepeat[r.id] ?? -99) < 3) continue;
    ruleIds.push(r.id);
    reasons.push(r.summary);
    if (r.once) st.firedOnce.add(r.id);
    else st.lastRepeat[r.id] = cur.index;
  }

  let smart = false;
  if (smartAlerts && !cur.matchOver) {
    if (st.smartArmed && cur.tension >= SMART_THRESHOLD) {
      smart = true;
      st.smartArmed = false;
      st.smartLevel = cur.tension;
    } else if (!st.smartArmed && cur.tension >= st.smartLevel + 15 && cur.index - st.lastAlertIndex >= 2) {
      smart = true; // escalation: it just got even more tense
      st.smartLevel = cur.tension;
    } else if (cur.tension < SMART_THRESHOLD - 20) st.smartArmed = true;
  }
  if (smart) reasons.push(`Tension hit ${cur.tension}`);
  if (!ruleIds.length && !smart) return null;
  st.lastAlertIndex = cur.index;
  return { ruleIds, reasons, level };
}

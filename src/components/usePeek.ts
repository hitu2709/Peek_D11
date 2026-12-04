"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { evaluateAlerts, newAlertState } from "@/lib/alerts";
import { buildTimeline } from "@/lib/engine";
import { loadMatch } from "@/lib/library";
import { defaultSide, FEATURED } from "@/lib/matches";
import { cleanTrigger, describeTrigger, fallbackParse, triggerSchema } from "@/lib/rules";
import { cardQuery, describeOr, packUrl, readPack } from "@/lib/share";
import { catchupDigest, factsFor, fallbackAlert, fallbackCatchup, myWinPct, recentBalls, situationLine, toneLine } from "@/lib/story";
import type { Alert, MatchTimeline, RawMatch, Rule, Settings, Snapshot } from "@/lib/types";

export const SPEEDS = [
  { label: "1×", ms: 3000 },
  { label: "2×", ms: 1500 },
  { label: "4×", ms: 800 },
  { label: "8×", ms: 400 },
  { label: "20×", ms: 150 },
];

export interface CatchupView {
  from: number;
  to: number;
  minutes: number;
  loading: boolean;
  ai: boolean;
  headline: string;
  story: string[];
  watchNext: string | null;
  winBefore: number;
  winNow: number;
}

export interface ExplainView {
  index: number;
  loading: boolean;
  text: string;
  ai: boolean;
}

const uid = () => Math.random().toString(36).slice(2, 10);

async function post<T>(url: string, body: unknown, timeoutMs: number): Promise<T | null> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: ctl.signal });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Fake wall-clock for the lock screen: first ball at 19:30, ~4 min per over, 15 min break. */
export function clockAt(s: Snapshot | undefined) {
  const mins = !s ? 0 : s.inn === 0 ? (s.legalBalls * 2) / 3 : 80 + 15 + (s.legalBalls * 2) / 3;
  const t = 19 * 60 + 30 + Math.round(mins);
  return `${String(Math.floor(t / 60) % 24).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}

export function usePeek() {
  const [match, setMatch] = useState<RawMatch>(FEATURED[0]);
  const matchId = match.id;
  const [loadingMatch, setLoadingMatch] = useState<string | null>(null);
  const latestPick = useRef("");
  // DP tables take ~100 ms once; afterwards a whole match timeline builds in a few ms.
  const tl: MatchTimeline | null = useMemo(() => buildTimeline(match), [match]);
  const [cursor, setCursor] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [speedIdx, setSpeedIdx] = useState(2);
  const [settings, setSettings] = useState<Settings>({ side: defaultSide(FEATURED[0]), tone: "hype", lang: "english", meetingMode: false });
  const [smartAlerts, setSmartAlerts] = useState(true);
  const [realNotifs, setRealNotifs] = useState(false);
  const [rules, setRules] = useState<Rule[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [away, setAway] = useState<number | null>(null);
  const [catchup, setCatchup] = useState<CatchupView | null>(null);
  const [explain, setExplain] = useState<ExplainView | null>(null);
  const [toast, setToast] = useState<Alert | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const alertState = useRef(newAlertState());
  const lastEval = useRef(-1);
  const live = useRef({ settings, rules, smartAlerts, realNotifs, away });
  useEffect(() => {
    live.current = { settings, rules, smartAlerts, realNotifs, away };
  }, [settings, rules, smartAlerts, realNotifs, away]);

  const loadRules = (id: string): Rule[] => {
    try {
      return JSON.parse(localStorage.getItem(`peek:rules:${id}`) ?? "[]");
    } catch {
      return [];
    }
  };

  // Restore client-only preferences after hydration (localStorage doesn't exist on the server).
  const restored = useRef(false);
  useEffect(() => {
    if (restored.current) return; // StrictMode runs mount effects twice; the pack is consumed on the first run
    restored.current = true;
    try {
      const s = JSON.parse(localStorage.getItem("peek:prefs") ?? "null");
      if (s) {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time sync from localStorage after hydration
        setSettings((cur) => ({ ...cur, tone: s.tone ?? cur.tone, lang: s.lang ?? cur.lang, meetingMode: !!s.meetingMode }));
        if (typeof s.smartAlerts === "boolean") setSmartAlerts(s.smartAlerts);
      }
    } catch {}
    // a friend's rule pack (?pack=...) wins over saved rules
    const raw = new URLSearchParams(window.location.search).get("pack");
    const pack = raw ? readPack(raw) : null;
    if (pack) {
      window.history.replaceState(null, "", window.location.pathname);
      setLoadingMatch(pack.matchId);
      loadMatch(pack.matchId)
        .then((m) => {
          const side = m.innings[pack.sideIdx].team;
          const tlm = buildTimeline(m);
          const imported: Rule[] = pack.items.map((it) => ({ id: uid(), text: it.text, once: it.once, trigger: it.trigger, summary: describeOr(it.summary, it.trigger, tlm, side), source: "shared" }));
          setMatch(m);
          setSettings((cur) => ({ ...cur, side }));
          setRules(imported);
          localStorage.setItem(`peek:rules:${m.id}`, JSON.stringify(imported));
          setNotice(`Loaded ${imported.length} rule${imported.length > 1 ? "s" : ""} a friend shared for ${m.title}.`);
        })
        .catch(() => {
          setRules(loadRules(FEATURED[0].id));
          setNotice("That shared link points to a match Peek couldn't load.");
        })
        .finally(() => setLoadingMatch(null));
      return;
    }
    setRules(loadRules(FEATURED[0].id));
  }, []);
  useEffect(() => {
    localStorage.setItem("peek:prefs", JSON.stringify({ tone: settings.tone, lang: settings.lang, meetingMode: settings.meetingMode, smartAlerts }));
  }, [settings.tone, settings.lang, settings.meetingMode, smartAlerts]);

  const saveRules = useCallback(
    (next: Rule[]) => {
      setRules(next);
      localStorage.setItem(`peek:rules:${matchId}`, JSON.stringify(next));
    },
    [matchId],
  );

  const reset = useCallback(() => {
    setCursor(-1);
    setPlaying(false);
    setAlerts([]);
    setAway(null);
    setCatchup(null);
    setExplain(null);
    setToast(null);
    alertState.current = newAlertState();
    lastEval.current = -1;
  }, []);

  const chooseMatch = useCallback(
    async (id: string) => {
      if (id === matchId) return true;
      latestPick.current = id;
      setLoadingMatch(id);
      try {
        const m = await loadMatch(id);
        if (latestPick.current !== id) return false; // the fan already picked something else
        reset();
        setMatch(m);
        setRules(loadRules(id));
        setSettings((s) => ({ ...s, side: defaultSide(m) }));
        return true;
      } catch {
        setNotice("Couldn't load that match. Check your connection and try again.");
        return false;
      } finally {
        if (latestPick.current === id) setLoadingMatch(null);
      }
    },
    [reset, matchId],
  );

  // ------------------------------------------------------------ replay clock
  const total = tl?.snapshots.length ?? 0;
  useEffect(() => {
    if (!playing || !tl) return;
    const id = setInterval(() => {
      setCursor((c) => {
        if (c >= total - 1) {
          setPlaying(false);
          return c;
        }
        return c + 1;
      });
    }, SPEEDS[speedIdx].ms);
    return () => clearInterval(id);
  }, [playing, speedIdx, tl, total]);

  // ------------------------------------------------------------ alerts on every new ball
  const fireAlert = useCallback(
    async (tlx: MatchTimeline, cur: Snapshot, reasons: string[], ruleIds: string[], level: "watch" | "look") => {
      const { settings: st, realNotifs: rn, away: aw } = live.current;
      const fb = fallbackAlert(cur, tlx, st, reasons.join(" · "), level);
      const ai = await post<{ title: string; body: string }>(
        "/api/alert",
        { facts: factsFor(cur, tlx, st.side), recent: recentBalls(tlx, cur.index, 6), reasons, level, style: toneLine(st.tone, st.lang) },
        3500,
      );
      const alert: Alert = {
        id: uid(),
        index: cur.index,
        ruleId: ruleIds[0] ?? null,
        reason: reasons.join(" · "),
        title: ai?.title ?? fb.title,
        body: ai?.body ?? fb.body,
        level,
        ai: !!ai,
      };
      setAlerts((a) => [...a, alert]);
      if (aw === null) setToast(alert);
      if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate?.(level === "look" ? [80, 60, 80] : 60);
      if (rn && typeof Notification !== "undefined" && Notification.permission === "granted") {
        try {
          new Notification(`Peek · ${alert.title}`, { body: alert.body, tag: alert.id });
        } catch {}
      }
    },
    [],
  );

  useEffect(() => {
    if (!tl || cursor < 0) return;
    if (cursor !== lastEval.current + 1) {
      lastEval.current = cursor; // jumped: don't replay alerts for skipped balls
      return;
    }
    lastEval.current = cursor;
    const cur = tl.snapshots[cursor];
    const prev = cursor > 0 ? tl.snapshots[cursor - 1] : null;
    const { rules: rs, settings: st, smartAlerts: sa } = live.current;
    const fired = evaluateAlerts(rs, prev, cur, tl, st, sa, alertState.current);
    if (fired) void fireAlert(tl, cur, fired.reasons, fired.ruleIds, fired.level);
  }, [cursor, tl, fireAlert]);

  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(id);
  }, [notice]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(id);
  }, [toast]);

  // ------------------------------------------------------------ rules
  const addRule = useCallback(
    async (text: string): Promise<{ ok: true; rule: Rule } | { ok: false; reason: string }> => {
      if (!tl) return { ok: false, reason: "Match still loading" };
      const res = await post<{ ok?: boolean; reason?: string; summary?: string; once?: boolean; trigger?: unknown }>(
        "/api/parse-rule",
        { text, teams: tl.teams, side: settings.side, squads: tl.match.squads },
        6000,
      );
      let rule: Rule | null = null;
      if (res?.ok && res.trigger) {
        const t = triggerSchema.safeParse(res.trigger);
        if (t.success) {
          const trigger = cleanTrigger(t.data);
          rule = { id: uid(), text, trigger, once: res.once ?? true, summary: res.summary || describeTrigger(trigger, tl.teams, settings.side).join(" · "), source: "ai" };
        }
      } else if (res && res.ok === false) {
        const fb = fallbackParse(text, tl, settings.side);
        if (!fb) return { ok: false, reason: res.reason ?? "Peek couldn't turn that into an alert." };
        rule = { id: uid(), ...fb };
      }
      if (!rule) {
        const fb = fallbackParse(text, tl, settings.side);
        if (!fb) return { ok: false, reason: "Try something like “ping me if we need under 20 off 2 overs”." };
        rule = { id: uid(), ...fb };
      }
      saveRules([...rules, rule]);
      return { ok: true, rule };
    },
    [tl, settings.side, rules, saveRules],
  );
  const addPreset = useCallback((r: Omit<Rule, "id">) => saveRules([...rules, { ...r, id: uid() }]), [rules, saveRules]);
  const removeRule = useCallback((id: string) => saveRules(rules.filter((r) => r.id !== id)), [rules, saveRules]);
  const replaceRules = useCallback((next: Rule[]) => saveRules(next), [saveRules]);

  // ------------------------------------------------------------ away / back
  const goAway = useCallback(() => {
    setAway(cursor);
    setCatchup(null);
    setToast(null);
    if (!playing && cursor < total - 1) setPlaying(true);
  }, [cursor, playing, total]);

  const comeBack = useCallback(async () => {
    const from = away;
    setAway(null);
    if (!tl || from === null || cursor <= from) return;
    const start = Math.max(from, 0);
    const d = catchupDigest(tl, start, cursor, settings.side);
    if (from < 0) d.before = "before the first ball";
    const fb = fallbackCatchup(d, settings);
    const base: CatchupView = {
      from: start,
      to: cursor,
      minutes: d.minutesAway,
      loading: true,
      ai: false,
      ...fb,
      winBefore: d.fanTeamWinChance.before,
      winNow: d.fanTeamWinChance.now,
    };
    setCatchup(base);
    const ai = await post<{ headline: string; story: string[]; watchNext?: string | null }>(
      "/api/catchup",
      { digest: d, fanSupports: settings.side, style: toneLine(settings.tone, settings.lang) },
      7000,
    );
    setCatchup((c) => (c && c.to === base.to ? { ...c, loading: false, ...(ai ? { headline: ai.headline, story: ai.story, watchNext: ai.watchNext ?? null, ai: true } : {}) } : c));
  }, [away, tl, cursor, settings]);

  // ------------------------------------------------------------ explain a moment
  const explainAt = useCallback(
    async (index: number) => {
      if (!tl) return;
      const s = tl.snapshots[index];
      const swing = Math.round(s.leverage * 100);
      const fbText = `Tension ${s.tension}/100: the next ball moves our win chance by about ${swing} point${swing === 1 ? "" : "s"} on average. ${situationLine(s, tl)}. Win chance for us: ${myWinPct(s, tl, settings.side)}%.`;
      setExplain({ index, loading: true, text: fbText, ai: false });
      const ai = await post<{ explanation: string }>(
        "/api/explain",
        { facts: factsFor(s, tl, settings.side), recent: recentBalls(tl, index, 8), style: toneLine(settings.tone, settings.lang) },
        6000,
      );
      setExplain((e) => (e && e.index === index ? { ...e, loading: false, ...(ai ? { text: ai.explanation, ai: true } : {}) } : e));
    },
    [tl, settings],
  );

  // ------------------------------------------------------------ controls
  const skipToDrama = useCallback(() => {
    if (!tl) return;
    const idx = tl.snapshots.findIndex((s) => s.index > cursor && s.inn === 1 && s.tension >= 50);
    const target = idx === -1 ? Math.min(cursor + 30, total - 1) : Math.max(cursor + 1, idx - 10);
    setCursor(target);
    setPlaying(true);
  }, [tl, cursor, total]);

  // ------------------------------------------------------------ sharing
  const sideIdx: 0 | 1 = tl && tl.teams[0] === settings.side ? 0 : 1;
  const shareRules = useCallback(async () => {
    if (!rules.length) return;
    const url = packUrl(window.location.origin, matchId, sideIdx, rules);
    const text = `My Peek alerts for ${match.title}: ${rules.map((r) => r.summary).join("; ")}. Tap to use them:`;
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: "Peek rule pack", text, url });
        return;
      } catch (e) {
        if ((e as DOMException).name === "AbortError") return; // fan closed the share sheet
      }
    }
    try {
      await navigator.clipboard.writeText(`${text} ${url}`);
      setNotice("Link copied. Paste it in your group chat.");
    } catch {
      setNotice("Couldn't copy the link on this browser.");
    }
  }, [rules, matchId, sideIdx, match.title]);
  const cardUrl = cursor >= 0 ? cardQuery(matchId, sideIdx, cursor + 1, alerts.map((a) => a.index)) : null;

  const enableRealNotifs = useCallback(async (on: boolean) => {
    if (!on) return setRealNotifs(false);
    if (typeof Notification === "undefined") return setRealNotifs(false);
    const p = Notification.permission === "default" ? await Notification.requestPermission() : Notification.permission;
    setRealNotifs(p === "granted");
  }, []);

  return {
    featured: FEATURED,
    match,
    matchId,
    loadingMatch,
    chooseMatch,
    tl,
    cursor,
    current: tl && cursor >= 0 ? tl.snapshots[cursor] : null,
    total,
    playing,
    setPlaying,
    speedIdx,
    setSpeedIdx,
    restart: reset,
    skipToDrama,
    settings,
    setSettings,
    smartAlerts,
    setSmartAlerts,
    realNotifs,
    enableRealNotifs,
    rules,
    addRule,
    addPreset,
    removeRule,
    replaceRules,
    alerts,
    toast,
    dismissToast: () => setToast(null),
    notice,
    setNotice,
    shareRules,
    cardUrl,
    away,
    goAway,
    comeBack,
    catchup,
    closeCatchup: () => setCatchup(null),
    explain,
    explainAt,
    closeExplain: () => setExplain(null),
  };
}

export type Peek = ReturnType<typeof usePeek>;

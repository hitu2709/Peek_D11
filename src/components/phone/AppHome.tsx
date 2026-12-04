"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowUp, Bell, Eye, HelpCircle, Image as ImageIcon, Loader2, Lock, Repeat, Settings2, Share2, Sparkles, Users, X } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { examplesFor } from "@/lib/matches";
import { describeTrigger, presets, short } from "@/lib/rules";
import { myWinPct, situationLine } from "@/lib/story";
import type { Rule } from "@/lib/types";
import { TensionGauge } from "../TensionGauge";
import type { Peek } from "../usePeek";
import { AiBadge } from "../ui";

function RuleChip({ rule, p, onRemove }: { rule: Rule; p: Peek; onRemove: () => void }) {
  const parts = p.tl ? describeTrigger(rule.trigger, p.tl.teams, p.settings.side) : [];
  return (
    <motion.li layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: -20 }} className="rounded-2xl bg-card p-3 neu-sm">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs text-dim">“{rule.text}”</p>
          <p className="mt-0.5 text-sm font-semibold">{rule.summary}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {parts.map((x) => (
              <span key={x} className="rounded-md bg-card-2 px-2 py-0.5 font-mono text-[11px] text-fg/85 neu-inset">
                {x}
              </span>
            ))}
            {!rule.once && (
              <span className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] text-dim">
                <Repeat className="h-3 w-3" aria-hidden /> every time
              </span>
            )}
          </div>
        </div>
        <div className="flex flex-col items-end gap-1">
          {rule.source === "preset" ? (
            <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-dim">Preset</span>
          ) : rule.source === "shared" ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-accent/10 px-2 py-0.5 text-[11px] font-semibold text-accent">
              <Users className="h-3 w-3" aria-hidden /> Shared
            </span>
          ) : (
            <AiBadge ai={rule.source === "ai"} />
          )}
          <button onClick={onRemove} className="-mr-2 inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-dim transition-colors hover:bg-muted hover:text-fg" aria-label={`Remove rule: ${rule.summary}`}>
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </motion.li>
  );
}

function Composer({ p }: { p: Peek }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ex, setEx] = useState(0);
  const examples = examplesFor(p.match);
  useEffect(() => {
    const id = setInterval(() => setEx((e) => e + 1), 3200);
    return () => clearInterval(id);
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const t = text.trim();
    if (t.length < 2 || busy) return;
    setBusy(true);
    setError(null);
    const res = await p.addRule(t);
    setBusy(false);
    if (res.ok) setText("");
    else setError(res.reason);
  }

  const used = new Set(p.rules.map((r) => r.text));
  const pre = p.tl ? presets(p.tl, p.settings.side).filter((x) => !used.has(x.rule.text)) : [];

  return (
    <div>
      <form onSubmit={submit} className="relative">
        <label htmlFor="rule-input" className="mb-1.5 block text-sm font-semibold">
          When should Peek ping you?
        </label>
        <div className="flex items-center gap-2 rounded-2xl bg-card-2 p-1.5 pl-3.5 neu-inset focus-within:ring-2 focus-within:ring-ai/35">
          <Sparkles className="h-4 w-4 shrink-0 text-ai" aria-hidden />
          <input
            id="rule-input"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={examples.length ? `e.g. ${examples[ex % examples.length]}` : "Type in your own words"}
            className="min-h-10 min-w-0 flex-1 bg-transparent text-[15px] placeholder:text-dim/80 focus:outline-none"
            maxLength={200}
            aria-describedby="rule-help"
            autoComplete="off"
          />
          <button
            type="submit"
            disabled={busy || text.trim().length < 2}
            className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-fg text-on-dark transition-transform active:scale-95 disabled:cursor-not-allowed disabled:opacity-30"
            aria-label="Add rule"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowUp className="h-4 w-4" />}
          </button>
        </div>
        <p id="rule-help" className={`mt-1.5 min-h-4 text-xs ${error ? "text-watch" : "text-dim"}`} role={error ? "alert" : undefined}>
          {busy ? "Peek is reading that…" : error ?? "English or Hinglish. Players, scores, “if it gets close”… anything."}
        </p>
      </form>
      {pre.length > 0 && (
        <div className="no-scrollbar -mx-4 mt-2 flex gap-2 overflow-x-auto px-4 pb-1">
          {pre.map((x) => (
            <button
              key={x.label}
              onClick={() => p.addPreset(x.rule)}
              className="min-h-9 shrink-0 cursor-pointer rounded-full bg-card px-3 text-xs font-semibold text-fg/85 neu-sm transition-colors hover:text-accent"
            >
              + {x.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function AppHome({ p, onSettings, onShareCard }: { p: Peek; onSettings: () => void; onShareCard: () => void }) {
  const s = p.current;
  const tl = p.tl;
  const recent = [...p.alerts].reverse().slice(0, 3);
  return (
    <div className="flex flex-col gap-4 px-4 pt-2 pb-6">
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-accent text-on-dark">
            <Eye className="h-5 w-5" strokeWidth={2.5} aria-hidden />
          </span>
          <div>
            <h1 className="font-display text-2xl leading-none font-bold tracking-wide">Peek</h1>
            <p className="text-[11px] text-dim">Know exactly when to look</p>
          </div>
        </div>
        <button onClick={onSettings} className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full bg-card py-1 pr-2 pl-3 text-xs font-semibold neu-sm" aria-label="Open settings">
          Supporting {short(p.settings.side)}
          <Settings2 className="h-4 w-4 text-dim" aria-hidden />
        </button>
      </header>

      <AnimatePresence>
        {p.notice && (
          <motion.p
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            role="status"
            className="flex items-center gap-2 rounded-2xl bg-accent/10 px-3 py-2.5 text-sm text-fg ring-1 ring-accent/25"
          >
            <Users className="h-4 w-4 shrink-0 text-accent" aria-hidden />
            {p.notice}
          </motion.p>
        )}
      </AnimatePresence>

      <section className="rounded-3xl bg-card p-4 neu" aria-label="Right now">
        <TensionGauge value={s?.tension ?? 0} size={210} />
        {tl && (
          <div className="mt-3 flex items-center justify-between gap-3 border-t border-line/60 pt-3">
            <div className="min-w-0">
              <p className="text-xs text-dim">{s ? situationLine(s, tl) : `${tl.match.title} · waiting for the first ball`}</p>
              <p className="mt-0.5 text-sm font-semibold tabular">
                Our win chance: <span className="font-display text-lg">{s ? myWinPct(s, tl, p.settings.side) : "–"}%</span>
              </p>
            </div>
            <button
              onClick={() => s && p.explainAt(s.index)}
              disabled={!s}
              className="inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-ai/10 px-3 text-xs font-semibold text-ai transition-colors hover:bg-ai/15 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <HelpCircle className="h-4 w-4" aria-hidden /> Why?
            </button>
          </div>
        )}
      </section>

      <Composer p={p} />

      <section aria-label="Your alert rules">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">
            Your rules <span className="ml-1 text-xs font-normal text-dim">{p.smartAlerts ? "+ smart tension alerts" : "smart alerts off"}</span>
          </h2>
          {p.rules.length > 0 && (
            <button
              onClick={p.shareRules}
              className="-mr-1 inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold text-accent transition-colors hover:bg-accent/10"
              aria-label="Share these rules with a friend"
            >
              <Share2 className="h-3.5 w-3.5" aria-hidden /> Share
            </button>
          )}
        </div>
        {p.rules.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-line px-4 py-5 text-center text-sm text-dim">No rules yet. Peek will still ping you if the game gets tense.</p>
        ) : (
          <ul className="space-y-2">
            <AnimatePresence initial={false}>
              {p.rules.map((r) => (
                <RuleChip key={r.id} rule={r} p={p} onRemove={() => p.removeRule(r.id)} />
              ))}
            </AnimatePresence>
          </ul>
        )}
      </section>

      {s?.matchOver ? (
        <button
          onClick={onShareCard}
          className="sticky bottom-3 inline-flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-2xl bg-fg text-base font-bold text-on-dark shadow-[0_12px_30px_-12px_rgb(15_23_42/0.55)] transition-transform duration-150 active:scale-[0.98]"
        >
          <ImageIcon className="h-5 w-5" aria-hidden /> Share my match card
        </button>
      ) : (
        <button
          onClick={p.goAway}
          className="sticky bottom-3 inline-flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-2xl bg-accent text-base font-bold text-on-dark shadow-[0_12px_30px_-12px_rgb(4_120_87/0.7)] transition-transform duration-150 active:scale-[0.98]"
        >
          <Lock className="h-5 w-5" aria-hidden /> Lock phone. Peek watches for you.
        </button>
      )}

      {recent.length > 0 && (
        <section aria-label="Recent pings">
          <h2 className="mb-2 text-sm font-semibold">Recent pings</h2>
          <ul className="space-y-2">
            {recent.map((a) => (
              <li key={a.id} className="flex gap-3 rounded-2xl bg-card p-3 neu-sm">
                <Bell className={`mt-0.5 h-4 w-4 shrink-0 ${a.level === "look" ? "text-look" : "text-watch"}`} aria-hidden />
                <div className="min-w-0">
                  <p className="text-sm font-semibold">{a.title}</p>
                  <p className="text-xs text-dim">{a.body}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

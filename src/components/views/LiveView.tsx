"use client";

import { ChevronRight, Library, Loader2 } from "lucide-react";
import LIBRARY_META from "@/data/library-meta.json";
import { matchColors } from "@/lib/matches";
import { short } from "@/lib/rules";
import type { RawMatch } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Scoreboard } from "../match/Scoreboard";
import { TensionChart } from "../match/TensionChart";
import { WinBar } from "../match/WinBar";
import { Phone } from "../phone/Phone";
import { Card } from "../ui";
import { SPEEDS, type Peek } from "../usePeek";

function MatchCard({ m, p, label }: { m: RawMatch; p: Peek; label?: string }) {
  const active = m.id === p.matchId;
  const [a, b] = [m.innings[0].team, m.innings[1].team];
  const [ca, cb] = matchColors(a, b);
  const busy = p.loadingMatch === m.id;
  return (
    <button
      role="radio"
      aria-checked={active}
      onClick={() => p.chooseMatch(m.id)}
      className={cn(
        "relative cursor-pointer rounded-2xl p-4 text-left transition-all duration-200",
        active ? "bg-card-2 ring-1 ring-accent/40 neu-inset" : "bg-card neu-sm hover:-translate-y-0.5",
      )}
    >
      <div className="flex items-center gap-2 text-[15px] font-semibold">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full" style={{ background: ca }} aria-hidden />
          {short(a)}
        </span>
        <span className="text-xs font-normal text-dim">vs</span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full" style={{ background: cb }} aria-hidden />
          {short(b)}
        </span>
        {label && <span className="ml-auto rounded-full bg-accent/10 px-2 py-0.5 text-[10px] font-semibold text-accent">{label}</span>}
        {busy && <Loader2 className="ml-auto h-4 w-4 animate-spin text-dim" aria-label="Loading" />}
      </div>
      <p className="mt-1.5 truncate text-xs font-semibold">{m.title}</p>
      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-dim">{m.hook}</p>
    </button>
  );
}

function MatchPicker({ p, onBrowse }: { p: Peek; onBrowse: () => void }) {
  const custom = p.featured.some((m) => m.id === p.matchId) ? null : p.match;
  return (
    <Card className="p-4 sm:p-5" delay={0.05}>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="text-[15px] font-semibold tracking-tight">Pick a match</h2>
        <p className="text-xs text-dim">Hand-picked thrillers</p>
      </div>
      <div role="radiogroup" aria-label="Choose a match" className="grid grid-cols-1 gap-3 @2xl:grid-cols-3">
        {p.featured.map((m) => (
          <MatchCard key={m.id} m={m} p={p} />
        ))}
        {custom && <MatchCard m={custom} p={p} label="Your pick" />}
      </div>
      <button onClick={onBrowse} className="group mt-3 flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-2xl px-3 py-3 text-left transition-colors hover:bg-card-2">
        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-card-2 neu-inset">
          <Library className="h-5 w-5 text-accent" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">Or pick any of {LIBRARY_META.count.toLocaleString("en-IN")} real T20s</span>
          <span className="block text-xs text-dim">
            Every IPL season and men&apos;s T20 internationals, {LIBRARY_META.from}–{LIBRARY_META.to}. Search a team, season or venue.
          </span>
        </span>
        <ChevronRight className="h-5 w-5 shrink-0 text-dim transition-transform group-hover:translate-x-0.5" aria-hidden />
      </button>
    </Card>
  );
}

const STEPS = [
  ["1", "Tell Peek when to ping you", "in your own words, on the phone"],
  ["2", "Lock the phone", "the match replays ball by ball"],
  ["3", "Get pinged only when it matters", "then tap “I'm back” for your catch-up"],
];

export function LiveView({ p, onBrowse }: { p: Peek; onBrowse: () => void }) {
  const animMs = Math.min(400, Math.round(SPEEDS[p.speedIdx].ms * 0.7));
  return (
    <div className="grid gap-6 @5xl:grid-cols-[minmax(0,1fr)_390px] @5xl:items-start">
      {/* the phone: the app itself on mobile, a device mockup on desktop */}
      <div className="order-1 max-lg:-mx-4 max-lg:-mt-5 @5xl:sticky @5xl:top-24 @5xl:order-2">
        <Phone p={p} />
      </div>

      <div className="order-2 min-w-0 space-y-5 @5xl:order-1">
        <Card className="p-4 sm:p-5">
          <ol className="grid gap-4 text-sm @2xl:grid-cols-3">
            {STEPS.map(([n, t, d]) => (
              <li key={n} className="flex gap-3">
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-card-2 text-sm font-bold text-accent neu-inset">{n}</span>
                <span>
                  <span className="block font-semibold">{t}</span>
                  <span className="block text-xs text-dim">{d}</span>
                </span>
              </li>
            ))}
          </ol>
        </Card>

        <MatchPicker p={p} onBrowse={onBrowse} />

        {p.tl ? (
          <>
            <Scoreboard tl={p.tl} s={p.current} delay={0.1} />
            <Card className="p-5" delay={0.15}>
              <WinBar tl={p.tl} s={p.current} />
            </Card>
            <TensionChart tl={p.tl} cursor={p.cursor} alerts={p.alerts} onPick={p.explainAt} animMs={animMs} delay={0.2} />
          </>
        ) : (
          <div className="h-96 animate-pulse rounded-[1.25rem] bg-card neu" aria-busy="true">
            <span className="sr-only">Loading match</span>
          </div>
        )}
        <p className="text-xs text-dim">Real ball-by-ball data from Cricsheet, replayed as if live. The engine works the same on a live feed.</p>
      </div>
    </div>
  );
}

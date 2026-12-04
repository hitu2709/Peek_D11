"use client";

import { motion } from "framer-motion";
import { Flame, Loader2, Search, X } from "lucide-react";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import meta from "@/data/library-meta.json";
import { FLAG_LABEL, isThriller, loadIndex, type LibraryEntry } from "@/lib/library";
import { matchColors } from "@/lib/matches";
import { short } from "@/lib/rules";
import { cn } from "@/lib/utils";
import { PageTitle } from "./shell/Shell";
import { btn, Card, Segmented } from "./ui";

export const LIBRARY_META = meta;

type Kind = "all" | "ipl" | "t20i";
const PAGE = 40;

const fmtDate = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

function haystack(e: LibraryEntry) {
  return `${e.t} ${e.a} ${e.b} ${short(e.a)} ${short(e.b)} ${e.v} ${e.d.slice(0, 4)} ${(e.f ?? []).map((f) => FLAG_LABEL[f]).join(" ")}`.toLowerCase();
}

// the index is ~600 KB: load it once per visit, not on every page open
let cachedRows: { e: LibraryEntry; h: string }[] | null = null;

export function LibraryPanel({ onPick, loadingId, currentId }: { onPick: (id: string) => Promise<boolean>; loadingId: string | null; currentId: string }) {
  const [entries, setEntries] = useState(cachedRows);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<Kind>("all");
  const [thrillers, setThrillers] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const q = useDeferredValue(query);

  useEffect(() => {
    if (entries) return;
    loadIndex()
      .then((list) => {
        cachedRows = list.map((e) => ({ e, h: haystack(e) }));
        setEntries(cachedRows);
      })
      .catch(() => setFailed(true));
  }, [entries]);

  const results = useMemo(() => {
    if (!entries) return [];
    const tokens = q.toLowerCase().split(/\s+/).filter(Boolean);
    return entries.filter(({ e, h }) => (kind === "all" || e.k === kind) && (!thrillers || isThriller(e)) && tokens.every((t) => h.includes(t))).map((x) => x.e);
  }, [entries, q, kind, thrillers]);

  return (
    <div className="space-y-5">
      <PageTitle
        title="Match library"
        description={`${meta.count.toLocaleString("en-IN")} real T20s, ${meta.from}–${meta.to}: every IPL season and men's T20 internationals. Results are hidden, so there are no spoilers. Pick one and Peek replays it ball by ball.`}
      />

      <Card className="p-4 sm:p-5">
        <label htmlFor="library-search" className="sr-only">
          Search matches
        </label>
        <div className="flex items-center gap-2 rounded-xl bg-card-2 px-3.5 neu-inset focus-within:ring-2 focus-within:ring-accent/40">
          <Search className="h-4 w-4 shrink-0 text-dim" aria-hidden />
          <input
            id="library-search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setLimit(PAGE);
            }}
            placeholder="Team, season, venue… e.g. “MI CSK 2019 final”"
            className="min-h-12 min-w-0 flex-1 bg-transparent text-[15px] placeholder:text-dim/80 focus:outline-none"
            autoComplete="off"
            enterKeyHint="search"
          />
          {query && (
            <button onClick={() => setQuery("")} className={cn(btn.ghost, "h-9 w-9")} aria-label="Clear search">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Segmented
            label="Competition"
            size="sm"
            value={kind}
            onChange={(v) => {
              setKind(v);
              setLimit(PAGE);
            }}
            options={[
              { value: "all", label: "All" },
              { value: "ipl", label: `IPL (${meta.ipl.toLocaleString("en-IN")})` },
              { value: "t20i", label: `Internationals (${meta.t20i.toLocaleString("en-IN")})` },
            ]}
          />
          <button
            aria-pressed={thrillers}
            onClick={() => {
              setThrillers((t) => !t);
              setLimit(PAGE);
            }}
            className={cn(
              "inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition-all duration-200",
              thrillers ? "bg-look/10 text-look neu-inset" : "bg-card text-dim neu-sm hover:text-fg",
            )}
          >
            <Flame className="h-4 w-4" aria-hidden /> Thrillers only
          </button>
          {entries && (
            <p className="ml-auto text-xs text-dim tabular" aria-live="polite">
              {results.length.toLocaleString("en-IN")} match{results.length === 1 ? "" : "es"}
              {thrillers ? " that went down to the wire" : ""}
            </p>
          )}
        </div>
      </Card>

      <Card className="p-2 sm:p-3" delay={0.05}>
        {!entries && !failed && (
          <p className="flex items-center justify-center gap-2 py-16 text-sm text-dim">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading {meta.count.toLocaleString("en-IN")} matches…
          </p>
        )}
        {failed && <p className="py-16 text-center text-sm text-dim">Couldn&apos;t load the match list. Check your connection.</p>}
        {entries && results.length === 0 && <p className="py-14 text-center text-sm text-dim">No match found. Try a team name like “RCB” or a year like “2016”.</p>}
        {entries && results.length > 0 && (
          <ul className="divide-y divide-line/50">
            {results.slice(0, limit).map((e, n) => {
              const [ca, cb] = matchColors(e.a, e.b);
              const busy = loadingId === e.i;
              const current = currentId === e.i;
              return (
                <motion.li key={e.i} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2, delay: Math.min(n % PAGE, 12) * 0.015 }}>
                  <button
                    onClick={() => onPick(e.i)}
                    disabled={!!loadingId}
                    aria-current={current || undefined}
                    className={cn(
                      "flex min-h-16 w-full cursor-pointer items-center gap-4 rounded-xl px-3 py-3 text-left transition-colors duration-150 disabled:cursor-wait",
                      current ? "bg-card-2 neu-inset" : "hover:bg-card-2",
                    )}
                  >
                    <div className="w-20 shrink-0 text-xs leading-tight text-dim tabular">{fmtDate(e.d)}</div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-[15px] leading-none font-semibold">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2 w-2 rounded-full" style={{ background: ca }} aria-hidden />
                          {short(e.a)}
                        </span>
                        <span className="text-xs font-normal text-dim">vs</span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2 w-2 rounded-full" style={{ background: cb }} aria-hidden />
                          {short(e.b)}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-xs text-fg/80">
                        {e.t}
                        {e.v ? <span className="text-dim"> · {e.v}</span> : null}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-center">
                      {busy ? (
                        <Loader2 className="h-4 w-4 animate-spin text-dim" aria-label="Loading match" />
                      ) : (
                        e.f
                          ?.filter((f) => f !== "LO" || !e.f!.includes("LB"))
                          .map((f) => (
                            <span key={f} className={cn("rounded-full px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap", f === "DLS" ? "bg-muted text-dim" : "bg-look/10 text-look")}>
                              {FLAG_LABEL[f]}
                            </span>
                          ))
                      )}
                    </div>
                  </button>
                </motion.li>
              );
            })}
          </ul>
        )}
        {entries && results.length > limit && (
          <button onClick={() => setLimit((l) => l + PAGE)} className={cn(btn.soft, "mx-auto mt-3 mb-2 flex min-h-11 px-5 text-sm")}>
            Show more ({(results.length - limit).toLocaleString("en-IN")} left)
          </button>
        )}
      </Card>
    </div>
  );
}

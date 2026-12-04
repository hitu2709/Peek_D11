"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ChartNoAxesCombined, ChevronsLeft, ChevronsRight, Eye, FastForward, Info, Library, Menu, Pause, Play, Radio, RotateCcw, X, type LucideIcon } from "lucide-react";
import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import LIBRARY_META from "@/data/library-meta.json";
import { matchColors } from "@/lib/matches";
import { short } from "@/lib/rules";
import { cn } from "@/lib/utils";
import { btn, Segmented } from "../ui";
import { SPEEDS, type Peek } from "../usePeek";

export type View = "live" | "analytics" | "library" | "about";

export const NAV: { id: View; label: string; hint: string; icon: LucideIcon }[] = [
  { id: "live", label: "Live match", hint: "Scoreboard, tension and the phone", icon: Radio },
  { id: "analytics", label: "Analytics", hint: "Win probability, overs, momentum", icon: ChartNoAxesCombined },
  { id: "library", label: "Match library", hint: `${LIBRARY_META.count.toLocaleString("en-IN")} real T20s`, icon: Library },
  { id: "about", label: "How it works", hint: "The model and the AI", icon: Info },
];

/* ---------------------------------------------------------------- routing: #analytics etc. Back button works. */
const subscribe = (cb: () => void) => {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
};
const parse = (h: string): View => {
  const v = h.replace(/^#\/?/, "");
  return NAV.some((n) => n.id === v) ? (v as View) : "live";
};
export function useView(): [View, (v: View) => void] {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash, () => "");
  const go = (v: View) => {
    if (parse(window.location.hash) !== v) window.location.hash = v === "live" ? "/" : `/${v}`;
    window.scrollTo({ top: 0 });
  };
  return [parse(hash), go];
}

/* ---------------------------------------------------------------- collapsed state, remembered */
const COLLAPSE_KEY = "peek.sidebar";
const collapseSubs = new Set<() => void>();
export function useCollapsed(): [boolean, (v: boolean) => void] {
  const value = useSyncExternalStore(
    (cb) => {
      collapseSubs.add(cb);
      return () => collapseSubs.delete(cb);
    },
    () => window.localStorage.getItem(COLLAPSE_KEY) === "1",
    () => false,
  );
  const set = (v: boolean) => {
    window.localStorage.setItem(COLLAPSE_KEY, v ? "1" : "0");
    collapseSubs.forEach((cb) => cb());
  };
  return [value, set];
}

function Brand({ collapsed }: { collapsed: boolean }) {
  return (
    <div className="flex h-16 items-center gap-3 px-4">
      <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent text-on-dark shadow-[0_6px_14px_-6px_rgb(4_120_87/0.7)]">
        <Eye className="h-5 w-5" strokeWidth={2.5} aria-hidden />
      </span>
      <AnimatePresence initial={false}>
        {!collapsed && (
          <motion.div initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -6 }} transition={{ duration: 0.15 }} className="min-w-0 whitespace-nowrap">
            <p className="text-lg leading-none font-bold tracking-tight">Peek</p>
            <p className="mt-1 text-[11px] text-dim">Know exactly when to look</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function NavList({ view, onNavigate, collapsed }: { view: View; onNavigate: (v: View) => void; collapsed: boolean }) {
  return (
    <nav aria-label="Main" className="px-3">
      <ul className="space-y-1.5">
        {NAV.map(({ id, label, hint, icon: Icon }) => {
          const active = view === id;
          return (
            <li key={id} className="group relative">
              <button
                onClick={() => onNavigate(id)}
                aria-current={active ? "page" : undefined}
                aria-label={collapsed ? label : undefined}
                className={cn(
                  "relative flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-xl px-3 text-left text-sm font-medium transition-colors duration-200",
                  active ? "text-fg" : "text-dim hover:bg-muted/70 hover:text-fg",
                )}
              >
                {active && <motion.span layoutId="nav-active" className="absolute inset-0 rounded-xl bg-card neu-sm" transition={{ type: "spring", stiffness: 420, damping: 34 }} aria-hidden />}
                <Icon className={cn("relative h-[18px] w-[18px] shrink-0", active && "text-accent")} aria-hidden />
                {!collapsed && (
                  <span className="relative min-w-0 truncate">
                    {label}
                    <span className="block truncate text-[11px] font-normal text-dim">{hint}</span>
                  </span>
                )}
              </button>
              {collapsed && (
                <span className="pointer-events-none absolute top-1/2 left-full z-50 ml-3 -translate-y-1/2 rounded-lg bg-fg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap text-on-dark opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100" role="tooltip">
                  {label}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function NowFollowing({ p, onOpen }: { p: Peek; onOpen: () => void }) {
  const tl = p.tl;
  if (!tl) return null;
  const s = p.current;
  const [a, b] = tl.teams;
  const [ca, cb] = matchColors(a, b);
  const pa = s ? Math.round(s.pFirst * 100) : 50;
  return (
    <button onClick={onOpen} className="mx-3 block w-[calc(100%-1.5rem)] cursor-pointer rounded-2xl bg-card p-3 text-left neu-sm transition-transform duration-150 hover:-translate-y-0.5">
      <p className="text-[11px] font-semibold tracking-wider text-dim uppercase">Now following</p>
      <p className="mt-1 truncate text-sm font-semibold">{tl.match.title}</p>
      <div className="mt-2 flex items-center justify-between text-xs font-semibold tabular">
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full" style={{ background: ca }} aria-hidden />
          {short(a)} {pa}%
        </span>
        <span className="flex items-center gap-1.5">
          {100 - pa}% {short(b)}
          <span className="h-2 w-2 rounded-full" style={{ background: cb }} aria-hidden />
        </span>
      </div>
      <div className="mt-1.5 flex h-1.5 overflow-hidden rounded-full bg-muted neu-inset">
        <motion.div className="h-full" style={{ background: ca }} initial={false} animate={{ width: `${pa}%` }} transition={{ type: "spring", stiffness: 120, damping: 20 }} />
        <div className="h-full flex-1" style={{ background: cb }} />
      </div>
      <p className="mt-2 text-[11px] text-dim tabular">
        {s ? (s.matchOver ? "Full time" : `${short(s.battingTeam)} ${s.score}/${s.wickets} · ${s.label} ov`) : "Not started"} · {p.alerts.length} ping{p.alerts.length === 1 ? "" : "s"}
      </p>
    </button>
  );
}

export function Sidebar({ p, view, onNavigate, collapsed, onToggle }: { p: Peek; view: View; onNavigate: (v: View) => void; collapsed: boolean; onToggle: () => void }) {
  return (
    <motion.aside
      initial={false}
      animate={{ width: collapsed ? 76 : 264 }}
      transition={{ type: "spring", stiffness: 380, damping: 38 }}
      className="sticky top-0 z-30 hidden h-dvh shrink-0 flex-col border-r border-white/70 bg-card-2/80 backdrop-blur lg:flex"
      aria-label="Sidebar"
    >
      <Brand collapsed={collapsed} />
      <div className="mt-2 flex min-h-0 flex-1 flex-col gap-6 overflow-x-hidden overflow-y-auto pb-3 no-scrollbar">
        <NavList view={view} onNavigate={onNavigate} collapsed={collapsed} />
        {!collapsed && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.1 }}>
            <NowFollowing p={p} onOpen={() => onNavigate("live")} />
          </motion.div>
        )}
      </div>
      <div className="p-3">
        <button onClick={onToggle} className={cn(btn.ghost, "min-h-11 w-full justify-start px-3 text-sm")} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} aria-expanded={!collapsed}>
          {collapsed ? <ChevronsRight className="h-[18px] w-[18px]" aria-hidden /> : <ChevronsLeft className="h-[18px] w-[18px]" aria-hidden />}
          {!collapsed && <span>Collapse</span>}
        </button>
      </div>
    </motion.aside>
  );
}

/** Phones and tablets: the same navigation in a drawer. */
export function MobileNav({ p, open, onClose, view, onNavigate }: { p: Peek; open: boolean; onClose: () => void; view: View; onNavigate: (v: View) => void }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  const go = (v: View) => {
    onNavigate(v);
    onClose();
  };
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
          <button className="absolute inset-0 cursor-default bg-slate-900/25 backdrop-blur-[2px]" onClick={onClose} aria-label="Close menu" tabIndex={-1} />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Menu"
            className="absolute inset-y-0 left-0 flex w-[82%] max-w-xs flex-col bg-card-2 neu"
            initial={{ x: "-100%" }}
            animate={{ x: 0 }}
            exit={{ x: "-100%" }}
            transition={{ type: "spring", stiffness: 380, damping: 38 }}
          >
            <div className="flex items-center justify-between pr-2">
              <Brand collapsed={false} />
              <button onClick={onClose} className={cn(btn.ghost, "h-11 w-11")} aria-label="Close menu">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-2 flex flex-1 flex-col gap-6 overflow-y-auto pb-6">
              <NavList view={view} onNavigate={go} collapsed={false} />
              <NowFollowing p={p} onOpen={() => go("live")} />
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Sticky header: where you are + replay controls, on every view. */
export function TopBar({ p, view, onMenu }: { p: Peek; view: View; onMenu: () => void }) {
  const done = p.total > 0 && p.cursor >= p.total - 1;
  const pct = p.total ? ((p.cursor + 1) / p.total) * 100 : 0;
  const nav = NAV.find((n) => n.id === view)!;
  return (
    <header className="sticky top-0 z-20 border-b border-white/70 bg-bg/80 backdrop-blur-md">
      <div className="flex min-h-16 items-center gap-2 px-3 sm:gap-3 sm:px-5 lg:px-7">
        <button onClick={onMenu} className={cn(btn.soft, "h-11 w-11 shrink-0 lg:hidden")} aria-label="Open menu">
          <Menu className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-semibold tracking-tight sm:text-base">{nav.label}</p>
          <p className="truncate text-xs text-dim">{p.match.title}</p>
        </div>
        {view !== "library" && view !== "about" && (
          <div className="flex shrink-0 items-center gap-2">
            <div className="hidden items-center gap-2 xl:flex">
              <span className="text-xs text-dim">Speed</span>
              <Segmented size="sm" label="Replay speed" value={p.speedIdx} onChange={p.setSpeedIdx} options={SPEEDS.map((s, i) => ({ value: i, label: s.label }))} />
            </div>
            {/* phones and tablets: no room for the segmented control, so one tap cycles the speed */}
            <button
              onClick={() => p.setSpeedIdx((p.speedIdx + 1) % SPEEDS.length)}
              className={cn(btn.soft, "h-11 min-w-11 px-2.5 text-sm font-semibold tabular xl:hidden")}
              aria-label={`Replay speed ${SPEEDS[p.speedIdx].label}, tap to change`}
              title="Replay speed"
            >
              {SPEEDS[p.speedIdx].label}
            </button>
            <button onClick={p.restart} className={cn(btn.ghost, "hidden h-11 w-11 sm:inline-flex")} aria-label="Restart match">
              <RotateCcw className="h-4 w-4" />
            </button>
            <button onClick={p.skipToDrama} disabled={done} className={cn(btn.soft, "h-11 w-11 text-sm md:w-auto md:px-4")} aria-label="Skip to the drama">
              <FastForward className="h-4 w-4" aria-hidden />
              <span className="hidden md:inline">Skip to the drama</span>
            </button>
            <button
              onClick={() => (done ? (p.restart(), p.setPlaying(true)) : p.setPlaying(!p.playing))}
              className={cn(btn.primary, "h-11 min-w-11 px-3 text-sm sm:px-4")}
              aria-label={p.playing ? "Pause replay" : "Play replay"}
            >
              {p.playing ? <Pause className="h-4 w-4" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />}
              <span className="hidden sm:inline">{p.playing ? "Pause" : done ? "Replay" : p.cursor < 0 ? "Start match" : "Resume"}</span>
            </button>
          </div>
        )}
      </div>
      <div className="h-[3px] bg-muted/80" role="progressbar" aria-label="Match progress" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full bg-gradient-to-r from-accent/70 to-accent transition-[width] duration-300 ease-out" style={{ width: `${pct}%` }} />
      </div>
    </header>
  );
}

export function PageTitle({ title, description, right }: { title: string; description?: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold tracking-tight sm:text-[28px]">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-dim">{description}</p>}
      </div>
      {right}
    </div>
  );
}

"use client";

import { AnimatePresence, motion, MotionConfig } from "framer-motion";
import { Eye, X } from "lucide-react";
import { useCallback, useState } from "react";
import { cn } from "@/lib/utils";
import { AboutView } from "./About";
import { LibraryPanel } from "./Library";
import { MobileNav, Sidebar, TopBar, useCollapsed, useView, type View } from "./shell/Shell";
import { btn } from "./ui";
import { usePeek, type Peek } from "./usePeek";
import { AnalyticsView } from "./views/AnalyticsView";
import { LiveView } from "./views/LiveView";

/** When the phone isn't on screen, a ping still reaches you as a corner toast. */
function CornerPing({ p, view, onOpen }: { p: Peek; view: View; onOpen: () => void }) {
  const [dismissed, setDismissed] = useState<string | null>(null);
  const last = p.alerts.at(-1);
  // visible for the next few deliveries after it fired; derived from the replay, no timers
  const show = view !== "live" && last && last.id !== dismissed && p.cursor - last.index < 4;
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          key={last.id}
          role="status"
          initial={{ opacity: 0, y: 24, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 24 }}
          transition={{ type: "spring", stiffness: 380, damping: 32 }}
          className="fixed right-4 bottom-4 z-40 flex w-[min(92vw,380px)] gap-3 rounded-2xl bg-card p-4 neu ring-1 ring-white/80"
        >
          <span className={cn("inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-on-dark", last.level === "look" ? "bg-look" : "bg-watch")}>
            <Eye className="h-4 w-4" strokeWidth={2.5} aria-hidden />
          </span>
          <button onClick={onOpen} className="min-w-0 flex-1 cursor-pointer text-left">
            <span className="block text-sm font-semibold">{last.title}</span>
            <span className="mt-0.5 block text-xs text-dim">{last.body}</span>
          </button>
          <button onClick={() => setDismissed(last.id)} className={cn(btn.ghost, "-mt-1 -mr-1 h-9 w-9 shrink-0")} aria-label="Dismiss">
            <X className="h-4 w-4" />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function PeekApp() {
  const p = usePeek();
  const [view, go] = useView();
  const [collapsed, setCollapsed] = useCollapsed();
  const [menu, setMenu] = useState(false);
  const closeMenu = useCallback(() => setMenu(false), []);

  const explain = (i: number) => {
    go("live");
    p.explainAt(i);
  };
  const pick = async (id: string) => {
    const ok = await p.chooseMatch(id);
    if (ok) go("live");
    return ok;
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex min-h-dvh">
        <Sidebar p={p} view={view} onNavigate={go} collapsed={collapsed} onToggle={() => setCollapsed(!collapsed)} />

        <div className="flex min-w-0 flex-1 flex-col">
          <TopBar p={p} view={view} onMenu={() => setMenu(true)} />
          <main className="@container flex-1 px-4 py-5 sm:px-5 lg:px-7 lg:py-7">
            <div className="mx-auto max-w-[1400px]">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div key={view} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.2, ease: "easeOut" }}>
                  {view === "live" && <LiveView p={p} onBrowse={() => go("library")} />}
                  {view === "analytics" && <AnalyticsView key={p.matchId} p={p} onExplain={explain} />}
                  {view === "library" && <LibraryPanel onPick={pick} loadingId={p.loadingMatch} currentId={p.matchId} />}
                  {view === "about" && <AboutView />}
                </motion.div>
              </AnimatePresence>
              <footer className="mt-8 border-t border-line/60 pt-4 pb-2 text-xs text-dim">
                Built for fans who have lives. Match data: Cricsheet (ODC-BY). AI: Groq. Win probability: Peek&apos;s own model.
              </footer>
            </div>
          </main>
        </div>

        <MobileNav p={p} open={menu} onClose={closeMenu} view={view} onNavigate={go} />
        <CornerPing p={p} view={view} onOpen={() => go("live")} />
      </div>
    </MotionConfig>
  );
}

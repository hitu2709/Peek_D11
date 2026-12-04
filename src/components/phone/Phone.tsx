"use client";

import { AnimatePresence, motion } from "framer-motion";
import { BatteryFull, Eye, Signal, Wifi } from "lucide-react";
import { useState } from "react";
import { clockAt, type Peek } from "../usePeek";
import { AppHome } from "./AppHome";
import { LockScreen } from "./LockScreen";
import { CatchupSheet, ExplainSheet, SettingsSheet, ShareCardSheet } from "./Sheets";

function StatusBar({ time }: { time: string }) {
  return (
    <div className="hidden h-11 shrink-0 items-center justify-between px-7 pt-1 text-[13px] font-semibold tabular lg:flex" aria-hidden>
      <span>{time}</span>
      <span className="flex items-center gap-1.5">
        <Signal className="h-3.5 w-3.5" />
        <Wifi className="h-3.5 w-3.5" />
        <BatteryFull className="h-4 w-4" />
      </span>
    </div>
  );
}

/** On large screens: a phone mockup. On phones: the app itself, full screen. */
export function Phone({ p }: { p: Peek }) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [cardOpen, setCardOpen] = useState(false);
  const locked = p.away !== null;
  const t = p.toast;
  return (
    <div className="relative mx-auto w-full lg:w-[390px]">
      <div className="relative flex min-h-[calc(100dvh-4.25rem)] flex-col bg-bg lg:h-[800px] lg:min-h-0 lg:overflow-hidden lg:rounded-[3.2rem] lg:shadow-[0_30px_70px_-28px_rgb(15_23_42/0.5),-10px_-10px_30px_rgb(255_255_255/0.9)] lg:ring-[10px] lg:ring-slate-800">
        <div className="pointer-events-none absolute top-2.5 left-1/2 z-40 hidden h-7 w-28 -translate-x-1/2 rounded-full bg-black lg:block" aria-hidden />
        <StatusBar time={clockAt(p.current ?? undefined)} />

        <div className="relative flex min-h-0 flex-1 flex-col">
          <AnimatePresence mode="wait" initial={false}>
            {locked ? (
              <motion.div key="lock" className="no-scrollbar flex min-h-0 flex-1 flex-col overflow-y-auto" initial={{ opacity: 0, scale: 1.03 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, y: -40 }} transition={{ duration: 0.25 }}>
                <LockScreen p={p} />
              </motion.div>
            ) : (
              <motion.div key="home" className="no-scrollbar min-h-0 flex-1 overflow-y-auto" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
                <AppHome p={p} onSettings={() => setSettingsOpen(true)} onShareCard={() => setCardOpen(true)} />
              </motion.div>
            )}
          </AnimatePresence>

          {/* in-app banner when a ping arrives while the app is open */}
          <AnimatePresence>
            {t && !locked && (
              <motion.button
                key={t.id}
                onClick={p.dismissToast}
                initial={{ y: -90, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: -90, opacity: 0 }}
                transition={{ type: "spring", stiffness: 400, damping: 32 }}
                className="fixed inset-x-3 top-20 z-40 flex cursor-pointer gap-3 rounded-2xl bg-card/95 p-3 text-left shadow-[0_12px_30px_-12px_rgb(15_23_42/0.35)] ring-1 ring-white/80 backdrop-blur lg:absolute lg:top-1"
                role="status"
              >
                <span className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${t.level === "look" ? "bg-look" : "bg-watch"} text-on-dark`}>
                  <Eye className="h-4 w-4" strokeWidth={3} aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-bold">{t.title}</span>
                  <span className="block text-xs text-fg/80">{t.body}</span>
                </span>
              </motion.button>
            )}
          </AnimatePresence>

          <CatchupSheet p={p} onShareCard={() => setCardOpen(true)} />
          <ShareCardSheet p={p} open={cardOpen} onClose={() => setCardOpen(false)} />
          <ExplainSheet p={p} />
          <SettingsSheet p={p} open={settingsOpen} onClose={() => setSettingsOpen(false)} />
        </div>
        <div className="mx-auto mb-2 hidden h-1.5 w-32 shrink-0 rounded-full bg-fg/30 lg:block" aria-hidden />
      </div>
    </div>
  );
}

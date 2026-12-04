"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Download, Image as ImageIcon, Loader2, Share2, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { short } from "@/lib/rules";
import type { Peek } from "../usePeek";
import { AiBadge, levelOf, Segmented, Toggle } from "../ui";

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-30 flex items-end lg:absolute" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
          <button className="absolute inset-0 cursor-default bg-slate-900/30 backdrop-blur-[2px]" onClick={onClose} aria-label="Close" tabIndex={-1} />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className="relative max-h-[88%] w-full overflow-y-auto rounded-t-3xl bg-card px-5 pt-3 pb-6 shadow-[0_-12px_40px_-12px_rgb(15_23_42/0.3)] ring-1 ring-white/80"
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", stiffness: 340, damping: 34 }}
          >
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-line" aria-hidden />
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-xl font-bold tracking-wide">{title}</h2>
              <button onClick={onClose} className="-mr-2 inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-dim hover:bg-muted hover:text-fg" aria-label="Close">
                <X className="h-5 w-5" />
              </button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function CatchupSheet({ p, onShareCard }: { p: Peek; onShareCard: () => void }) {
  const c = p.catchup;
  const diff = c ? c.winNow - c.winBefore : 0;
  return (
    <Sheet open={!!c} onClose={p.closeCatchup} title="While you were away">
      {c && (
        <div>
          <div className="flex items-center gap-2 text-xs text-dim">
            <span>~{c.minutes} min of match time</span>
            <span aria-hidden>·</span>
            <span>{c.to - c.from} deliveries</span>
            <span className="ml-auto">{c.loading ? <Loader2 className="h-4 w-4 animate-spin text-ai" aria-label="Writing your catch-up" /> : <AiBadge ai={c.ai} />}</span>
          </div>
          <p className={`mt-3 font-display text-2xl leading-tight font-bold ${c.loading ? "opacity-60" : ""}`}>{c.headline}</p>
          <ul className={`mt-3 space-y-2 ${c.loading ? "opacity-60" : ""}`}>
            {c.story.map((line, i) => (
              <li key={i} className="flex gap-2.5 text-[15px] leading-relaxed text-fg/90">
                <span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" aria-hidden />
                {line}
              </li>
            ))}
          </ul>
          <div className="mt-4 grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-2xl bg-card-2 p-3 text-center tabular neu-inset">
            <div>
              <div className="text-[11px] text-dim">Our chances then</div>
              <div className="font-display text-2xl font-bold">{c.winBefore}%</div>
            </div>
            <ArrowRight className="h-5 w-5 text-dim" aria-hidden />
            <div>
              <div className="text-[11px] text-dim">Now</div>
              <div className={`font-display text-2xl font-bold ${diff > 4 ? "text-accent" : diff < -4 ? "text-look" : ""}`}>{c.winNow}%</div>
            </div>
          </div>
          {c.watchNext && (
            <p className="mt-3 rounded-2xl bg-ai/10 px-3 py-2.5 text-sm text-fg/90 ring-1 ring-ai/20">
              <span className="font-semibold text-ai">Watch next: </span>
              {c.watchNext}
            </p>
          )}
          <div className="mt-5 grid grid-cols-[auto_1fr] gap-2">
            <button
              onClick={() => {
                p.closeCatchup();
                onShareCard();
              }}
              className="inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-2xl bg-card px-4 text-sm font-semibold neu-sm active:scale-[0.98]"
              aria-label="Share my match card"
            >
              <ImageIcon className="h-4 w-4" aria-hidden /> Card
            </button>
            <button onClick={p.closeCatchup} className="inline-flex min-h-12 cursor-pointer items-center justify-center rounded-2xl bg-fg font-bold text-on-dark active:scale-[0.98]">
              Got it
            </button>
          </div>
        </div>
      )}
    </Sheet>
  );
}

export function ExplainSheet({ p }: { p: Peek }) {
  const e = p.explain;
  const s = e && p.tl ? p.tl.snapshots[e.index] : null;
  return (
    <Sheet open={!!e} onClose={p.closeExplain} title={s ? `Why ${s.tension}? (${short(s.battingTeam)} ${s.label})` : "Why?"}>
      {e && s && (
        <div>
          <div className="flex items-center gap-2">
            <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${levelOf(s.tension).bg} ${levelOf(s.tension).text}`}>{levelOf(s.tension).label}</span>
            <span className="text-xs text-dim">
              {s.score}/{s.wickets}
              {s.runsNeeded != null && !s.matchOver ? ` · need ${s.runsNeeded} off ${s.ballsLeft}` : ""}
            </span>
            <span className="ml-auto">{e.loading ? <Loader2 className="h-4 w-4 animate-spin text-ai" aria-label="Thinking" /> : <AiBadge ai={e.ai} />}</span>
          </div>
          <p className={`mt-3 text-[15px] leading-relaxed ${e.loading ? "opacity-60" : ""}`}>{e.text}</p>
          <p className="mt-4 text-xs text-dim">
            Tension = how much the next ball can swing the result, from a model trained on 2,190 real T20 matches. The AI only explains the numbers; it never makes them up.
          </p>
        </div>
      )}
    </Sheet>
  );
}

export function SettingsSheet({ p, open, onClose }: { p: Peek; open: boolean; onClose: () => void }) {
  const teams = p.tl?.teams ?? ["", ""];
  const set = p.setSettings;
  return (
    <Sheet open={open} onClose={onClose} title="Settings">
      <div className="space-y-5">
        <div>
          <p className="mb-2 text-sm font-semibold">Who are you supporting?</p>
          <Segmented label="Your team" value={p.settings.side} onChange={(v) => set((s) => ({ ...s, side: v }))} options={teams.map((t) => ({ value: t, label: t }))} size="sm" />
          <p className="mt-1.5 text-xs text-dim">Every ping is written from your side: “we need 12”, not “CSK need 12”.</p>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <p className="mb-2 text-sm font-semibold">Tone</p>
            <Segmented label="Tone" value={p.settings.tone} onChange={(v) => set((s) => ({ ...s, tone: v }))} options={[{ value: "hype", label: "Hype" }, { value: "calm", label: "Calm" }]} size="sm" />
          </div>
          <div>
            <p className="mb-2 text-sm font-semibold">Language</p>
            <Segmented label="Language" value={p.settings.lang} onChange={(v) => set((s) => ({ ...s, lang: v }))} options={[{ value: "english", label: "English" }, { value: "hinglish", label: "Hinglish" }]} size="sm" />
          </div>
        </div>
        <div className="divide-y divide-line/60 border-y border-line/60">
          <Toggle checked={p.settings.meetingMode} onChange={(v) => set((s) => ({ ...s, meetingMode: v }))} label="In a meeting" hint="Only LOOK NOW moments get through" />
          <Toggle checked={p.smartAlerts} onChange={p.setSmartAlerts} label="Smart tension alerts" hint="Ping me when tension crosses 70, even without a rule" />
          <Toggle checked={p.realNotifs} onChange={p.enableRealNotifs} label="Real notifications" hint="Also notify this device through your browser" />
        </div>
      </div>
    </Sheet>
  );
}

/** "Peek watched it for me" image, rendered on the server from match data, ready for WhatsApp status. */
export function ShareCardSheet({ p, open, onClose }: { p: Peek; open: boolean; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState<string | null>(null);
  const url = p.cardUrl;
  const file = `peek-${p.matchId}.png`;

  async function share() {
    if (!url) return;
    setBusy(true);
    try {
      const blob = await (await fetch(url)).blob();
      const f = new File([blob], file, { type: "image/png" });
      if (navigator.canShare?.({ files: [f] })) await navigator.share({ files: [f], title: "Peek watched it for me", text: "I didn't watch the match. Peek told me exactly when to look." });
      else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = file;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      }
    } catch {
      /* dismissed */
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title="Your match card">
      {url ? (
        <div>
          <div className="relative mx-auto aspect-[4/5] w-full max-w-[300px] overflow-hidden rounded-2xl bg-card-2 neu-inset">
            {loaded !== url && <Loader2 className="absolute inset-0 m-auto h-6 w-6 animate-spin text-dim" aria-label="Drawing your card" />}
            {/* eslint-disable-next-line @next/next/no-img-element -- dynamic server-rendered PNG, next/image adds nothing here */}
            <img src={url} alt="Share card: balls Peek watched for you, pings and the tension curve" className="h-full w-full object-cover" onLoad={() => setLoaded(url)} />
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <a href={url} download={file} className="inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-2xl bg-card text-sm font-semibold neu-sm active:scale-[0.98]">
              <Download className="h-4 w-4" aria-hidden /> Save
            </a>
            <button onClick={share} disabled={busy} className="inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-2xl bg-accent font-bold text-on-dark active:scale-[0.98] disabled:opacity-60">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Share2 className="h-4 w-4" aria-hidden />} Share
            </button>
          </div>
          <p className="mt-3 text-center text-xs text-dim">Every number on the card comes from the match data, never from the AI.</p>
        </div>
      ) : (
        <p className="text-sm text-dim">Start the match first, then come back for your card.</p>
      )}
    </Sheet>
  );
}

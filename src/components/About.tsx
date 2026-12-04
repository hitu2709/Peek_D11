"use client";

import { BellRing, Brain, Calculator, MessageSquareText } from "lucide-react";
import { MODEL_INFO } from "@/lib/model";
import { PageTitle } from "./shell/Shell";
import { Card } from "./ui";

const FEATURES = [
  { icon: MessageSquareText, t: "Say it your way", d: "“Dhoni aaye toh batana”, “ping me if we need under 20 off 2”. AI (Groq) turns it into a precise rule, grounded in the real squads, and shows you how it read it." },
  { icon: Calculator, t: "Real maths, not vibes", d: "A model trained on real matches computes win probability and tension for every ball. It's deterministic, so it never hallucinates a number." },
  { icon: BellRing, t: "Pinged only when it matters", d: "Rules plus smart tension alerts, with anti-spam and an “In a meeting” mode. AI writes each ping from your side, in English or Hinglish." },
  { icon: Brain, t: "Catch-up and “why?”", d: "Unlock and get a story of only what you missed, scaled to how long you were away. Tap any moment to ask why it was tense." },
];

export function AboutView() {
  const m = MODEL_INFO;
  return (
    <div className="space-y-5">
      <PageTitle title="How Peek works" description="You don't need more updates. You need the right one." />

      <Card className="p-6 sm:p-7">
        <p className="text-xs font-semibold tracking-[0.16em] text-accent uppercase">Why Peek exists</p>
        <p className="mt-2 max-w-3xl text-[15px] leading-relaxed text-fg/85">
          Most fans can&apos;t watch every ball. IPL starts at 7:30 PM, right in the commute, dinner and family time. Score apps either buzz for every boundary (so you mute
          them) or stay silent (so you open the app 40 times and still miss the finish). Peek watches the match for you and taps you on the shoulder only when it&apos;s worth
          looking. When you come back, it tells you the story of what you missed.
        </p>
      </Card>

      <div className="grid gap-4 @3xl:grid-cols-2 @6xl:grid-cols-4">
        {FEATURES.map(({ icon: Icon, t, d }, i) => (
          <Card key={t} className="p-5" delay={0.05 + i * 0.05}>
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-card-2 neu-inset">
              <Icon className="h-5 w-5 text-accent" aria-hidden />
            </span>
            <p className="mt-3 font-semibold">{t}</p>
            <p className="mt-1 text-sm leading-relaxed text-dim">{d}</p>
          </Card>
        ))}
      </div>

      <div className="grid gap-5 @4xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <Card className="p-6" delay={0.2}>
          <h2 className="text-lg font-semibold tracking-tight">The model</h2>
          <p className="mt-2 text-sm leading-relaxed text-fg/85">
            Learned from <b>{m.matches.toLocaleString()}</b> real T20 matches (<b>{m.balls.toLocaleString()}</b> deliveries: IPL and men&apos;s T20Is). For each ball it learns
            the odds of a dot, 1, 2, 3, 4, 6, wicket or extra given the phase, wickets lost and required rate. Dynamic programming then plays out every possible future to get
            exact win probability, followed by a calibration layer. It handles DLS-reduced chases and last-ball finishes.
          </p>
          <div className="mt-4 grid grid-cols-3 gap-3 text-center tabular">
            {[
              [`${(m.chaseAccuracy * 100).toFixed(1)}%`, "chase accuracy"],
              [m.chaseLogLoss.toFixed(3), "log loss"],
              [m.heldOutStates.toLocaleString(), "held-out balls"],
            ].map(([v, l]) => (
              <div key={l} className="rounded-xl bg-card-2 p-3 neu-inset">
                <div className="font-display text-2xl font-bold">{v}</div>
                <div className="text-[11px] text-dim">{l}</div>
              </div>
            ))}
          </div>
          <p className="mt-2 text-xs text-dim">Measured on 20% of matches never seen in training.</p>
          <p className="mt-3 text-sm text-fg/85">
            <b>Tension</b> = leverage: the expected swing in win probability from the very next ball. It is high when one ball can change everything, whoever is ahead.
          </p>
        </Card>

        <Card className="p-6" delay={0.25}>
          <h2 className="text-lg font-semibold tracking-tight">Honest notes</h2>
          <ul className="mt-3 space-y-3 text-sm text-dim">
            <li className="flex gap-2.5">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" aria-hidden />
              Peek replays real matches ball by ball: 3 hand-picked thrillers plus a searchable library of 4,810 IPL and men&apos;s T20I matches. The engine only needs a
              ball-by-ball feed to run live.
            </li>
            <li className="flex gap-2.5">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" aria-hidden />
              If the AI is unavailable, Peek falls back to an offline rule parser and templates, so it never breaks.
            </li>
            <li className="flex gap-2.5">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" aria-hidden />
              Every number (scores, win chance, tension) comes from match data and the model. The AI writes words around them, never the numbers.
            </li>
            <li className="flex gap-2.5">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" aria-hidden />
              Match data: Cricsheet (cricsheet.org), used under the Open Data Commons Attribution License.
            </li>
          </ul>
        </Card>
      </div>
    </div>
  );
}

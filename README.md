# Peek

**Know exactly when to look.** Peek follows a cricket match for you while you get on with your evening, and pings you only when it's worth looking up. When you come back, it tells you what you missed.

**Live demo: [peek-cricket.vercel.app](https://peek-cricket.vercel.app)**. Pick a match, tell Peek when to ping you, lock the phone, then tap "I'm back".

![Lock screen with Peek pings during the IPL 2023 final](docs/screenshots/pings.png)

## The problem

IPL games start at 7:30 PM, right in the middle of the commute, dinner and family time. Most fans can't watch every ball, so they follow on a score app, and those apps fail in one of two ways:

- **Too many alerts.** Every boundary and wicket buzzes, so fans mute the app and miss the finish anyway.
- **Too few alerts.** Fans keep reopening the app to check the score and still miss the moment the game turned.

Existing apps alert on events, such as a wicket or a fifty. None of them can tell you that the next over decides the game.

## What Peek does

| | |
|---|---|
| **Alerts in your own words** | Type when you want to be pinged in English or Hinglish: "Dhoni aaye toh batana" or "ping me if we need under 20 off 2 overs". The AI turns it into a precise rule, checked against the real squads, and shows you how it read it. |
| **A tension score for every ball** | A model trained on real T20 matches gives the win probability after every ball. It also gives a 0-100 tension score: how much the very next ball can swing the result. |
| **Pings only when it matters** | Peek pings you when your rules fire or tension spikes. A cooldown stops a collapse from buzzing four times in a row. A meeting mode lets only the urgent pings through. Each ping is written from your team's side. |
| **A catch-up when you're back** | Tap "I'm back" for a short story of only what you missed, scaled to how long you were away. |
| **Ask why** | Tap any point on the tension curve to ask why that moment was tense. |
| **Analytics** | Win probability with wickets marked, runs per over, cumulative runs against the target, the tension curve, how the runs came, and the biggest swings. The charts only show balls already played, so nothing is spoiled. |
| **4,810 real matches** | Three hand-picked thrillers, plus every IPL season and men's T20 international from 2005 to 2026, searchable by team, season or venue. They replay ball by ball as if live. |

<table>
  <tr>
    <td><img src="docs/screenshots/rules.png" alt="Alert rules written in plain language" /></td>
    <td><img src="docs/screenshots/catchup.png" alt="Catch-up after being away" /></td>
  </tr>
  <tr>
    <td align="center">Rules in your own words</td>
    <td align="center">The catch-up after you've been away</td>
  </tr>
</table>

![Analytics dashboard](docs/screenshots/analytics.png)

## How it works

```
Cricsheet ball-by-ball data
        │
        ▼
Peek's model (trained offline, runs in the browser)
  win probability + tension for every ball
        │
        ▼
Alert engine  ◄── your rules (parsed by the AI)
  rules, tension spikes, cooldown, meeting mode
        │
        ▼
AI (Groq, openai/gpt-oss-120b) writes the words:
  ping text, catch-up story, "why?" explanations
        │
        ▼
Fact checks in code, then shown to you
```

### The model

- **Training data:** 2,190 real T20 matches (418,322 deliveries) from IPL and men's T20Is between established teams.
- **Ball outcomes:** for each ball, the model estimates the chances of a dot, 1, 2, 3, 4, 6, wicket or extra. These depend on the stage of the innings, wickets lost and, in a chase, the required run rate.
- **Win probability:** dynamic programming plays out every possible future ball to get the exact win probability. A calibration step then corrects it against real results. It handles rain-shortened (DLS) chases and last-ball finishes.
- **Tension:** how much the very next ball is expected to change the win probability. It is high when one ball can change everything, whoever is ahead.
- **Accuracy:** measured on 20% of matches the model never saw in training. In a chase it picks the eventual winner 79.1% of the time across 51,049 held-out balls, with a log loss of 0.408 and a Brier score of 0.136.

### Keeping the AI honest

Every number Peek shows comes from match data or the model. The AI only writes the words around those numbers, and code checks what it writes before you see it:

- **Facts only:** the AI gets a short summary of facts computed in code: the scores, the first-innings total, a DLS-revised target marked as such, and the exact last ball.
- **No invented collapses:** if it says a team was "bowled out" when the data says otherwise, Peek asks once more. If the answer is still wrong, Peek uses its built-in text instead.
- **Correct counts:** every count of fours or sixes, including "five sixes in a row", is checked against the real counts. A wrong number is removed.
- **Correct finishing shot:** a headline that credits the win to the wrong shot is replaced with the official result.
- **Works without AI:** if the AI is down or no API key is set, Peek uses a built-in rule parser and pre-written messages, so the app keeps working.

## Tech stack

- **Framework:** Next.js 16 (App Router), React 19, TypeScript
- **UI:** Tailwind CSS 4, Framer Motion, lucide icons
- **Charts:** Recharts, using the shadcn chart pattern
- **AI:** Groq (`openai/gpt-oss-120b`), called only from the server, with zod checking the shape of every response
- **Data and model:** Python using only the standard library, run offline to build the model and the match library

## Run it locally

You need Node.js 20 or later.

```bash
git clone https://github.com/hitu2709/Peek_D11.git
cd Peek_D11
npm install
cp .env.example .env.local   # then add your Groq key
npm run dev
```

Open http://localhost:3000. Get a free Groq API key at [console.groq.com](https://console.groq.com). Without a key, Peek still runs on its built-in rule parser and pre-written messages.

| Variable | Required | Purpose |
|---|---|---|
| `GROQ_API_KEY` | No (needed for AI text) | Server-side Groq key. Never sent to the browser. |
| `GROQ_MODEL` | No | Defaults to `openai/gpt-oss-120b` |

### Rebuilding the data (optional)

The trained model and the match library are already in the repo. To rebuild them, download the IPL and T20I JSON zips from [cricsheet.org/downloads](https://cricsheet.org/downloads/), unzip them into `data-raw/ipl` and `data-raw/t20i`, then run:

```bash
python -I scripts/build_data.py data-raw      # trains the model, exports the featured matches
python -I scripts/build_library.py data-raw   # exports the 4,810-match library
```

## Project layout

```
src/
  app/api/          AI routes: parse-rule, alert, catchup, explain
  lib/model.ts      win probability + tension (mirrors the Python training script)
  lib/engine.ts     turns a match into a snapshot for every ball
  lib/alerts.ts     rules, tension alerts, cooldown, meeting mode
  lib/story.ts      fact summaries for the AI + built-in fallback text
  lib/factcheck.ts  checks the AI's boundary counts against the data
  components/       app shell, phone mock-up, charts, views
scripts/            Python data pipeline + dev test scripts
public/library/     the 4,810-match library (searchable index + one file per match)
```

## Future scope

- **Live matches:** today Peek replays recorded matches ball by ball, as if live. The next step is to plug in a live ball-by-ball score feed, so the same rules, tension pings, catch-ups and analytics work during real matches as they happen.

## Credits

Match data comes from [Cricsheet](https://cricsheet.org), used under the [Open Data Commons Attribution License](https://opendatacommons.org/licenses/by/1-0/). AI text is generated by Groq. Win probability comes from Peek's own model.

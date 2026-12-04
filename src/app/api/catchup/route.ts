import { z } from "zod";
import { countRules, stripWrongCounts, wrongCounts, type CountRules } from "@/lib/factcheck";
import { aiConfigured, askJSON, json, rateLimited } from "@/lib/groq";

const body = z.object({
  digest: z.record(z.string(), z.unknown()),
  fanSupports: z.string().max(60),
  style: z.string().max(300),
});

/** Trim an over-long line at a sentence or word boundary instead of failing the whole catch-up. */
const clip = (max: number) => (t: string) => {
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const stop = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "));
  return stop > max * 0.5 ? cut.slice(0, stop + 1) : cut.slice(0, cut.lastIndexOf(" ")).replace(/[,;:\s]+$/, "") + "...";
};

const out = z.object({
  headline: z.string().min(1).transform(clip(90)),
  story: z.array(z.string().min(1).transform(clip(260))).min(1).max(6),
  watchNext: z.string().transform(clip(200)).nullable().optional(),
});

const SYSTEM = `A cricket fan just came back after being away from a live T20 match. Write their catch-up.
Use ONLY the facts in the digest; never invent anything: no partnerships, totals, player roles or numbers that are not written there. Write from the fan's side ("we/us" = fanSupports).
digest.before is the score when the fan LEFT; digest.now is the score NOW.
Innings: every event starts with its innings and the batting team, e.g. "1st innings (GT batting)" or "Chase (CSK batting)". A player in a "1st innings" event batted (or bowled) in the first innings, never in the chase, and the other way round.
If digest.inningsChanged, the first innings ended while they were away. Tell it in two parts, in order: first the 1st innings (its key moments, then its final total from digest.firstInnings), then the chase (the target from digest.chaseTarget, its key moments, how it ended). Never put a first-innings moment inside the chase story. "We/us" refers only to fanSupports, whichever innings it is.
First-innings total vs target: digest.firstInnings is the ONLY source for the first innings score; digest.chaseTarget is what the chasing side needs. They can differ (a DLS-revised target after rain): never present the target as the first-innings score.
Say a team was "bowled out" or "all out" only if the digest literally says "all out" for that innings.
Shots: describe each ball exactly as its event text says. FOUR means four runs, SIX means six; never upgrade or swap them. If digest.result is set, digest.finalBall is the ball that ended the match: describe that ball, not an earlier one.
Credit a wicket to a bowler only when the event says "bowler X"; run-outs have no bowler. Use the dismissal exactly as written: "caught and bowled" is not "bowled", "caught" is not "bowled". Don't call a total big or small; let the target and the win chance speak.
Any count of fours, sixes or boundaries (including "N in a row") must be copied from digest.boundaryFacts; if a count is not written there, don't give one.
Never mention partnerships or run-rate numbers; only name players and scores that appear in the digest.
digest.events lists the key moments in the order they happened (oldest first): keep that order, never say something happened "after" a moment that came before it.
Scale the length to the time away: under 10 minutes -> 1-2 story lines; 10-30 minutes -> 3 lines; longer -> 4-5 lines.
Tell it as a story, not a scorecard: what changed, the turning point, who is under pressure now. Mention the fan's win chance change if it moved by 10+ points.
headline: max 60 characters, the single most important thing that happened. If the match is over, the headline must not credit the win to any ball except digest.finalBall.
Each story line: one or two sentences, under 220 characters.
If digest.result is set the match is OVER: write in the past tense, lead with the result, and set watchNext to null.
watchNext: one line on what to watch for in the next few balls, naming the batters at the crease and the bowler from the digest.
Do not use emoji.
Return JSON: {"headline": "...", "story": ["...", "..."], "watchNext": "..." | null}`;

type Catchup = z.infer<typeof out>;
const allText = (r: Catchup) => [r.headline, ...r.story, r.watchNext ?? ""].join(" ");

/** Boundary counts the digest does not support ("four consecutive sixes" when there were five). */
const miscounts = (r: Catchup, rules: CountRules) => wrongCounts(allText(r), rules);

/** The model sometimes invents an all-out; reject that so we retry or fall back to the template. */
function contradicts(res: Catchup, digest: Record<string, unknown>) {
  const text = [res.headline, ...res.story, res.watchNext ?? ""].join(" ").toLowerCase().replace(/not all[ -]out/g, "");
  const allOutInDigest = JSON.stringify(digest).toLowerCase().includes("(all out)");
  return !allOutInDigest && /\b(bowled out|all[ -]out)\b/.test(text);
}

/**
 * The model likes to give the win to the most dramatic ball ("Jadeja's six clinches it") even when a
 * later ball finished it. If a finished match's headline names the wrong shot, use the result instead.
 */
function honestHeadline(headline: string, digest: Record<string, unknown>) {
  const { result, finalBall } = digest;
  if (typeof result !== "string" || typeof finalBall !== "string") return headline;
  const shot = /\b(FOUR|SIX)\b/.exec(finalBall)?.[1]?.toLowerCase();
  const h = headline.toLowerCase();
  const names = (w: string) => new RegExp(`\\b${w}\\b`).test(h);
  const wrong = shot ? names(shot === "four" ? "six" : "four") && !names(shot) : names("six") || names("four");
  return wrong ? clip(90)(result) : headline;
}

export async function POST(req: Request) {
  if (rateLimited(req)) return json({ error: "Too many requests" }, 429);
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "Bad request" }, 400);
  if (!aiConfigured()) return json({ error: "AI not configured" }, 503);
  const { digest, fanSupports, style } = parsed.data;
  try {
    const prompt = SYSTEM + `\nStyle: ${style}`;
    const rules = countRules(digest.boundaryFacts);
    const flawed = (r: Catchup) => contradicts(r, digest) || miscounts(r, rules).length > 0;
    let res = await askJSON(prompt, { fanSupports, digest }, out, 500, 0.4);
    if (flawed(res)) {
      console.warn("catchup retry:", contradicts(res, digest) ? "invented all out" : `miscount ${miscounts(res, rules).join("; ")}`);
      res = await askJSON(prompt, { fanSupports, digest }, out, 500, 0.2);
    }
    if (contradicts(res, digest)) throw new Error("catch-up contradicted the digest");
    // a count still wrong after the retry loses its number; the rest of the sentence is fine
    const fix = (t: string) => stripWrongCounts(t, rules);
    return json({
      headline: honestHeadline(fix(res.headline), digest),
      story: res.story.map(fix),
      watchNext: res.watchNext ? fix(res.watchNext) : (res.watchNext ?? null),
    });
  } catch (e) {
    console.error("catchup failed", e instanceof Error ? e.message : e);
    return json({ error: "AI unavailable" }, 502);
  }
}

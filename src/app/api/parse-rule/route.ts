import { z } from "zod";
import { aiConfigured, askJSON, json, rateLimited } from "@/lib/groq";
import { playerHints } from "@/lib/players";
import { parsedRuleSchema } from "@/lib/rules";

const body = z.object({
  text: z.string().min(2).max(200),
  teams: z.tuple([z.string().max(60), z.string().max(60)]),
  side: z.string().max(60),
  squads: z.record(z.string().max(60), z.array(z.string().max(60)).max(20)),
});

const SYSTEM = `You convert a cricket fan's alert request into a structured trigger for a T20 match notification engine.
The fan may write in English, Hindi or Hinglish (Roman script), with slang (e.g. "aaye toh batana" = tell me when he comes, "thala" = MS Dhoni, "chakka" = six, "kaante ki takkar" = close contest).

Return ONLY a JSON object:
{"ok": true, "summary": "<short plain-English reading, max 12 words>", "once": <bool>, "trigger": <TRIGGER>}
or {"ok": false, "reason": "<why, and an example the fan could type instead>"} if it is not about following this match.

TRIGGER is exactly one of:
1. {"type":"situation","innings":2|1|null,"conditions":[{"metric":M,"op":"<="|">="|"<"|">"|"==","value":number}, ...]}  (all conditions must hold)
   M is one of: runs_needed, balls_left, wickets_lost, wickets_in_hand, required_rate, current_rate, score, over, my_win_prob (0-100, the fan's team), tension (0-100)
   Convert overs to balls (3 overs = 18 balls). runs_needed only exists in the chase, so set innings 2 when you use it.
2. {"type":"event","event":E,"side":"mine"|"opponent"|"any","player":"<exact name from squads>"|null}
   E is one of: wicket, four, six, boundary, fifty, hundred, batter_in, bowler_on, innings_break, match_end
   side = whose batting/bowling it is about: "mine" = the fan's team, "opponent" = the other team.
   For wicket/four/six/boundary/fifty/hundred/batter_in, side refers to the batting team. For bowler_on it refers to the bowling team.
   player MUST be copied exactly from the squads list, or null. Squad names are "initials + surname" (e.g. "RK Singh" is Rinku Singh, "MS Dhoni" is Dhoni/Mahi/Thala).
   playerHints maps words in the fan's text to exact squad names: always trust it. Never refuse because a first name or nickname differs from the squad spelling.
3. {"type":"tension","min":number}  for vague asks like "if it gets close", "only if it's exciting", "worth watching". Use 65 for "close/exciting", 75 for "only a real thriller / last-ball stuff".

once: true if it should notify a single time (situations, a player walking in, result), false for repeating events (every wicket, every six).
Prefer the simplest trigger that matches the intent.`;

export async function POST(req: Request) {
  if (rateLimited(req)) return json({ error: "Too many requests" }, 429);
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "Bad request" }, 400);
  if (!aiConfigured()) return json({ error: "AI not configured" }, 503);
  const { text, teams, side, squads } = parsed.data;
  try {
    const out = await askJSON(
      SYSTEM,
      { fanText: text, playerHints: playerHints(text, squads), fanSupports: side, opponent: teams.find((t) => t !== side), teams, squads },
      parsedRuleSchema,
      350,
      0.1,
    );
    if (!out.ok || !out.trigger) return json({ ok: false, reason: out.reason ?? "I couldn't turn that into an alert." });
    // ground any player name in the real squads
    if (out.trigger.type === "event" && out.trigger.player) {
      const all = Object.values(squads).flat();
      if (!all.includes(out.trigger.player)) {
        const last = out.trigger.player.toLowerCase().split(" ").pop();
        const hit = all.find((p) => p.toLowerCase().split(" ").pop() === last);
        if (!hit) return json({ ok: false, reason: `${out.trigger.player} isn't in either squad for this match.` });
        out.trigger.player = hit;
      }
    }
    return json({ ok: true, summary: out.summary, once: out.once ?? true, trigger: out.trigger });
  } catch (e) {
    console.error("parse-rule failed", e instanceof Error ? e.message : e);
    return json({ error: "AI unavailable" }, 502);
  }
}

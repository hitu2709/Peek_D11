import { z } from "zod";
import { aiConfigured, askJSON, json, rateLimited } from "@/lib/groq";

const body = z.object({
  facts: z.record(z.string(), z.unknown()),
  recent: z.array(z.string().max(200)).max(12),
  style: z.string().max(300),
});

const out = z.object({ explanation: z.string().min(1).max(420) });

const SYSTEM = `Explain to a cricket fan, in 2-3 short sentences, why this exact moment of a T20 match is as tense (or as calm) as the tension score says.
Tension (0-100) measures how much the next ball can swing the result. Win chance comes from a model trained on 2,190 real T20 matches.
Use ONLY the facts given. Point to the specific equation, the batters and bowler involved, and what one ball could change. Write from the fan's side ("we/us" = fanSupports).
Return JSON: {"explanation": "..."}`;

export async function POST(req: Request) {
  if (rateLimited(req)) return json({ error: "Too many requests" }, 429);
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "Bad request" }, 400);
  if (!aiConfigured()) return json({ error: "AI not configured" }, 503);
  try {
    const res = await askJSON(SYSTEM + `\nStyle: ${parsed.data.style}`, { facts: parsed.data.facts, lastBalls: parsed.data.recent }, out, 250, 0.5);
    return json(res);
  } catch (e) {
    console.error("explain failed", e instanceof Error ? e.message : e);
    return json({ error: "AI unavailable" }, 502);
  }
}

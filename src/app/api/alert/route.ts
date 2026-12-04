import { z } from "zod";
import { aiConfigured, askJSON, json, rateLimited } from "@/lib/groq";

const body = z.object({
  facts: z.record(z.string(), z.unknown()),
  recent: z.array(z.string().max(200)).max(12),
  reasons: z.array(z.string().max(160)).max(6),
  level: z.enum(["watch", "look"]),
  style: z.string().max(300),
});

const out = z.object({ title: z.string().min(1).max(60), body: z.string().min(1).max(220) });

const SYSTEM = `You write a single phone push notification for a cricket fan who is NOT watching the match right now.
Goal: tell them in one glance whether to look now, and why this exact moment matters.
Rules:
- Write from the fan's side (use "we/us" for the team in fanSupports).
- Use ONLY the facts given. Never invent players, scores or events.
- title: max 32 characters, punchy. body: max 150 characters, include the key equation (e.g. "28 off 17") and the single most important reason (who is batting, who is bowling, what just happened).
- level "look" = urgent, say so. level "watch" = a heads-up, no panic.
- No emoji anywhere.
Return JSON: {"title": "...", "body": "..."}`;

export async function POST(req: Request) {
  if (rateLimited(req, 60)) return json({ error: "Too many requests" }, 429);
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "Bad request" }, 400);
  if (!aiConfigured()) return json({ error: "AI not configured" }, 503);
  const { facts, recent, reasons, level, style } = parsed.data;
  try {
    const res = await askJSON(SYSTEM + `\nStyle: ${style}`, { level, whyAlerting: reasons, facts, lastBalls: recent }, out, 200, 0.7);
    return json(res);
  } catch (e) {
    console.error("alert failed", e instanceof Error ? e.message : e);
    return json({ error: "AI unavailable" }, 502);
  }
}

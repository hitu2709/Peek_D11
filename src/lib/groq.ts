/** Server-only helpers for calling Groq. Never import this from a client component. */
import Groq from "groq-sdk";
import type { z } from "zod";

const MODEL = process.env.GROQ_MODEL || "openai/gpt-oss-120b";
// gpt-oss models think before answering: keep that short, hide it, and leave token room for it
const REASONING = /gpt-oss|qwen3/.test(MODEL);
let client: Groq | null = null;

export const aiConfigured = () => Boolean(process.env.GROQ_API_KEY);

function groq() {
  if (!process.env.GROQ_API_KEY) throw new Error("GROQ_API_KEY is not set");
  client ??= new Groq({ apiKey: process.env.GROQ_API_KEY, timeout: 9000, maxRetries: 1 });
  return client;
}

/** Ask the model for a JSON object and validate it. Throws on any failure so callers can fall back. */
export async function askJSON<T>(system: string, user: unknown, schema: z.ZodType<T>, maxTokens = 400, temperature = 0.4): Promise<T> {
  const messages = [
    { role: "system" as const, content: system },
    { role: "user" as const, content: typeof user === "string" ? user : JSON.stringify(user) },
  ];
  let lastErr: unknown;
  // one retry, cooler, because reasoning models occasionally emit malformed JSON
  for (const temp of [temperature, Math.min(temperature, 0.2)]) {
    try {
      const res = await groq().chat.completions.create({
        model: MODEL,
        temperature: temp,
        max_completion_tokens: REASONING ? maxTokens + 700 : maxTokens,
        ...(REASONING ? { reasoning_effort: "low" as const, include_reasoning: false } : {}),
        response_format: { type: "json_object" },
        messages,
      });
      const text = res.choices[0]?.message?.content ?? "";
      return schema.parse(noEmoji(JSON.parse(text)));
    } catch (e) {
      lastErr = e;
      const status = (e as { status?: number }).status;
      if (status === 401) break; // retrying will not help
      if (status === 429) {
        // free tier is per-minute; Groq usually asks for well under a second, so wait once if the ask is short
        const m = /try again in ([\d.]+)(ms|s)/i.exec(e instanceof Error ? e.message : "");
        const waitMs = m ? Number(m[1]) * (m[2].toLowerCase() === "s" ? 1000 : 1) : Infinity;
        if (waitMs > 2000) break;
        await new Promise((r) => setTimeout(r, waitMs + 150));
      }
    }
  }
  throw lastErr;
}

// ---------------------------------------------------------------- tiny per-IP rate limiter (best effort per instance)

const hits = new Map<string, number[]>();
export function rateLimited(req: Request, limit = 40, windowMs = 60_000) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const now = Date.now();
  const list = (hits.get(ip) ?? []).filter((t) => now - t < windowMs);
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
  return list.length > limit;
}

export const json = (data: unknown, status = 200) => Response.json(data, { status });

// Peek's UI uses icons, never emoji: scrub any the model slips into its text.
const EMOJI = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{FE0F}\u{200D}]/gu;
function noEmoji(v: unknown): unknown {
  if (typeof v === "string") return v.replace(EMOJI, "").replace(/\s{2,}/g, " ").trim();
  if (Array.isArray(v)) return v.map(noEmoji);
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, noEmoji(x)]));
  return v;
}

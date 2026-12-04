/**
 * Deterministic checks on AI catch-up text. The model narrates well but can miscount ("four
 * consecutive sixes" when there were five), so every boundary count it writes is checked against
 * the exact counts in the digest (story.ts boundaryFacts).
 */

const WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20,
};
const NUM = `\\d+|${Object.keys(WORDS).join("|")}`;
const STREAK_WORDS = /consecutive|straight|successive|back-to-back/i;

type Kind = "six" | "four" | "boundary";

export interface CountRules {
  /** every count of that kind the digest contains, streaks included */
  any: Record<Kind, Set<number>>;
  /** run lengths only, for claims like "five sixes in a row" */
  streak: Record<Kind, Set<number>>;
}

const kindOf = (noun: string): Kind => (/^(six|max)/i.test(noun) ? "six" : /^four/i.test(noun) ? "four" : "boundary");

/** Reads the counts out of the digest's boundaryFacts lines ("RK Singh (KKR): 6 sixes, 1 four (7 boundaries)"). */
export function countRules(facts: unknown): CountRules {
  const rules: CountRules = {
    any: { six: new Set(), four: new Set(), boundary: new Set() },
    streak: { six: new Set(), four: new Set(), boundary: new Set() },
  };
  if (!Array.isArray(facts)) return rules;
  for (const line of facts) {
    if (typeof line !== "string") continue;
    for (const m of line.matchAll(/(\d+) (sixes|six|fours|four|boundaries|boundary)( in a row)?/g)) {
      const n = Number(m[1]);
      const k = kindOf(m[2]);
      rules.any[k].add(n);
      if (m[3]) {
        rules.streak[k].add(n);
        rules.streak.boundary.add(n);
      }
    }
  }
  return rules;
}

/** "four consecutive sixes", "5 sixes in a row", "three fours", "two massive maximums" */
const CLAIM = new RegExp(
  `\\b(${NUM})\\s+((?:(?:consecutive|straight|successive|back-to-back|massive|huge|big|towering|clean|stunning)\\s+)*)(sixes|fours|boundaries|maximums)\\b(\\s+in\\s+a\\s+row)?`,
  "gi",
);

function isWrong(m: RegExpExecArray, rules: CountRules) {
  const raw = m[1].toLowerCase();
  const n = /^\d+$/.test(raw) ? Number(raw) : WORDS[raw];
  const k = kindOf(m[3]);
  const streak = STREAK_WORDS.test(m[2]) || Boolean(m[4]);
  return !(streak ? rules.streak[k] : rules.any[k]).has(n);
}

/** The count claims in a text that the digest does not support. */
export function wrongCounts(text: string, rules: CountRules): string[] {
  return [...text.matchAll(CLAIM)].filter((m) => isWrong(m, rules)).map((m) => m[0]);
}

/** Last resort: drop an unsupported number but keep the sentence ("four consecutive sixes" -> "consecutive sixes"). */
export function stripWrongCounts(text: string, rules: CountRules): string {
  return text.replace(CLAIM, (...args) => {
    const m = args.slice(0, 5) as unknown as RegExpExecArray;
    const offset = args[5] as number;
    if (!isWrong(m, rules)) return m[0];
    const kept = `${m[2]}${m[3]}${m[4] ?? ""}`;
    const sentenceStart = offset === 0 || /[.!?]\s*$/.test(text.slice(0, offset));
    return sentenceStart ? kept[0].toUpperCase() + kept.slice(1) : kept;
  });
}

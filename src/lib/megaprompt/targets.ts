/** The AI a generated Megaprompt is written for. Stored on the user row. */
export const MEGAPROMPT_TARGETS = ["claude", "chatgpt", "gemini", "other"] as const;

export type MegapromptTarget = (typeof MEGAPROMPT_TARGETS)[number];

export const MEGAPROMPT_TARGET_LABELS: Record<MegapromptTarget, string> = {
  claude: "Claude (Anthropic)",
  chatgpt: "ChatGPT (OpenAI)",
  gemini: "Gemini (Google)",
  other: "Anderes Sprachmodell",
};

export function isMegapromptTarget(value: string): value is MegapromptTarget {
  return MEGAPROMPT_TARGETS.some((target) => target === value);
}

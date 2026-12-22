import { z } from "zod";

const DEFAULT_BASE_URL = "https://api.openai.com/v1";
const DEFAULT_MODEL = "gpt-6-astra";
/** Reasoning models can take well over a minute on a long brief. */
const REQUEST_TIMEOUT_MS = 150_000;
/** Covers reasoning and visible output combined; OpenAI suggests ≥ 25k to start. */
const MAX_OUTPUT_TOKENS = 32_000;

export type LlmErrorCode = "LLM_UNAVAILABLE" | "LLM_TIMEOUT" | "LLM_EMPTY";

export class LlmError extends Error {
  constructor(
    public readonly code: LlmErrorCode,
    message: string
  ) {
    super(message);
    this.name = "LlmError";
  }
}

/** The feature is off unless the operator configured a key. */
export function isMegapromptEnabled(): boolean {
  return Boolean(process.env.OPENAI_API_KEY);
}

const responseSchema = z.object({
  status: z.string().optional(),
  output: z
    .array(
      z.object({
        type: z.string(),
        content: z.array(z.object({ type: z.string(), text: z.string().optional() })).optional(),
      })
    )
    .default([]),
});

/** The REST API has no `output_text` shortcut — that lives in the SDKs. */
function extractText(body: z.infer<typeof responseSchema>): string {
  return body.output
    .filter((item) => item.type === "message")
    .flatMap((item) => item.content ?? [])
    .filter((part) => part.type === "output_text")
    .map((part) => part.text ?? "")
    .join("")
    .trim();
}

/**
 * One call to the OpenAI Responses API via fetch, so no SDK dependency.
 * `store: false` keeps the notes out of OpenAI's conversation storage.
 */
export async function generateText(instructions: string, input: string): Promise<string> {
  const baseUrl = process.env.OPENAI_BASE_URL ?? DEFAULT_BASE_URL;

  let response: Response;
  try {
    response = await fetch(`${baseUrl}/responses`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.OPENAI_API_KEY ?? ""}`,
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL ?? DEFAULT_MODEL,
        instructions,
        input,
        reasoning: { effort: "medium" },
        max_output_tokens: MAX_OUTPUT_TOKENS,
        store: false,
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "TimeoutError") {
      throw new LlmError("LLM_TIMEOUT", "OpenAI did not answer in time");
    }
    throw new LlmError("LLM_UNAVAILABLE", `OpenAI unreachable: ${String(error)}`);
  }

  if (!response.ok) {
    // The body may echo parts of the request, so only the status goes to the log.
    throw new LlmError("LLM_UNAVAILABLE", `OpenAI answered ${response.status}`);
  }

  const parsed = responseSchema.safeParse(await response.json());
  if (!parsed.success) {
    throw new LlmError("LLM_UNAVAILABLE", "Unexpected response shape from OpenAI");
  }

  const text = extractText(parsed.data);
  if (!text) {
    throw new LlmError(
      "LLM_EMPTY",
      `OpenAI returned no text (status ${parsed.data.status ?? "unknown"})`
    );
  }
  return text;
}

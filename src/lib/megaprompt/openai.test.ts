import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { generateText, isMegapromptEnabled, LlmError } from "./openai";

const fetchMock = vi.fn();

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

describe("generateText", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("OPENAI_API_KEY", "sk-test");
    vi.stubEnv("OPENAI_BASE_URL", "http://stub.local/v1");
    fetchMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("joins the output_text parts of message items and skips reasoning items", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        status: "completed",
        output: [
          { type: "reasoning", summary: [] },
          { type: "message", content: [{ type: "output_text", text: "Hallo " }, { type: "output_text", text: "Welt" }] },
        ],
      })
    );

    await expect(generateText("sys", "user")).resolves.toBe("Hallo Welt");
  });

  it("sends instructions, input and the key to the configured endpoint without storing", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ output: [{ type: "message", content: [{ type: "output_text", text: "ok" }] }] })
    );

    await generateText("sys", "user");

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("http://stub.local/v1/responses");
    expect(init.headers.Authorization).toBe("Bearer sk-test");
    const body = JSON.parse(init.body);
    expect(body).toMatchObject({ instructions: "sys", input: "user", store: false });
  });

  it("maps a non-2xx answer to LLM_UNAVAILABLE", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ error: { message: "nope" } }, 401));
    await expect(generateText("s", "u")).rejects.toMatchObject({ code: "LLM_UNAVAILABLE" });
  });

  it("maps a timeout to LLM_TIMEOUT", async () => {
    fetchMock.mockRejectedValue(new DOMException("timed out", "TimeoutError"));
    await expect(generateText("s", "u")).rejects.toMatchObject({ code: "LLM_TIMEOUT" });
  });

  it("maps an incomplete answer without text to LLM_EMPTY", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ status: "incomplete", output: [{ type: "reasoning" }] }));
    const error = await generateText("s", "u").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(LlmError);
    expect(error).toMatchObject({ code: "LLM_EMPTY" });
  });
});

describe("isMegapromptEnabled", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("is off without a key", () => {
    vi.stubEnv("OPENAI_API_KEY", "");
    expect(isMegapromptEnabled()).toBe(false);
  });

  it("is on with a key", () => {
    vi.stubEnv("OPENAI_API_KEY", "sk-test");
    expect(isMegapromptEnabled()).toBe(true);
  });
});

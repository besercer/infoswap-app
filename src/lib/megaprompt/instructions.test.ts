import { describe, it, expect } from "vitest";
import { buildInstructions, buildUserMessage } from "./instructions";

describe("buildInstructions", () => {
  it("names the target AI", () => {
    expect(buildInstructions({ target: "gemini", reasoning: true })).toContain("Gemini (Google)");
  });

  it("asks for a short prompt without step-by-step for reasoning models", () => {
    const text = buildInstructions({ target: "claude", reasoning: true });
    expect(text).toContain("ohne explizite Schritt-für-Schritt-Anweisungen");
    expect(text).not.toContain("klare, logische Schritte");
  });

  it("asks for explicit steps for models without reasoning", () => {
    const text = buildInstructions({ target: "chatgpt", reasoning: false });
    expect(text).toContain("klare, logische Schritte");
  });

  it("requires all output sections", () => {
    const text = buildInstructions({ target: "claude", reasoning: true });
    for (const section of ["**Ampel:**", "## Megaprompt", "## Aufbau", "## Vorschläge", "## Rückfragen"]) {
      expect(text).toContain(section);
    }
  });
});

describe("buildUserMessage", () => {
  it("wraps the notes", () => {
    expect(buildUserMessage("<notiz>a</notiz>", null)).toBe("<notizen>\n<notiz>a</notiz>\n</notizen>");
  });

  it("appends the previous version when regenerating", () => {
    const message = buildUserMessage("n", "alter Prompt");
    expect(message).toContain("<vorige_version>\nalter Prompt\n</vorige_version>");
  });
});

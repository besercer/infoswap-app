import { describe, it, expect } from "vitest";
import { megapromptErrorMessage } from "./error-messages";

describe("megapromptErrorMessage", () => {
  it("maps known codes to a message with a way forward", () => {
    expect(megapromptErrorMessage("LLM_TIMEOUT", "egal")).toContain("Versuche es in einer Minute erneut");
    expect(megapromptErrorMessage("MAX_CHILDREN_EXCEEDED", null)).toContain("20 Unterpunkte");
  });

  it("uses the server text when there is no known code, e.g. for 429", () => {
    expect(megapromptErrorMessage(undefined, "Zu viele Anfragen. Versuche es in 30 Sekunden erneut.")).toBe(
      "Zu viele Anfragen. Versuche es in 30 Sekunden erneut."
    );
  });

  it("falls back to a generic message", () => {
    expect(megapromptErrorMessage("SOMETHING_NEW", undefined)).toBe(
      "Megaprompt konnte nicht erstellt werden. Versuche es erneut."
    );
  });
});

import { describe, it, expect } from "vitest";
import { isMegapromptTarget, MEGAPROMPT_TARGETS, MEGAPROMPT_TARGET_LABELS } from "./targets";

describe("isMegapromptTarget", () => {
  it("accepts every known target", () => {
    for (const target of MEGAPROMPT_TARGETS) expect(isMegapromptTarget(target)).toBe(true);
  });

  it("rejects anything else", () => {
    expect(isMegapromptTarget("llama")).toBe(false);
  });

  it("has a label for every target", () => {
    for (const target of MEGAPROMPT_TARGETS) expect(MEGAPROMPT_TARGET_LABELS[target]).toBeTruthy();
  });
});

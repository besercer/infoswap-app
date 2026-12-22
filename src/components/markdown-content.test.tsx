import { describe, it, expect } from "vitest";

// Test the markdown detection heuristic directly
const MARKDOWN_INDICATORS = /^#{1,6}\s|^\*\*|^- |\*\*|`{1,3}|^\d+\.\s|^\[.+\]\(.+\)|^>\s/m;

function hasMarkdown(text: string): boolean {
  return MARKDOWN_INDICATORS.test(text);
}

describe("Markdown Detection", () => {
  it("detects headings", () => {
    expect(hasMarkdown("# Hello")).toBe(true);
    expect(hasMarkdown("## Subheading")).toBe(true);
    expect(hasMarkdown("###### Deep heading")).toBe(true);
  });

  it("detects bold text", () => {
    expect(hasMarkdown("This is **bold** text")).toBe(true);
  });

  it("detects unordered lists", () => {
    expect(hasMarkdown("- Item 1\n- Item 2")).toBe(true);
  });

  it("detects ordered lists", () => {
    expect(hasMarkdown("1. First\n2. Second")).toBe(true);
  });

  it("detects inline code", () => {
    expect(hasMarkdown("Use `npm install`")).toBe(true);
  });

  it("detects code blocks", () => {
    expect(hasMarkdown("```\ncode\n```")).toBe(true);
  });

  it("detects links", () => {
    expect(hasMarkdown("[Click here](https://example.com)")).toBe(true);
  });

  it("detects blockquotes", () => {
    expect(hasMarkdown("> This is a quote")).toBe(true);
  });

  it("returns false for plain text", () => {
    expect(hasMarkdown("Hello world")).toBe(false);
    expect(hasMarkdown("Just a normal sentence.")).toBe(false);
    expect(hasMarkdown("Some numbers: 42, 100")).toBe(false);
  });

  it("returns false for empty string", () => {
    expect(hasMarkdown("")).toBe(false);
  });
});

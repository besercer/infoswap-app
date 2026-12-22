import { describe, it, expect } from "vitest";
import { buildNotes, type NoteItem } from "./build-input";

function note(overrides: Partial<NoteItem> & { id: string }): NoteItem {
  return {
    parentId: null,
    title: null,
    createdAt: new Date("2026-10-01T10:00:00Z"),
    content: "",
    isMegaprompt: false,
    ...overrides,
  };
}

describe("buildNotes", () => {
  const root = note({ id: "r", title: "Projekt X", content: "Eine App für Y" });

  it("renders the card alone when it has no sub-entries", () => {
    expect(buildNotes(root, [])).toBe('<notiz titel="Projekt X">\nEine App für Y\n</notiz>');
  });

  it("nests sub-entries oldest first, indented by depth", () => {
    const later = note({ id: "c2", parentId: "r", content: "zweiter", createdAt: new Date("2026-10-03") });
    const earlier = note({ id: "c1", parentId: "r", content: "erster", createdAt: new Date("2026-10-02") });
    const grandchild = note({ id: "g1", parentId: "c1", title: "Detail", content: "tief" });

    const output = buildNotes(root, [later, grandchild, earlier]);

    expect(output).toBe(
      [
        '<notiz titel="Projekt X">',
        "Eine App für Y",
        "  <notiz>",
        "erster",
        '    <notiz titel="Detail">',
        "tief",
        "    </notiz>",
        "  </notiz>",
        "  <notiz>",
        "zweiter",
        "  </notiz>",
        "</notiz>",
      ].join("\n")
    );
  });

  it("leaves out generated Megaprompts", () => {
    const generated = note({ id: "m", parentId: "r", content: "alter Prompt", isMegaprompt: true });
    expect(buildNotes(root, [generated])).not.toContain("alter Prompt");
  });

  it("keeps answers written under a Megaprompt, lifted to the card", () => {
    const generated = note({ id: "m", parentId: "r", content: "alter Prompt", isMegaprompt: true });
    const answer = note({ id: "a", parentId: "m", content: "Zielgruppe: Entwickler" });

    expect(buildNotes(root, [generated, answer])).toBe(
      ['<notiz titel="Projekt X">', "Eine App für Y", "  <notiz>", "Zielgruppe: Entwickler", "  </notiz>", "</notiz>"].join("\n")
    );
  });

  it("represents files by name only", () => {
    const file = note({ id: "f", parentId: "r", content: undefined, fileName: "skizze.png" });
    expect(buildNotes(root, [file])).toContain("[Datei: skizze.png]");
  });

  it("escapes quotes in titles so the attribute stays intact", () => {
    const quoted = note({ id: "r", title: 'Das "große" Ding', content: "x" });
    expect(buildNotes(quoted, [])).toContain('titel="Das &quot;große&quot; Ding"');
  });
});

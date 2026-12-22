import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { ClipboardItemNode } from "./clipboard-item-node";
import { buildTree } from "@/lib/clipboard-tree";
import type { Item } from "@/types/clipboard";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

function item(overrides: Partial<Item> & { id: string }): Item {
  return {
    parentId: null,
    type: "TEXT",
    title: null,
    content: `content-${overrides.id}`,
    childCount: 0,
    isPinned: false,
    expiresAt: null,
    createdAt: "2026-03-16T12:00:00.000Z",
    updatedAt: "2026-03-16T12:00:00.000Z",
    ...overrides,
  };
}

const THREE_LEVELS = [
  item({ id: "root" }),
  item({ id: "kid", parentId: "root" }),
  item({ id: "grand", parentId: "kid" }),
];

function renderNode(
  items: Item[],
  options: {
    expanded?: string[];
    composerParentId?: string | null;
    onGeneratePrompt?: (id: string) => Promise<void>;
  } = {}
) {
  const tree = buildTree(items);
  const root = tree.roots[0];

  const result = render(
    <ul>
      <ClipboardItemNode
        item={root}
        depth={0}
        childrenOf={tree.childrenOf}
        expandedIds={new Set(options.expanded ?? [])}
        composerParentId={options.composerParentId ?? null}
        onToggleExpand={vi.fn()}
        onAddChild={vi.fn()}
        onCloseComposer={vi.fn()}
        onCreateText={vi.fn().mockResolvedValue(true)}
        onFileUploaded={vi.fn()}
        onDelete={vi.fn()}
        onTogglePin={vi.fn()}
        onRename={vi.fn()}
        onGeneratePrompt={options.onGeneratePrompt}
      />
    </ul>
  );

  return result;
}

describe("ClipboardItemNode", () => {
  beforeEach(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: vi.fn().mockResolvedValue(undefined) },
      writable: true,
      configurable: true,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("hides sub-entries while collapsed", () => {
    renderNode(THREE_LEVELS);

    expect(screen.queryByTestId("subitem-region")).not.toBeInTheDocument();
    expect(screen.queryByText("content-kid")).not.toBeInTheDocument();
    // The parent itself is still there, with its counter.
    expect(screen.getByTestId("subitem-toggle")).toHaveTextContent("1 Unterpunkt");
  });

  it("renders sub-entries in a nested list when expanded", () => {
    renderNode(THREE_LEVELS, { expanded: ["root"] });

    const region = screen.getByTestId("subitem-region");
    expect(within(region).getByText("content-kid")).toBeInTheDocument();
    // Grandchild stays hidden until the child is expanded too.
    expect(screen.queryByText("content-grand")).not.toBeInTheDocument();
  });

  it("gives the region the id the parent's aria-controls points at", () => {
    renderNode(THREE_LEVELS, { expanded: ["root"] });

    const toggles = screen.getAllByTestId("subitem-toggle");
    const rootToggle = toggles[0];
    expect(screen.getByTestId("subitem-region")).toHaveAttribute(
      "id",
      rootToggle.getAttribute("aria-controls")
    );
  });

  it("renders all three levels when both are expanded", () => {
    renderNode(THREE_LEVELS, { expanded: ["root", "kid"] });

    expect(screen.getByText("content-root")).toBeInTheDocument();
    expect(screen.getByText("content-kid")).toBeInTheDocument();
    expect(screen.getByText("content-grand")).toBeInTheDocument();
  });

  it("tags each card with its depth", () => {
    renderNode(THREE_LEVELS, { expanded: ["root", "kid"] });

    const cards = screen.getAllByTestId("clipboard-item");
    expect(cards.map((card) => card.getAttribute("data-depth"))).toEqual(["0", "1", "2"]);
  });

  it("offers no add-child action at the deepest level", () => {
    renderNode(THREE_LEVELS, { expanded: ["root", "kid"] });

    const cards = screen.getAllByTestId("clipboard-item");
    // Root and child can take sub-entries, the grandchild cannot.
    expect(within(cards[0]).getByTitle("Unterpunkt hinzufügen")).toBeInTheDocument();
    expect(within(cards[1]).getByTitle("Unterpunkt hinzufügen")).toBeInTheDocument();
    expect(within(cards[2]).queryByTitle("Unterpunkt hinzufügen")).not.toBeInTheDocument();
  });

  it("offers the Megaprompt action where a sub-entry can be added, not on a Megaprompt", () => {
    const items = [
      item({ id: "root" }),
      item({ id: "kid", parentId: "root" }),
      item({ id: "grand", parentId: "kid" }),
      item({ id: "mp", parentId: "root", isMegaprompt: true, createdAt: "2026-03-17T12:00:00.000Z" }),
    ];
    renderNode(items, { expanded: ["root", "kid"], onGeneratePrompt: vi.fn() });

    const cards = screen.getAllByTestId("clipboard-item");
    const hasAction = cards.map((card) => within(card).queryByTitle("Megaprompt erstellen") !== null);
    // root, kid, grand, mp — in rendering order
    expect(cards.map((card) => card.id)).toEqual(["item-root", "item-kid", "item-grand", "item-mp"]);
    expect(hasAction).toEqual([true, true, false, false]);
  });

  it("offers no Megaprompt action when the feature is off", () => {
    renderNode([item({ id: "root" })]);
    expect(screen.queryByTitle("Megaprompt erstellen")).not.toBeInTheDocument();
  });

  it("opens the region for the composer even when there are no sub-entries yet", () => {
    renderNode([item({ id: "root" })], { composerParentId: "root" });

    const region = screen.getByTestId("subitem-region");
    expect(within(region).getByTestId("item-composer-child")).toBeInTheDocument();
  });

  it("places the composer after the existing sub-entries", () => {
    // Children are ordered oldest first, so a new one appears at the bottom —
    // which is where the composer must sit.
    renderNode(THREE_LEVELS, { expanded: ["root"], composerParentId: "root" });

    const region = screen.getByTestId("subitem-region");
    const childList = within(region).getByRole("list");
    const composer = within(region).getByTestId("item-composer-child");

    expect(childList.compareDocumentPosition(composer)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it("keeps the card as its own root element so the parent's group hover cannot leak", () => {
    // The children region must be a SIBLING of the card, not inside it.
    renderNode(THREE_LEVELS, { expanded: ["root"] });

    const card = screen.getAllByTestId("clipboard-item")[0];
    const region = screen.getByTestId("subitem-region");
    expect(card.contains(region)).toBe(false);
  });
});

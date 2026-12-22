import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { ClipboardItem } from "./clipboard-item";

// Mock sonner toast to avoid side effects
vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

function makeTextItem(overrides: Record<string, unknown> = {}) {
  return {
    id: "text-1",
    parentId: null,
    type: "TEXT" as const,
    title: null,
    content: "Hello clipboard",
    fileName: null,
    fileSize: null,
    mimeType: null,
    childCount: 0,
    isPinned: false,
    expiresAt: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

function makeFileItem(overrides: Record<string, unknown> = {}) {
  return {
    id: "file-1",
    parentId: null,
    type: "FILE" as const,
    title: null,
    content: undefined,
    fileName: "report.pdf",
    fileSize: 204800,
    mimeType: "application/pdf",
    childCount: 0,
    isPinned: false,
    expiresAt: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

describe("ClipboardItem", () => {
  const onDelete = vi.fn();
  const onTogglePin = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-03-16T12:00:00Z"));

    // Mock navigator.clipboard (getter-only in jsdom)
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: vi.fn().mockResolvedValue(undefined),
      },
      writable: true,
      configurable: true,
    });

    // Mock window.open
    vi.stubGlobal("open", vi.fn());
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("renders text content in a pre tag", () => {
    render(
      <ClipboardItem
        item={makeTextItem()}
        onDelete={onDelete}
        onTogglePin={onTogglePin}
      />
    );
    const pre = screen.getByText("Hello clipboard");
    expect(pre.tagName).toBe("PRE");
  });

  it("renders file item with file name, size, and mime type", () => {
    render(
      <ClipboardItem
        item={makeFileItem()}
        onDelete={onDelete}
        onTogglePin={onTogglePin}
      />
    );
    expect(screen.getByText("report.pdf")).toBeInTheDocument();
    expect(screen.getByText(/200\.0 KB/)).toBeInTheDocument();
    expect(screen.getByText(/application\/pdf/)).toBeInTheDocument();
  });

  it("shows copy button for text items", () => {
    render(
      <ClipboardItem
        item={makeTextItem()}
        onDelete={onDelete}
        onTogglePin={onTogglePin}
      />
    );
    expect(screen.getByTitle("In Zwischenablage kopieren")).toBeInTheDocument();
    expect(screen.getByText("Kopieren")).toBeInTheDocument();
  });

  it("shows download button for file items", () => {
    render(
      <ClipboardItem
        item={makeFileItem()}
        onDelete={onDelete}
        onTogglePin={onTogglePin}
      />
    );
    expect(screen.getByTitle("Herunterladen")).toBeInTheDocument();
    expect(screen.getByText("Herunterladen")).toBeInTheDocument();
  });

  it("shows pin/unpin button", () => {
    render(
      <ClipboardItem
        item={makeTextItem()}
        onDelete={onDelete}
        onTogglePin={onTogglePin}
      />
    );
    expect(screen.getByTitle("Anheften")).toBeInTheDocument();
    expect(screen.getByText("Anheften")).toBeInTheDocument();
  });

  it("shows delete button", () => {
    render(
      <ClipboardItem
        item={makeTextItem()}
        onDelete={onDelete}
        onTogglePin={onTogglePin}
      />
    );
    expect(screen.getByTitle("Löschen")).toBeInTheDocument();
    expect(screen.getByText("Löschen")).toBeInTheDocument();
  });

  it("calls onDelete when delete button clicked", () => {
    const deleteFn = vi.fn();
    render(
      <ClipboardItem
        item={makeTextItem({ id: "del-1" })}
        onDelete={deleteFn}
        onTogglePin={onTogglePin}
      />
    );
    fireEvent.click(screen.getByTitle("Löschen"));
    expect(deleteFn).toHaveBeenCalledWith("del-1");
  });

  it("calls onTogglePin when pin button clicked", () => {
    const togglePinFn = vi.fn();
    render(
      <ClipboardItem
        item={makeTextItem({ id: "pin-1" })}
        onDelete={onDelete}
        onTogglePin={togglePinFn}
      />
    );
    fireEvent.click(screen.getByTitle("Anheften"));
    expect(togglePinFn).toHaveBeenCalledWith("pin-1");
  });

  it("shows pinned styling when isPinned is true", () => {
    const { container } = render(
      <ClipboardItem
        item={makeTextItem({ isPinned: true })}
        onDelete={onDelete}
        onTogglePin={onTogglePin}
      />
    );
    // The outer div gets pinned classes
    const wrapper = container.firstElementChild as HTMLElement;
    expect(wrapper.className).toContain("border-primary/30");
    expect(wrapper.className).toContain("bg-primary/5");
    // Pin button shows "Lösen" instead of "Anheften"
    expect(screen.getByTitle("Lösen")).toBeInTheDocument();
    expect(screen.getByText("Lösen")).toBeInTheDocument();
  });

  it("displays relative time from createdAt", () => {
    render(
      <ClipboardItem
        item={makeTextItem({ createdAt: "2026-03-16T11:30:00Z" })}
        onDelete={onDelete}
        onTogglePin={onTogglePin}
      />
    );
    // 30 minutes ago
    expect(screen.getByText("vor 30 Min.")).toBeInTheDocument();
  });

  // ── Sub-entries ─────────────────────────────────────────────────────────

  it("shows no disclosure when the item has no sub-entries", () => {
    render(
      <ClipboardItem
        item={makeTextItem()}
        onDelete={onDelete}
        onTogglePin={onTogglePin}
        onToggleExpand={vi.fn()}
      />
    );
    expect(screen.queryByTestId("subitem-toggle")).not.toBeInTheDocument();
  });

  it("shows a counter with singular and plural", () => {
    const { unmount } = render(
      <ClipboardItem
        item={makeTextItem()}
        childCount={1}
        onToggleExpand={vi.fn()}
        onDelete={onDelete}
        onTogglePin={onTogglePin}
      />
    );
    expect(screen.getByTestId("subitem-toggle")).toHaveTextContent("1 Unterpunkt");
    unmount();

    render(
      <ClipboardItem
        item={makeTextItem()}
        childCount={2}
        onToggleExpand={vi.fn()}
        onDelete={onDelete}
        onTogglePin={onTogglePin}
      />
    );
    expect(screen.getByTestId("subitem-toggle")).toHaveTextContent("2 Unterpunkte");
  });

  it("reports collapsed state via aria-expanded and omits aria-controls", () => {
    render(
      <ClipboardItem
        item={makeTextItem()}
        childCount={2}
        expanded={false}
        onToggleExpand={vi.fn()}
        onDelete={onDelete}
        onTogglePin={onTogglePin}
      />
    );

    const toggle = screen.getByTestId("subitem-toggle");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    // The region is not rendered while collapsed, so pointing at it would dangle.
    expect(toggle).not.toHaveAttribute("aria-controls");
  });

  it("points aria-controls at the region when expanded", () => {
    render(
      <ClipboardItem
        item={makeTextItem({ id: "text-1" })}
        childCount={2}
        expanded
        onToggleExpand={vi.fn()}
        onDelete={onDelete}
        onTogglePin={onTogglePin}
      />
    );

    const toggle = screen.getByTestId("subitem-toggle");
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(toggle).toHaveAttribute("aria-controls", "subitems-text-1");
  });

  it("calls onToggleExpand with the item id", () => {
    const onToggleExpand = vi.fn();
    render(
      <ClipboardItem
        item={makeTextItem({ id: "toggle-1" })}
        childCount={1}
        onToggleExpand={onToggleExpand}
        onDelete={onDelete}
        onTogglePin={onTogglePin}
      />
    );

    fireEvent.click(screen.getByTestId("subitem-toggle"));
    expect(onToggleExpand).toHaveBeenCalledWith("toggle-1");
  });

  it("offers the add-child action only when onAddChild is given", () => {
    const onAddChild = vi.fn();
    const { unmount } = render(
      <ClipboardItem item={makeTextItem()} onDelete={onDelete} onTogglePin={onTogglePin} />
    );
    // Omitting the prop is what hides the action at the deepest level.
    expect(screen.queryByTitle("Unterpunkt hinzufügen")).not.toBeInTheDocument();
    unmount();

    render(
      <ClipboardItem
        item={makeTextItem({ id: "add-1" })}
        onAddChild={onAddChild}
        onDelete={onDelete}
        onTogglePin={onTogglePin}
      />
    );
    fireEvent.click(screen.getByTitle("Unterpunkt hinzufügen"));
    expect(onAddChild).toHaveBeenCalledWith("add-1");
  });

  // ── Megaprompt ──────────────────────────────────────────────────────────

  it("offers the Megaprompt action only when onGeneratePrompt is given", () => {
    const { unmount } = render(
      <ClipboardItem item={makeTextItem()} onDelete={onDelete} onTogglePin={onTogglePin} />
    );
    expect(screen.queryByTitle("Megaprompt erstellen")).not.toBeInTheDocument();
    unmount();

    render(
      <ClipboardItem
        item={makeTextItem()}
        onAddChild={vi.fn()}
        onGeneratePrompt={vi.fn().mockResolvedValue(undefined)}
        onDelete={onDelete}
        onTogglePin={onTogglePin}
      />
    );
    expect(screen.getByTitle("Megaprompt erstellen")).toBeInTheDocument();
  });

  it("places the Megaprompt action between add-child and pin", () => {
    render(
      <ClipboardItem
        item={makeTextItem()}
        onAddChild={vi.fn()}
        onGeneratePrompt={vi.fn().mockResolvedValue(undefined)}
        onDelete={onDelete}
        onTogglePin={onTogglePin}
      />
    );
    const titles = screen.getAllByRole("button").map((button) => button.getAttribute("title"));
    const addChild = titles.indexOf("Unterpunkt hinzufügen");
    expect(titles[addChild + 1]).toBe("Megaprompt erstellen");
    expect(titles[addChild + 2]).toBe("Anheften");
  });

  it("disables the Megaprompt action while the request runs", async () => {
    let finish: () => void = () => {};
    const onGeneratePrompt = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    render(
      <ClipboardItem
        item={makeTextItem({ id: "mp-1" })}
        onGeneratePrompt={onGeneratePrompt}
        onDelete={onDelete}
        onTogglePin={onTogglePin}
      />
    );

    const button = screen.getByTestId("generate-megaprompt");
    fireEvent.click(button);
    expect(onGeneratePrompt).toHaveBeenCalledWith("mp-1");
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");

    fireEvent.click(button);
    expect(onGeneratePrompt).toHaveBeenCalledTimes(1);

    await act(async () => finish());
    expect(button).not.toBeDisabled();
  });

  // ── Heading ─────────────────────────────────────────────────────────────

  it("renders a title as a level-2 heading", () => {
    render(
      <ClipboardItem
        item={makeTextItem({ title: "Meine Idee" })}
        onDelete={onDelete}
        onTogglePin={onTogglePin}
      />
    );
    expect(screen.getByRole("heading", { level: 2, name: "Meine Idee" })).toBeInTheDocument();
  });

  it("does not use the file name as a heading — it would render twice", () => {
    render(
      <ClipboardItem item={makeFileItem()} onDelete={onDelete} onTogglePin={onTogglePin} />
    );
    expect(screen.queryByRole("heading")).not.toBeInTheDocument();
    // Still exactly one occurrence of the file name.
    expect(screen.getByText("report.pdf")).toBeInTheDocument();
  });

  it("edits the heading in place on click and saves on submit", () => {
    const onRename = vi.fn();
    render(
      <ClipboardItem
        item={makeTextItem({ id: "ren-1", title: "Alt" })}
        onDelete={onDelete}
        onTogglePin={onTogglePin}
        onRename={onRename}
      />
    );

    fireEvent.click(screen.getByTitle("Überschrift ändern"));
    const input = screen.getByLabelText("Überschrift");
    fireEvent.change(input, { target: { value: "Projekt LocSpi" } });
    fireEvent.submit(input);

    expect(onRename).toHaveBeenCalledWith("ren-1", "Projekt LocSpi");
  });

  it("discards the edit on Escape", () => {
    const onRename = vi.fn();
    render(
      <ClipboardItem
        item={makeTextItem({ title: "Alt" })}
        onDelete={onDelete}
        onTogglePin={onTogglePin}
        onRename={onRename}
      />
    );

    fireEvent.click(screen.getByTitle("Überschrift ändern"));
    fireEvent.change(screen.getByLabelText("Überschrift"), { target: { value: "Verworfen" } });
    fireEvent.keyDown(screen.getByLabelText("Überschrift"), { key: "Escape" });

    expect(onRename).not.toHaveBeenCalled();
    expect(screen.getByRole("heading", { level: 2, name: "Alt" })).toBeInTheDocument();
  });

  it("clears the heading when the field is emptied", () => {
    const onRename = vi.fn();
    render(
      <ClipboardItem
        item={makeTextItem({ id: "clr-1", title: "Weg damit" })}
        onDelete={onDelete}
        onTogglePin={onTogglePin}
        onRename={onRename}
      />
    );

    fireEvent.click(screen.getByTitle("Überschrift ändern"));
    fireEvent.change(screen.getByLabelText("Überschrift"), { target: { value: "  " } });
    fireEvent.submit(screen.getByLabelText("Überschrift"));

    expect(onRename).toHaveBeenCalledWith("clr-1", null);
  });

  it("does not call onRename when the heading is unchanged", () => {
    const onRename = vi.fn();
    render(
      <ClipboardItem
        item={makeTextItem({ title: "Gleich" })}
        onDelete={onDelete}
        onTogglePin={onTogglePin}
        onRename={onRename}
      />
    );

    fireEvent.click(screen.getByTitle("Überschrift ändern"));
    fireEvent.submit(screen.getByLabelText("Überschrift"));

    expect(onRename).not.toHaveBeenCalled();
  });

  it("offers an add-heading affordance for an untitled item", () => {
    const onRename = vi.fn();
    render(
      <ClipboardItem
        item={makeTextItem({ id: "add-title-1" })}
        onDelete={onDelete}
        onTogglePin={onTogglePin}
        onRename={onRename}
      />
    );

    fireEvent.click(screen.getByTestId("add-title"));
    fireEvent.change(screen.getByLabelText("Überschrift"), { target: { value: "Neu" } });
    fireEvent.submit(screen.getByLabelText("Überschrift"));

    expect(onRename).toHaveBeenCalledWith("add-title-1", "Neu");
  });

  it("hides the heading affordances when renaming is not offered", () => {
    render(<ClipboardItem item={makeTextItem()} onDelete={onDelete} onTogglePin={onTogglePin} />);
    expect(screen.queryByTestId("add-title")).not.toBeInTheDocument();
  });
});

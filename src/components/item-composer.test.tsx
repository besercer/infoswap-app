import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { ItemComposer } from "./item-composer";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

describe("ItemComposer", () => {
  const onFileUploaded = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("submits the typed content", async () => {
    const onCreateText = vi.fn().mockResolvedValue(true);
    render(<ItemComposer onCreateText={onCreateText} onFileUploaded={onFileUploaded} />);

    fireEvent.change(screen.getByLabelText("Inhalt"), { target: { value: "Neue Notiz" } });
    fireEvent.click(screen.getByRole("button", { name: /Speichern/ }));

    await waitFor(() =>
      expect(onCreateText).toHaveBeenCalledWith(
        expect.objectContaining({ content: "Neue Notiz" })
      )
    );
  });

  it("passes parentId through for a sub-entry", async () => {
    const onCreateText = vi.fn().mockResolvedValue(true);
    render(
      <ItemComposer
        variant="child"
        parentId="root-1"
        onCreateText={onCreateText}
        onFileUploaded={onFileUploaded}
      />
    );

    fireEvent.change(screen.getByLabelText("Inhalt"), { target: { value: "Unterpunkt" } });
    fireEvent.click(screen.getByRole("button", { name: /Hinzufügen/ }));

    await waitFor(() =>
      expect(onCreateText).toHaveBeenCalledWith(
        expect.objectContaining({ content: "Unterpunkt", parentId: "root-1" })
      )
    );
  });

  it("clears the textarea when creation succeeded", async () => {
    const onCreateText = vi.fn().mockResolvedValue(true);
    render(<ItemComposer onCreateText={onCreateText} onFileUploaded={onFileUploaded} />);

    const textarea = screen.getByLabelText("Inhalt");
    fireEvent.change(textarea, { target: { value: "Weg damit" } });
    fireEvent.click(screen.getByRole("button", { name: /Speichern/ }));

    await waitFor(() => expect(textarea).toHaveValue(""));
  });

  it("keeps the text when creation failed, so nothing is lost", async () => {
    const onCreateText = vi.fn().mockResolvedValue(false);
    render(<ItemComposer onCreateText={onCreateText} onFileUploaded={onFileUploaded} />);

    const textarea = screen.getByLabelText("Inhalt");
    fireEvent.change(textarea, { target: { value: "Bitte behalten" } });
    fireEvent.click(screen.getByRole("button", { name: /Speichern/ }));

    await waitFor(() => expect(onCreateText).toHaveBeenCalled());
    expect(textarea).toHaveValue("Bitte behalten");
  });

  it("submits on Ctrl+Enter", async () => {
    const onCreateText = vi.fn().mockResolvedValue(true);
    render(<ItemComposer onCreateText={onCreateText} onFileUploaded={onFileUploaded} />);

    const textarea = screen.getByLabelText("Inhalt");
    fireEvent.change(textarea, { target: { value: "Schnell" } });
    fireEvent.keyDown(textarea, { key: "Enter", ctrlKey: true });

    await waitFor(() => expect(onCreateText).toHaveBeenCalled());
  });

  it("disables submit while empty or whitespace-only", () => {
    const onCreateText = vi.fn().mockResolvedValue(true);
    render(<ItemComposer onCreateText={onCreateText} onFileUploaded={onFileUploaded} />);

    const button = screen.getByRole("button", { name: /Speichern/ });
    expect(button).toBeDisabled();

    fireEvent.change(screen.getByLabelText("Inhalt"), { target: { value: "   " } });
    expect(button).toBeDisabled();

    fireEvent.change(screen.getByLabelText("Inhalt"), { target: { value: "x" } });
    expect(button).toBeEnabled();
  });

  it("labels the child submit 'Hinzufügen' so the root 'Speichern' stays unique", () => {
    const onCreateText = vi.fn().mockResolvedValue(true);
    render(
      <ItemComposer
        variant="child"
        parentId="root-1"
        onCreateText={onCreateText}
        onFileUploaded={onFileUploaded}
      />
    );

    expect(screen.getByRole("button", { name: /Hinzufügen/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Speichern/ })).not.toBeInTheDocument();
  });

  it("offers Abbrechen only on the child variant", () => {
    const onCreateText = vi.fn().mockResolvedValue(true);
    const onCancel = vi.fn();

    const { unmount } = render(
      <ItemComposer onCreateText={onCreateText} onFileUploaded={onFileUploaded} />
    );
    expect(screen.queryByRole("button", { name: "Abbrechen" })).not.toBeInTheDocument();
    unmount();

    render(
      <ItemComposer
        variant="child"
        parentId="root-1"
        onCreateText={onCreateText}
        onFileUploaded={onFileUploaded}
        onCancel={onCancel}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: "Abbrechen" }));
    expect(onCancel).toHaveBeenCalledOnce();
  });

  it("marks the two variants with distinct test ids", () => {
    const onCreateText = vi.fn().mockResolvedValue(true);

    const { unmount } = render(
      <ItemComposer onCreateText={onCreateText} onFileUploaded={onFileUploaded} />
    );
    expect(screen.getByTestId("item-composer-root")).toBeInTheDocument();
    unmount();

    render(
      <ItemComposer
        variant="child"
        parentId="root-1"
        onCreateText={onCreateText}
        onFileUploaded={onFileUploaded}
      />
    );
    expect(screen.getByTestId("item-composer-child")).toBeInTheDocument();
  });
});

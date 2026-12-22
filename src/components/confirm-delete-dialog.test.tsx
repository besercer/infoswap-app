import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { ConfirmDeleteDialog, type DeleteRequest } from "./confirm-delete-dialog";

const REQUEST: DeleteRequest = {
  id: "root-1",
  label: "Projekt LocSpi",
  childCount: 2,
  totalCount: 3,
};

describe("ConfirmDeleteDialog", () => {
  const onConfirm = vi.fn();
  const onCancel = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("stays hidden without a request", () => {
    render(<ConfirmDeleteDialog request={null} onConfirm={onConfirm} onCancel={onCancel} />);
    expect(screen.getByTestId("confirm-delete-dialog")).not.toBeVisible();
  });

  it("opens as an alertdialog and focuses the harmless action", () => {
    render(<ConfirmDeleteDialog request={REQUEST} onConfirm={onConfirm} onCancel={onCancel} />);

    const dialog = screen.getByTestId("confirm-delete-dialog");
    expect(dialog).toBeVisible();
    // A destructive two-way choice warrants alertdialog, not the <dialog> default.
    expect(dialog).toHaveAttribute("role", "alertdialog");
    expect(screen.getByRole("button", { name: "Abbrechen" })).toHaveFocus();
  });

  it("names the item and its sub-entry count", () => {
    render(<ConfirmDeleteDialog request={REQUEST} onConfirm={onConfirm} onCancel={onCancel} />);

    const description = screen.getByText(/Projekt LocSpi/);
    expect(description).toHaveTextContent("2 Unterpunkte");
  });

  it("uses the singular for a single sub-entry", () => {
    render(
      <ConfirmDeleteDialog
        request={{ ...REQUEST, childCount: 1, totalCount: 2 }}
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    );
    expect(screen.getByText(/Projekt LocSpi/)).toHaveTextContent("1 Unterpunkt");
  });

  it("spells out the total on the destructive action", () => {
    render(<ConfirmDeleteDialog request={REQUEST} onConfirm={onConfirm} onCancel={onCancel} />);
    expect(screen.getByTestId("delete-cascade")).toHaveTextContent("Alle 3 Einträge löschen");
  });

  it("reports the chosen strategy", () => {
    render(<ConfirmDeleteDialog request={REQUEST} onConfirm={onConfirm} onCancel={onCancel} />);

    fireEvent.click(screen.getByTestId("delete-cascade"));
    expect(onConfirm).toHaveBeenCalledWith("cascade");

    fireEvent.click(screen.getByTestId("delete-promote"));
    expect(onConfirm).toHaveBeenCalledWith("promote");
  });

  it("cancels on the cancel button", () => {
    render(<ConfirmDeleteDialog request={REQUEST} onConfirm={onConfirm} onCancel={onCancel} />);

    fireEvent.click(screen.getByRole("button", { name: "Abbrechen" }));
    expect(onCancel).toHaveBeenCalledOnce();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("cancels on Escape", () => {
    // jsdom cannot translate a key press into the dialog's cancel event, so the
    // event is dispatched directly rather than adding a redundant onKeyDown to the
    // production component.
    render(<ConfirmDeleteDialog request={REQUEST} onConfirm={onConfirm} onCancel={onCancel} />);

    fireEvent(screen.getByTestId("confirm-delete-dialog"), new Event("cancel"));
    expect(onCancel).toHaveBeenCalled();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("disables every action while the request is in flight", () => {
    render(
      <ConfirmDeleteDialog request={REQUEST} busy onConfirm={onConfirm} onCancel={onCancel} />
    );

    expect(screen.getByTestId("delete-cascade")).toBeDisabled();
    expect(screen.getByTestId("delete-promote")).toBeDisabled();
    expect(screen.getByRole("button", { name: "Abbrechen" })).toBeDisabled();
  });

  it("describes the promote option so the outcome is not a surprise", () => {
    render(<ConfirmDeleteDialog request={REQUEST} onConfirm={onConfirm} onCancel={onCancel} />);
    expect(screen.getByText(/rücken eine Ebene nach oben/)).toBeInTheDocument();
  });
});

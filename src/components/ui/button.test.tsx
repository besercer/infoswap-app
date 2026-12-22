import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Button } from "./button";

describe("Button", () => {
  it("renders with default variant and size", () => {
    render(<Button>Click me</Button>);
    const button = screen.getByRole("button", { name: "Click me" });
    expect(button).toBeInTheDocument();
    // default variant classes
    expect(button.className).toContain("bg-primary");
    expect(button.className).toContain("text-primary-foreground");
    // default size classes
    expect(button.className).toContain("h-10");
    expect(button.className).toContain("px-4");
  });

  it("renders with destructive variant", () => {
    render(<Button variant="destructive">Delete</Button>);
    const button = screen.getByRole("button", { name: "Delete" });
    expect(button.className).toContain("bg-destructive");
    expect(button.className).toContain("text-destructive-foreground");
  });

  it("renders disabled state with opacity and pointer-events-none", () => {
    render(<Button disabled>Disabled</Button>);
    const button = screen.getByRole("button", { name: "Disabled" });
    expect(button).toBeDisabled();
    expect(button.className).toContain("disabled:pointer-events-none");
    expect(button.className).toContain("disabled:opacity-50");
  });

  it("handles click events", async () => {
    const user = userEvent.setup();
    const handleClick = vi.fn();
    render(<Button onClick={handleClick}>Click</Button>);
    const button = screen.getByRole("button", { name: "Click" });
    await user.click(button);
    expect(handleClick).toHaveBeenCalledTimes(1);
  });

  it("does not fire click when disabled", async () => {
    const user = userEvent.setup();
    const handleClick = vi.fn();
    render(
      <Button disabled onClick={handleClick}>
        No click
      </Button>
    );
    const button = screen.getByRole("button", { name: "No click" });
    await user.click(button);
    expect(handleClick).not.toHaveBeenCalled();
  });

  it("renders with icon size class", () => {
    render(<Button size="icon">X</Button>);
    const button = screen.getByRole("button", { name: "X" });
    expect(button.className).toContain("h-10");
    expect(button.className).toContain("w-10");
  });
});

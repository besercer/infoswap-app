import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/api-client", () => ({ apiFetch: vi.fn() }));

import { toast } from "sonner";
import { apiFetch } from "@/lib/api-client";
import { MegapromptSettings } from "./megaprompt-settings";

describe("MegapromptSettings", () => {
  beforeEach(() => vi.clearAllMocks());

  it("shows the stored preferences", () => {
    render(<MegapromptSettings initialTarget="gemini" initialReasoning={false} />);

    expect(screen.getByLabelText("Prompt ist gedacht für")).toHaveValue("gemini");
    expect(screen.getByLabelText("Modell mit Reasoning")).not.toBeChecked();
  });

  it("falls back to Claude for an unknown stored target", () => {
    render(<MegapromptSettings initialTarget="llama" initialReasoning />);
    expect(screen.getByLabelText("Prompt ist gedacht für")).toHaveValue("claude");
  });

  it("saves both fields through the profile endpoint", async () => {
    vi.mocked(apiFetch).mockResolvedValue(new Response("{}", { status: 200 }));
    render(<MegapromptSettings initialTarget="claude" initialReasoning />);

    fireEvent.change(screen.getByLabelText("Prompt ist gedacht für"), { target: { value: "chatgpt" } });
    fireEvent.click(screen.getByLabelText("Modell mit Reasoning"));
    fireEvent.click(screen.getByRole("button", { name: "Einstellungen speichern" }));

    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    const [url, init] = vi.mocked(apiFetch).mock.calls[0];
    expect(url).toBe("/api/settings/profile");
    expect(JSON.parse(String(init?.body))).toEqual({
      megapromptTarget: "chatgpt",
      megapromptReasoning: false,
    });
  });

  it("reports a failed save", async () => {
    vi.mocked(apiFetch).mockResolvedValue(new Response("{}", { status: 500 }));
    render(<MegapromptSettings initialTarget="claude" initialReasoning />);

    fireEvent.click(screen.getByRole("button", { name: "Einstellungen speichern" }));

    await waitFor(() => expect(toast.error).toHaveBeenCalled());
  });
});

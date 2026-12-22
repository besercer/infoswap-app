import { test, expect } from "@playwright/test";
import {
  loginAndGoToClipboard,
  createRoot,
  addChild,
  clickAction,
  uniqueText,
  waitForToastsToClear,
} from "./helpers";

/**
 * Megaprompt (#78). The app talks to tests/e2e/openai-stub.mjs instead of OpenAI
 * (see playwright.config.ts); the stub reports how many notes it received and
 * whether a previous version was passed along.
 */

const CARD = "[data-testid='clipboard-item']";

test.describe("Megaprompt (#78)", () => {
  test("creates a Megaprompt sub-entry from a card and its sub-entries", async ({ page }) => {
    await loginAndGoToClipboard(page);

    const rootText = uniqueText("projekt");
    const card = await createRoot(page, rootText);
    await addChild(page, card, uniqueText("idee1"));
    await addChild(page, card, uniqueText("idee2"));

    await clickAction(card, "Megaprompt erstellen");
    await expect(page.getByText("Megaprompt erstellt")).toBeVisible({ timeout: 15_000 });

    const megaprompt = page.locator(CARD).filter({ hasText: "Stub, erste Version" });
    await expect(megaprompt).toHaveCount(1);
    await expect(megaprompt).toContainText("Notizen: 3");
    // .first(): the card title; the content repeats "## Megaprompt" as its own heading.
    await expect(megaprompt.getByRole("heading", { name: "Megaprompt", level: 2 }).first()).toBeVisible();
    await expect(page.locator(CARD).filter({ hasText: rootText }).getByTestId("subitem-toggle")).toHaveText(
      "3 Unterpunkte"
    );
  });

  test("replaces the Megaprompt on a second press instead of adding another", async ({ page }) => {
    await loginAndGoToClipboard(page);

    const rootText = uniqueText("nochmal");
    const card = await createRoot(page, rootText);
    await addChild(page, card, uniqueText("gedanke"));

    await clickAction(card, "Megaprompt erstellen");
    await expect(page.getByText("Megaprompt erstellt")).toBeVisible({ timeout: 15_000 });
    await waitForToastsToClear(page);

    await clickAction(card, "Megaprompt erstellen");
    await expect(page.getByText("Megaprompt aktualisiert")).toBeVisible({ timeout: 15_000 });

    // The old note is not sent again as a note, only as the previous version.
    const megaprompt = page.locator(CARD).filter({ hasText: "Stub, überarbeitet" });
    await expect(megaprompt).toHaveCount(1);
    await expect(megaprompt).toContainText("Notizen: 2");
    await expect(page.locator(CARD).filter({ hasText: "Stub, erste Version" })).toHaveCount(0);
    await expect(page.locator(CARD).filter({ hasText: rootText }).getByTestId("subitem-toggle")).toHaveText(
      "2 Unterpunkte"
    );

    // Survives a reload, i.e. it was replaced in the database, not just on screen.
    await page.reload();
    await page.locator(CARD).filter({ hasText: rootText }).getByTestId("subitem-toggle").click();
    await expect(page.locator(CARD).filter({ hasText: "Stub, überarbeitet" })).toHaveCount(1);
  });

  test("offers no Megaprompt on the deepest level or on a Megaprompt", async ({ page }) => {
    await loginAndGoToClipboard(page);

    const card = await createRoot(page, uniqueText("tief"));
    const childText = uniqueText("ebene1");
    await addChild(page, card, childText);
    const childCard = page.locator(CARD).filter({ hasText: childText }).first();
    const grandText = uniqueText("ebene2");
    await addChild(page, childCard, grandText);

    await expect(card.getByTitle("Megaprompt erstellen")).toHaveCount(1);
    await expect(childCard.getByTitle("Megaprompt erstellen")).toHaveCount(1);
    const grandCard = page.locator(CARD).filter({ hasText: grandText }).first();
    await expect(grandCard.getByTitle("Megaprompt erstellen")).toHaveCount(0);

    await clickAction(card, "Megaprompt erstellen");
    const megaprompt = page.locator(CARD).filter({ hasText: "Stub, erste Version" });
    await expect(megaprompt).toHaveCount(1, { timeout: 15_000 });
    await expect(megaprompt.getByTitle("Megaprompt erstellen")).toHaveCount(0);
  });
});

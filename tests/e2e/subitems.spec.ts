import { test, expect, type Page } from "@playwright/test";
import {
  loginAndGoToClipboard,
  createTempFile,
  cleanupTempFiles,
  waitForToastsToClear,
  createRoot,
  addChild,
  clickAction,
  uniqueText,
} from "./helpers";

/**
 * Sub-entries (#50).
 *
 * Scoping matters here: an open child composer mounts a SECOND file drop zone and a
 * second content field with the same identifiers as the root one, so every
 * interaction with a child composer goes through [data-testid=item-composer-child].
 */

const CHILD = "[data-testid='item-composer-child']";

test.describe("Sub-entries (#50)", () => {
  test.afterAll(() => cleanupTempFiles());

  test("adds a sub-entry and shows the counter on the parent", async ({ page }) => {
    await loginAndGoToClipboard(page);

    const rootText = uniqueText("root");
    const card = await createRoot(page, rootText);

    const childText = uniqueText("kind");
    await addChild(page, card, childText);

    const parentCard = page
      .locator("[data-testid='clipboard-item']")
      .filter({ hasText: rootText })
      .first();
    await expect(parentCard.getByTestId("subitem-toggle")).toHaveText("1 Unterpunkt");
  });

  test("collapses and expands sub-entries", async ({ page }) => {
    await loginAndGoToClipboard(page);

    const rootText = uniqueText("collapse");
    const card = await createRoot(page, rootText);
    const childText = uniqueText("versteckt");
    await addChild(page, card, childText);

    const parentCard = page
      .locator("[data-testid='clipboard-item']")
      .filter({ hasText: rootText })
      .first();
    const toggle = parentCard.getByTestId("subitem-toggle");

    // The composer left the node expanded; collapse it.
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(page.getByText(childText, { exact: true })).toBeHidden();

    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByText(childText, { exact: true })).toBeVisible();
  });

  test("goes three levels deep and stops there", async ({ page }) => {
    await loginAndGoToClipboard(page);

    const rootText = uniqueText("tief");
    const card = await createRoot(page, rootText);

    const childText = uniqueText("ebene1");
    await addChild(page, card, childText);

    const childCard = page
      .locator("[data-testid='clipboard-item']")
      .filter({ hasText: childText })
      .first();
    const grandText = uniqueText("ebene2");
    await addChild(page, childCard, grandText);

    const grandCard = page
      .locator("[data-testid='clipboard-item']")
      .filter({ hasText: grandText })
      .first();
    await expect(grandCard).toHaveAttribute("data-depth", "2");
    // No fourth level is offered.
    await expect(grandCard.getByTitle("Unterpunkt hinzufügen")).toHaveCount(0);
  });

  test("uploads a file as a sub-entry", async ({ page }) => {
    await loginAndGoToClipboard(page);

    const rootText = uniqueText("mitdatei");
    const card = await createRoot(page, rootText);

    await clickAction(card, "Unterpunkt hinzufügen");
    const composer = page.locator(CHILD);
    await expect(composer).toBeVisible();

    const file = createTempFile("subitem-note.txt", "Notiz zum Elternelement");
    await composer.locator("input[type='file']").setInputFiles(file);

    const region = page.locator("[data-testid='subitem-region']").first();
    await expect(region.getByText("subitem-note.txt")).toBeVisible({ timeout: 15_000 });
  });

  test("deleting a parent can remove the whole subtree", async ({ page }) => {
    await loginAndGoToClipboard(page);

    const rootText = uniqueText("kaskade");
    const card = await createRoot(page, rootText);
    const childText = uniqueText("mitweg");
    await addChild(page, card, childText);

    const parentCard = page
      .locator("[data-testid='clipboard-item']")
      .filter({ hasText: rootText })
      .first();
    await clickAction(parentCard, "Löschen");

    const dialog = page.getByTestId("confirm-delete-dialog");
    await expect(dialog).toBeVisible();
    await dialog.getByTestId("delete-cascade").click();

    await expect(page.getByText(rootText, { exact: true })).toHaveCount(0);
    await expect(page.getByText(childText, { exact: true })).toHaveCount(0);
  });

  test("deleting a parent can promote its sub-entries one level up", async ({ page }) => {
    await loginAndGoToClipboard(page);

    const rootText = uniqueText("hochziehen");
    const card = await createRoot(page, rootText);
    const childText = uniqueText("bleibt");
    await addChild(page, card, childText);

    const parentCard = page
      .locator("[data-testid='clipboard-item']")
      .filter({ hasText: rootText })
      .first();
    await clickAction(parentCard, "Löschen");

    const dialog = page.getByTestId("confirm-delete-dialog");
    await expect(dialog).toBeVisible();
    await dialog.getByTestId("delete-promote").click();

    await expect(page.getByText(rootText, { exact: true })).toHaveCount(0);

    const promoted = page
      .locator("[data-testid='clipboard-item']")
      .filter({ hasText: childText })
      .first();
    await expect(promoted).toBeVisible();
    await expect(promoted).toHaveAttribute("data-depth", "0");
  });

  test("Escape closes the delete dialog and keeps the entry", async ({ page }) => {
    await loginAndGoToClipboard(page);

    const rootText = uniqueText("escape");
    const card = await createRoot(page, rootText);
    await addChild(page, card, uniqueText("unberuehrt"));

    const parentCard = page
      .locator("[data-testid='clipboard-item']")
      .filter({ hasText: rootText })
      .first();
    await clickAction(parentCard, "Löschen");

    const dialog = page.getByTestId("confirm-delete-dialog");
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");

    await expect(dialog).toBeHidden();
    await expect(page.getByText(rootText, { exact: true })).toBeVisible();
  });

  test("a childless entry is still deleted instantly with undo", async ({ page }) => {
    // Regression guard: the fast path must not gain a dialog.
    await loginAndGoToClipboard(page);

    const rootText = uniqueText("solo");
    const card = await createRoot(page, rootText);
    await clickAction(card, "Löschen");

    await expect(page.getByTestId("confirm-delete-dialog")).toBeHidden();
    await expect(page.getByText(rootText, { exact: true })).toHaveCount(0);
    await expect(page.getByText("Rückgängig")).toBeVisible();
  });

  test("a three-level tree does not scroll horizontally at 320px", async ({ page }) => {
    await loginAndGoToClipboard(page);

    const rootText = uniqueText("schmal");
    const card = await createRoot(page, rootText);
    const childText = uniqueText("schmalkind");
    await addChild(page, card, childText);
    const childCard = page
      .locator("[data-testid='clipboard-item']")
      .filter({ hasText: childText })
      .first();
    await addChild(page, childCard, uniqueText("schmalenkel"));

    await page.setViewportSize({ width: 320, height: 900 });

    const overflows = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(overflows).toBe(false);

    // The deepest card's actions must still be reachable on a narrow screen.
    const deepest = page.locator("[data-testid='clipboard-item'][data-depth='2']").first();
    await expect(deepest.getByTitle("Löschen")).toBeVisible();
  });

  test("the disclosure works with the keyboard", async ({ page }) => {
    await loginAndGoToClipboard(page);

    const rootText = uniqueText("tastatur");
    const card = await createRoot(page, rootText);
    const childText = uniqueText("tastaturkind");
    await addChild(page, card, childText);

    const parentCard = page
      .locator("[data-testid='clipboard-item']")
      .filter({ hasText: rootText })
      .first();
    const toggle = parentCard.getByTestId("subitem-toggle");

    await toggle.focus();
    await page.keyboard.press("Space");
    await expect(toggle).toHaveAttribute("aria-expanded", "false");

    await page.keyboard.press("Enter");
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
  });

  test("copying a sub-entry copies only its own content", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await loginAndGoToClipboard(page);

    const rootText = uniqueText("elternteil");
    const card = await createRoot(page, rootText);
    const childText = uniqueText("nurdas");
    await addChild(page, card, childText);

    const childCard = page
      .locator("[data-testid='clipboard-item']")
      .filter({ hasText: childText })
      .first();
    await clickAction(childCard, "In Zwischenablage kopieren");

    const clipboard = await page.evaluate(() => navigator.clipboard.readText());
    expect(clipboard).toBe(childText);
  });
});

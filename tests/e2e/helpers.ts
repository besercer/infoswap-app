import { expect, type Locator, type Page } from "@playwright/test";
import path from "path";
import fs from "fs";

/** Seeded admin user — see prisma/seed.ts. */
export const TEST_EMAIL = "admin@infoswap.local";
export const TEST_PASSWORD = "admin123";

const TMP_DIR = path.join(process.cwd(), "tmp-test-files");

/**
 * Logs in and waits until the clipboard page is interactive.
 *
 * The `[data-hydrated]` wait is mandatory: without it the click can land before
 * React has attached its handlers and the form submits natively instead.
 */
export async function loginAndGoToClipboard(page: Page): Promise<void> {
  await page.goto("/login");
  await page.waitForSelector("[data-hydrated]", { timeout: 15_000 });

  await page.getByLabel("E-Mail").fill(TEST_EMAIL);
  await page.getByLabel("Passwort").fill(TEST_PASSWORD);
  await page.getByRole("button", { name: "Anmelden" }).click();

  await page.waitForURL("/", { timeout: 15_000 });
  await expect(page.locator("[data-testid='file-drop-zone']").first()).toBeVisible({
    timeout: 10_000,
  });
}

/** Writes a throwaway file for upload tests. */
/**
 * Appends a random suffix to a filename, keeping the extension.
 *
 * The upload specs used fixed names and share one database with every other
 * spec, so they only passed against an empty database: a leftover
 * "test-upload-1.txt" from an earlier run makes `getByText` match two elements
 * and the test fails in strict mode — or worse, asserts against the old item.
 * Unique names per run make the specs independent of what is already there.
 */
export function uniqueName(name: string): string {
  const dot = name.lastIndexOf(".");
  const suffix = Math.random().toString(36).slice(2, 8);
  return dot === -1
    ? `${name}-${suffix}`
    : `${name.slice(0, dot)}-${suffix}${name.slice(dot)}`;
}

export function createTempFile(name: string, content: string | Buffer): string {
  if (!fs.existsSync(TMP_DIR)) fs.mkdirSync(TMP_DIR, { recursive: true });
  const filePath = path.join(TMP_DIR, name);
  fs.writeFileSync(filePath, content);
  return filePath;
}

export function cleanupTempFiles(): void {
  if (!fs.existsSync(TMP_DIR)) return;
  try {
    // maxRetries: on Windows a file that was just handed to the browser can still
    // be held briefly, and this runs from afterAll in several describe blocks.
    // Cleanup failing must never fail the suite — it is temp files, and the
    // directory is gitignored.
    fs.rmSync(TMP_DIR, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  } catch (error) {
    console.warn(`[e2e] could not remove ${TMP_DIR}`, error);
  }
}

/**
 * Waits until no toast is on screen.
 *
 * Toasts are positioned top-right, which is exactly where the topmost entry's
 * action bar sits — a click aimed at it lands on the toast instead. Sonner
 * auto-dismisses after 3s, so waiting is enough.
 */
export async function waitForToastsToClear(page: Page): Promise<void> {
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0, { timeout: 10_000 });
}

// ── Clipboard items ───────────────────────────────────────────────────

const ROOT = "[data-testid='item-composer-root']";
const CHILD = "[data-testid='item-composer-child']";

/** Creates a root entry with unique text and returns its card locator. */
export async function createRoot(page: Page, text: string) {
  await page.locator(`${ROOT} textarea`).fill(text);
  await page.locator(ROOT).getByRole("button", { name: "Speichern" }).click();

  const card = page.locator("[data-testid='clipboard-item']").filter({ hasText: text }).first();
  await expect(card).toBeVisible({ timeout: 10_000 });
  await waitForToastsToClear(page);
  return card;
}

/**
 * Adds a sub-entry under the given card and waits until it is visible.
 *
 * Closes the composer afterwards: leaving it open keeps focus in its textarea and
 * an extra file drop zone in the DOM, which makes later interactions racy.
 */
export async function addChild(page: Page, card: Locator, text: string) {
  await clickAction(card, "Unterpunkt hinzufügen");
  const composer = page.locator(CHILD);
  await expect(composer).toBeVisible();

  await composer.locator("textarea").fill(text);
  await composer.getByRole("button", { name: "Hinzufügen" }).click();

  await expect(page.getByText(text, { exact: true })).toBeVisible({ timeout: 10_000 });
  await waitForToastsToClear(page);

  await composer.getByRole("button", { name: "Abbrechen" }).click();
  await expect(composer).toBeHidden();
}

/**
 * Clicks an action-bar button. The bar is hover-revealed from `sm` up, so hovering
 * the card first mirrors what a user does and removes the ambiguity of clicking a
 * fully transparent control.
 */
export async function clickAction(card: Locator, title: string) {
  await card.hover();
  await card.getByTitle(title).click();
}

export function uniqueText(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}`;
}

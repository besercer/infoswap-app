import { test, expect } from "@playwright/test";
import {
  loginAndGoToClipboard,
  createTempFile,
  cleanupTempFiles,
  uniqueName,
} from "./helpers";

// ── Story #12: Multi-File-Upload ──────────────────────────────────────

test.describe("Multi-File-Upload (#12)", () => {
  test.afterAll(() => cleanupTempFiles());

  test("can select and upload multiple files via file picker", async ({ page }) => {
    await loginAndGoToClipboard(page);

    // Unique per run: the database is shared with every other spec, so a fixed
    // name from an earlier run would make getByText match twice.
    const name1 = uniqueName("test-upload-1.txt");
    const name2 = uniqueName("test-upload-2.txt");
    const file1 = createTempFile(name1, "Hello from file 1");
    const file2 = createTempFile(name2, "Hello from file 2");

    // Select multiple files via hidden input
    const fileInput = page.locator("input[type='file']");
    await fileInput.setInputFiles([file1, file2]);

    // Upload queue should appear
    await expect(page.locator("[data-testid='upload-queue']")).toBeVisible({ timeout: 5_000 });

    // Wait for uploads to complete — success icons or items in list
    // Files should appear in the clipboard list
    await expect(page.getByText(name1)).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(name2)).toBeVisible({ timeout: 15_000 });
  });

  test("shows progress bar during upload", async ({ page }) => {
    await loginAndGoToClipboard(page);

    const file = createTempFile(uniqueName("progress-test.txt"), "A".repeat(1000));
    const fileInput = page.locator("input[type='file']");
    await fileInput.setInputFiles([file]);

    // Progress bar should appear (even briefly)
    await expect(page.locator("[role='progressbar']")).toBeVisible({ timeout: 5_000 });
  });

  test("handles upload errors gracefully per file", async ({ page }) => {
    await loginAndGoToClipboard(page);

    // Create a file with disallowed MIME type (e.g., .exe content)
    const badFile = createTempFile(uniqueName("malware.exe"), "not really an exe");
    const goodName = uniqueName("good-file.txt");
    const goodFile = createTempFile(goodName, "This is fine");

    const fileInput = page.locator("input[type='file']");
    await fileInput.setInputFiles([badFile, goodFile]);

    // Good file should eventually appear in the list
    await expect(page.getByText(goodName)).toBeVisible({ timeout: 15_000 });
  });
});

// ── Story #13: Datei-Vorschau / Thumbnails ────────────────────────────

test.describe("Datei-Vorschau / Thumbnails (#13)", () => {
  test.afterAll(() => cleanupTempFiles());

  test("shows image thumbnail for uploaded image", async ({ page }) => {
    await loginAndGoToClipboard(page);

    // Create a minimal valid PNG (1x1 red pixel)
    const pngBuffer = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==",
      "base64"
    );
    const imgName = uniqueName("test-image.png");
    const imgPath = createTempFile(imgName, pngBuffer);

    const fileInput = page.locator("input[type='file']");
    await fileInput.setInputFiles([imgPath]);

    // Wait for item to appear
    await expect(page.getByText(imgName)).toBeVisible({ timeout: 15_000 });

    // Thumbnail image should be rendered (from /api/items/[id]/thumbnail)
    const thumbnailImg = page.locator(`img[alt="${imgName}"]`);
    await expect(thumbnailImg).toBeVisible({ timeout: 10_000 });

    // Verify it has the thumbnail API URL pattern
    const src = await thumbnailImg.getAttribute("src");
    expect(src).toMatch(/\/api\/items\/.*\/thumbnail/);
  });

  test("shows text preview snippet for text files", async ({ page }) => {
    await loginAndGoToClipboard(page);

    const snippetName = uniqueName("snippet-test.txt");
    const textFile = createTempFile(
      snippetName,
      // Unique body too: the preview assertions match on text content, and an
      // identical snippet left by an earlier run would satisfy them.
      `Line one of ${snippetName}\nLine two of the file\nLine three of ${snippetName}\nLine four (hidden)`
    );

    const fileInput = page.locator("input[type='file']");
    await fileInput.setInputFiles([textFile]);

    await expect(page.getByText(snippetName).first()).toBeVisible({ timeout: 15_000 });

    // Text preview should show first 3 lines
    await expect(page.getByText(`Line one of ${snippetName}`)).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText(`Line three of ${snippetName}`)).toBeVisible({ timeout: 5_000 });
  });
});

// ── Story #14: Auto-Sync via SSE ──────────────────────────────────────

test.describe("Auto-Sync via SSE (#14)", () => {
  test("shows sync status indicator", async ({ page }) => {
    await loginAndGoToClipboard(page);

    // Sync indicator should appear (either "Live" or "Verbinde...")
    await expect(
      page.getByText("Live").or(page.getByText("Verbinde..."))
    ).toBeVisible({ timeout: 10_000 });
  });

  test("new text item appears on second tab via SSE", async ({ browser }) => {
    // Open two browser contexts (simulates two devices)
    const context1 = await browser.newContext();
    const context2 = await browser.newContext();
    const page1 = await context1.newPage();
    const page2 = await context2.newPage();

    try {
      // Login on both tabs
      await loginAndGoToClipboard(page1);
      await loginAndGoToClipboard(page2);

      // Wait for SSE to connect on page2
      await expect(page2.getByText("Live")).toBeVisible({ timeout: 10_000 });

      // Create text item on page1
      const uniqueText = `SSE-Test-${Date.now()}`;
      await page1.locator("textarea").fill(uniqueText);
      await page1.getByRole("button", { name: "Speichern" }).click();

      // Item should appear on page1 immediately
      await expect(page1.getByText(uniqueText)).toBeVisible({ timeout: 5_000 });

      // Item should appear on page2 via SSE (within 3 seconds per AC)
      await expect(page2.getByText(uniqueText)).toBeVisible({ timeout: 5_000 });
    } finally {
      await context1.close();
      await context2.close();
    }
  });
});

import { test, expect } from "@playwright/test";

test.describe("Datenschutz Page", () => {
  test("loads with correct heading", async ({ page }) => {
    await page.goto("/datenschutz");

    await expect(page.getByRole("heading", { level: 1, name: "Datenschutzerklärung" })).toBeVisible();

    // Key sections are present
    await expect(page.getByRole("heading", { name: "1. Verantwortlicher" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "4. Verschlüsselung" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "7. Deine Rechte (DSGVO Art. 15-21)" })).toBeVisible();

    // Back link exists
    await expect(page.getByRole("link", { name: "Zurück zur Startseite" })).toBeVisible();
  });
});

test.describe("Impressum Page", () => {
  test("loads with correct heading", async ({ page }) => {
    await page.goto("/impressum");

    await expect(page.getByRole("heading", { level: 1, name: "Impressum" })).toBeVisible();

    // Key sections are present
    await expect(page.getByRole("heading", { name: /Angaben gemäß § 5 TMG/ })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Kontakt" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Haftungsausschluss" })).toBeVisible();

    // Navigation links exist
    await expect(page.getByRole("link", { name: "Zurück zur Startseite" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Datenschutzerklärung" })).toBeVisible();
  });
});

test.describe("Health API", () => {
  test("endpoint responds", async ({ request }) => {
    const response = await request.get("/api/health");

    // The endpoint should respond (200 if DB is up, 503 if DB is down)
    expect([200, 503]).toContain(response.status());

    const body = await response.json();
    expect(body).toHaveProperty("status");
    expect(["ok", "error"]).toContain(body.status);
  });
});

test.describe("Auth Redirect", () => {
  test("unauthenticated user is redirected to /login", async ({ page }) => {
    // Navigate to the protected root page without auth
    await page.goto("/");

    // Middleware should redirect to /login
    await expect(page).toHaveURL("/login");
  });
});

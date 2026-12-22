import { test, expect } from "@playwright/test";

test.describe("Login Page", () => {
  test("loads and shows login form", async ({ page }) => {
    await page.goto("/login");

    // Page title / heading
    await expect(page.getByRole("heading", { name: "Infoswap" })).toBeVisible();
    await expect(page.getByText("Melde dich an, um auf deine Einträge zuzugreifen.")).toBeVisible();

    // Form fields
    await expect(page.getByLabel("E-Mail")).toBeVisible();
    await expect(page.getByLabel("Passwort")).toBeVisible();

    // Submit button
    await expect(page.getByRole("button", { name: "Anmelden" })).toBeVisible();
  });

  test("shows error on invalid credentials", async ({ page }) => {
    await page.goto("/login");
    // Wait for React hydration — component sets data-hydrated after mount
    await page.waitForSelector("[data-hydrated]", { timeout: 15_000 });

    await page.getByLabel("E-Mail").fill("invalid@example.com");
    await page.getByLabel("Passwort").fill("wrongpassword123");
    await page.getByRole("button", { name: "Anmelden" }).click();

    // Wait for error message after signIn resolves
    await expect(
      page.getByText("E-Mail oder Passwort ist falsch")
        .or(page.getByText("Verbindung zum Server fehlgeschlagen"))
    ).toBeVisible({ timeout: 15_000 });
  });

  test("register link navigates to register page", async ({ page }) => {
    await page.goto("/login");

    await page.getByRole("link", { name: "Registrieren" }).click();

    await expect(page).toHaveURL("/register");
    await expect(page.getByRole("heading", { name: "Account erstellen" })).toBeVisible();
  });
});

test.describe("Register Page", () => {
  test("loads and shows registration form", async ({ page }) => {
    await page.goto("/register");

    // Page heading
    await expect(page.getByRole("heading", { name: "Account erstellen" })).toBeVisible();
    await expect(page.getByText("Erstelle einen Account, um Infoswap zu nutzen.")).toBeVisible();

    // Form fields
    await expect(page.getByLabel("Anzeigename")).toBeVisible();
    await expect(page.getByLabel("E-Mail")).toBeVisible();
    await expect(page.getByLabel("Passwort")).toBeVisible();

    // Submit button
    await expect(page.getByRole("button", { name: "Registrieren" })).toBeVisible();
  });

  test("shows validation error for too-short password", async ({ page }) => {
    await page.goto("/register");

    await page.getByLabel("Anzeigename").fill("Testuser");
    await page.getByLabel("E-Mail").fill("test@example.com");
    await page.getByLabel("Passwort").fill("short");

    // Click submit to trigger HTML5 validation (minLength=8 on the input)
    await page.getByRole("button", { name: "Registrieren" }).click();

    // The form should NOT navigate away because HTML5 validation blocks submission
    await expect(page).toHaveURL("/register");

    // The password input should report validity error (minLength constraint)
    const passwordInput = page.getByLabel("Passwort");
    const isInvalid = await passwordInput.evaluate(
      (el: HTMLInputElement) => !el.validity.valid
    );
    expect(isInvalid).toBeTruthy();
  });

  test("login link navigates to login page", async ({ page }) => {
    await page.goto("/register");

    await page.getByRole("link", { name: "Anmelden" }).click();

    await expect(page).toHaveURL("/login");
    await expect(page.getByRole("heading", { name: "Infoswap" })).toBeVisible();
  });
});

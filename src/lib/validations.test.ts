import { describe, it, expect } from "vitest";
import {
  loginSchema,
  registerSchema,
  createTextItemSchema,
  updateItemSchema,
  uploadFieldsSchema,
  deleteStrategySchema,
  bulkDeleteSchema,
  changePasswordSchema,
  updateProfileSchema,
  adminUpdateUserSchema,
  deleteAccountSchema,
} from "./validations";

// ---------------------------------------------------------------------------
// loginSchema
// ---------------------------------------------------------------------------
describe("loginSchema", () => {
  it("accepts valid email and password", () => {
    const result = loginSchema.safeParse({
      email: "user@example.com",
      password: "secret123",
    });
    expect(result.success).toBe(true);
  });

  it("accepts a single-character password", () => {
    const result = loginSchema.safeParse({
      email: "user@example.com",
      password: "x",
    });
    expect(result.success).toBe(true);
  });

  it("rejects an empty password", () => {
    const result = loginSchema.safeParse({
      email: "user@example.com",
      password: "",
    });
    expect(result.success).toBe(false);
  });

  it("rejects missing password", () => {
    const result = loginSchema.safeParse({ email: "user@example.com" });
    expect(result.success).toBe(false);
  });

  it("rejects missing email", () => {
    const result = loginSchema.safeParse({ password: "secret123" });
    expect(result.success).toBe(false);
  });

  it("rejects invalid email — no @", () => {
    const result = loginSchema.safeParse({
      email: "not-an-email",
      password: "secret123",
    });
    expect(result.success).toBe(false);
  });

  it("rejects invalid email — no domain", () => {
    const result = loginSchema.safeParse({
      email: "user@",
      password: "secret123",
    });
    expect(result.success).toBe(false);
  });

  it("rejects invalid email — no local part", () => {
    const result = loginSchema.safeParse({
      email: "@example.com",
      password: "secret123",
    });
    expect(result.success).toBe(false);
  });

  it("rejects non-string email", () => {
    const result = loginSchema.safeParse({ email: 123, password: "secret" });
    expect(result.success).toBe(false);
  });

  it("rejects empty object", () => {
    const result = loginSchema.safeParse({});
    expect(result.success).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// registerSchema
// ---------------------------------------------------------------------------
describe("registerSchema", () => {
  const validInput = {
    email: "new-user@example.com",
    password: "secureP4ss",
    displayName: "Alice",
  };

  it("accepts valid registration data", () => {
    const result = registerSchema.safeParse(validInput);
    expect(result.success).toBe(true);
  });

  // -- password boundaries --------------------------------------------------
  it("rejects password shorter than 8 characters", () => {
    const result = registerSchema.safeParse({
      ...validInput,
      password: "1234567",
    });
    expect(result.success).toBe(false);
  });

  it("accepts password of exactly 8 characters", () => {
    const result = registerSchema.safeParse({
      ...validInput,
      password: "12345678",
    });
    expect(result.success).toBe(true);
  });

  it("accepts password of exactly 128 characters", () => {
    const result = registerSchema.safeParse({
      ...validInput,
      password: "a".repeat(128),
    });
    expect(result.success).toBe(true);
  });

  it("rejects password longer than 128 characters", () => {
    const result = registerSchema.safeParse({
      ...validInput,
      password: "a".repeat(129),
    });
    expect(result.success).toBe(false);
  });

  // -- displayName boundaries -----------------------------------------------
  it("rejects displayName shorter than 2 characters", () => {
    const result = registerSchema.safeParse({
      ...validInput,
      displayName: "A",
    });
    expect(result.success).toBe(false);
  });

  it("accepts displayName of exactly 2 characters", () => {
    const result = registerSchema.safeParse({
      ...validInput,
      displayName: "Al",
    });
    expect(result.success).toBe(true);
  });

  it("accepts displayName of exactly 50 characters", () => {
    const result = registerSchema.safeParse({
      ...validInput,
      displayName: "A".repeat(50),
    });
    expect(result.success).toBe(true);
  });

  it("rejects displayName longer than 50 characters", () => {
    const result = registerSchema.safeParse({
      ...validInput,
      displayName: "A".repeat(51),
    });
    expect(result.success).toBe(false);
  });

  it("trims whitespace from displayName", () => {
    const result = registerSchema.safeParse({
      ...validInput,
      displayName: "  Alice  ",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.displayName).toBe("Alice");
    }
  });

  it("accepts displayName that is only whitespace when raw length >= min (Zod v3 trim is a transform, min checks pre-trim)", () => {
    // "   " has length 3 which passes min(2), then gets trimmed to ""
    // This is a known Zod v3 behavior — trim() runs after min()
    const result = registerSchema.safeParse({
      ...validInput,
      displayName: "   ",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.displayName).toBe("");
    }
  });

  it("rejects displayName of a single space (trimmed length 0, raw length 1 < min 2)", () => {
    const result = registerSchema.safeParse({
      ...validInput,
      displayName: " ",
    });
    expect(result.success).toBe(false);
  });

  it("rejects invalid email in registration", () => {
    const result = registerSchema.safeParse({
      ...validInput,
      email: "bad-email",
    });
    expect(result.success).toBe(false);
  });

  it("rejects missing displayName", () => {
    const result = registerSchema.safeParse({
      email: validInput.email,
      password: validInput.password,
    });
    expect(result.success).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// createTextItemSchema
// ---------------------------------------------------------------------------
describe("createTextItemSchema", () => {
  it("accepts content only", () => {
    const result = createTextItemSchema.safeParse({ content: "Hello world" });
    expect(result.success).toBe(true);
  });

  it("accepts content with title and expiresAt", () => {
    const result = createTextItemSchema.safeParse({
      content: "Some text",
      title: "My title",
      expiresAt: "2026-12-31T23:59:59Z",
    });
    expect(result.success).toBe(true);
  });

  it("rejects empty content", () => {
    const result = createTextItemSchema.safeParse({ content: "" });
    expect(result.success).toBe(false);
  });

  it("rejects missing content", () => {
    const result = createTextItemSchema.safeParse({});
    expect(result.success).toBe(false);
  });

  it("accepts content at max length (100 000 chars)", () => {
    const result = createTextItemSchema.safeParse({
      content: "x".repeat(100000),
    });
    expect(result.success).toBe(true);
  });

  it("rejects content exceeding max length", () => {
    const result = createTextItemSchema.safeParse({
      content: "x".repeat(100001),
    });
    expect(result.success).toBe(false);
  });

  it("accepts title at max length (200 chars)", () => {
    const result = createTextItemSchema.safeParse({
      content: "text",
      title: "T".repeat(200),
    });
    expect(result.success).toBe(true);
  });

  it("rejects title exceeding 200 chars", () => {
    const result = createTextItemSchema.safeParse({
      content: "text",
      title: "T".repeat(201),
    });
    expect(result.success).toBe(false);
  });

  it("accepts omitted title", () => {
    const result = createTextItemSchema.safeParse({ content: "text" });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.title).toBeUndefined();
    }
  });

  it("accepts valid ISO 8601 datetime for expiresAt", () => {
    const result = createTextItemSchema.safeParse({
      content: "text",
      expiresAt: "2026-06-15T10:30:00Z",
    });
    expect(result.success).toBe(true);
  });

  it("rejects non-datetime string for expiresAt", () => {
    const result = createTextItemSchema.safeParse({
      content: "text",
      expiresAt: "next-tuesday",
    });
    expect(result.success).toBe(false);
  });

  it("rejects a date-only string for expiresAt (no time component)", () => {
    const result = createTextItemSchema.safeParse({
      content: "text",
      expiresAt: "2026-06-15",
    });
    expect(result.success).toBe(false);
  });

  it("accepts omitted expiresAt", () => {
    const result = createTextItemSchema.safeParse({ content: "text" });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.expiresAt).toBeUndefined();
    }
  });

  it("accepts a cuid parentId for a sub-entry", () => {
    const result = createTextItemSchema.safeParse({
      content: "text",
      parentId: "clh1234567890abcdefghijk",
    });
    expect(result.success).toBe(true);
  });

  it("accepts null parentId (root item)", () => {
    const result = createTextItemSchema.safeParse({ content: "text", parentId: null });
    expect(result.success).toBe(true);
  });

  it("accepts omitted parentId (root item)", () => {
    const result = createTextItemSchema.safeParse({ content: "text" });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.parentId).toBeUndefined();
    }
  });

  it("rejects a non-cuid parentId", () => {
    const result = createTextItemSchema.safeParse({ content: "text", parentId: "abc" });
    expect(result.success).toBe(false);
  });

  it("rejects a numeric parentId", () => {
    const result = createTextItemSchema.safeParse({ content: "text", parentId: 123 });
    expect(result.success).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// uploadFieldsSchema
// ---------------------------------------------------------------------------
describe("uploadFieldsSchema", () => {
  it("accepts an empty object (root upload without title)", () => {
    expect(uploadFieldsSchema.safeParse({}).success).toBe(true);
  });

  it("accepts a title and a cuid parentId", () => {
    const result = uploadFieldsSchema.safeParse({
      title: "Projekt LocSpi",
      parentId: "clh1234567890abcdefghijk",
    });
    expect(result.success).toBe(true);
  });

  it("rejects a non-cuid parentId", () => {
    expect(uploadFieldsSchema.safeParse({ parentId: "nope" }).success).toBe(false);
  });

  it("rejects a title over 200 characters", () => {
    expect(uploadFieldsSchema.safeParse({ title: "x".repeat(201) }).success).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// deleteStrategySchema
// ---------------------------------------------------------------------------
describe("deleteStrategySchema", () => {
  it("accepts cascade and promote", () => {
    expect(deleteStrategySchema.safeParse("cascade").success).toBe(true);
    expect(deleteStrategySchema.safeParse("promote").success).toBe(true);
  });

  it("rejects anything else", () => {
    expect(deleteStrategySchema.safeParse("CASCADE").success).toBe(false);
    expect(deleteStrategySchema.safeParse("").success).toBe(false);
    expect(deleteStrategySchema.safeParse(undefined).success).toBe(false);
    expect(deleteStrategySchema.safeParse("delete").success).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// updateItemSchema
// ---------------------------------------------------------------------------
describe("updateItemSchema", () => {
  it("accepts an empty object (all fields optional)", () => {
    const result = updateItemSchema.safeParse({});
    expect(result.success).toBe(true);
  });

  it("accepts partial update with content only", () => {
    const result = updateItemSchema.safeParse({ content: "Updated text" });
    expect(result.success).toBe(true);
  });

  it("accepts all fields at once", () => {
    const result = updateItemSchema.safeParse({
      content: "New content",
      title: "New title",
      isPinned: true,
      expiresAt: "2027-01-01T00:00:00Z",
    });
    expect(result.success).toBe(true);
  });

  it("rejects empty content string when provided", () => {
    const result = updateItemSchema.safeParse({ content: "" });
    expect(result.success).toBe(false);
  });

  it("rejects content exceeding max length", () => {
    const result = updateItemSchema.safeParse({
      content: "x".repeat(100001),
    });
    expect(result.success).toBe(false);
  });

  it("accepts title at max length", () => {
    const result = updateItemSchema.safeParse({ title: "T".repeat(200) });
    expect(result.success).toBe(true);
  });

  it("rejects title exceeding 200 chars", () => {
    const result = updateItemSchema.safeParse({ title: "T".repeat(201) });
    expect(result.success).toBe(false);
  });

  it("accepts null title (nullable)", () => {
    const result = updateItemSchema.safeParse({ title: null });
    expect(result.success).toBe(true);
  });

  it("strips parentId — re-parenting is not offered by the API", () => {
    // This is what makes parentId write-once, which in turn is what makes the
    // depth limit impossible to exceed through a race.
    const result = updateItemSchema.safeParse({
      isPinned: true,
      parentId: "clh1234567890abcdefghijk",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).not.toHaveProperty("parentId");
    }
  });

  it("accepts null expiresAt (nullable)", () => {
    const result = updateItemSchema.safeParse({ expiresAt: null });
    expect(result.success).toBe(true);
  });

  it("rejects invalid datetime for expiresAt", () => {
    const result = updateItemSchema.safeParse({ expiresAt: "not-a-date" });
    expect(result.success).toBe(false);
  });

  it("accepts boolean isPinned", () => {
    const result = updateItemSchema.safeParse({ isPinned: false });
    expect(result.success).toBe(true);
  });

  it("rejects non-boolean isPinned", () => {
    const result = updateItemSchema.safeParse({ isPinned: "yes" });
    expect(result.success).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// bulkDeleteSchema
// ---------------------------------------------------------------------------
describe("bulkDeleteSchema", () => {
  // A valid CUID looks like: clxxxxxxxxxxxxxxxxxxxxxxxxx (25 chars, starts with c)
  const validCuid = "clg7q1z1a0000abcdef012345";

  it("accepts a single valid CUID", () => {
    const result = bulkDeleteSchema.safeParse({ ids: [validCuid] });
    expect(result.success).toBe(true);
  });

  it("accepts multiple valid CUIDs", () => {
    const result = bulkDeleteSchema.safeParse({
      ids: [validCuid, "clg7q1z1a0001abcdef012345"],
    });
    expect(result.success).toBe(true);
  });

  it("rejects an empty ids array", () => {
    const result = bulkDeleteSchema.safeParse({ ids: [] });
    expect(result.success).toBe(false);
  });

  it("rejects missing ids field", () => {
    const result = bulkDeleteSchema.safeParse({});
    expect(result.success).toBe(false);
  });

  it("rejects non-CUID strings in ids", () => {
    const result = bulkDeleteSchema.safeParse({ ids: ["not-a-cuid"] });
    expect(result.success).toBe(false);
  });

  it("rejects numeric values in ids", () => {
    const result = bulkDeleteSchema.safeParse({ ids: [123] });
    expect(result.success).toBe(false);
  });

  it("rejects a mix of valid and invalid ids", () => {
    const result = bulkDeleteSchema.safeParse({
      ids: [validCuid, "invalid"],
    });
    expect(result.success).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// changePasswordSchema
// ---------------------------------------------------------------------------
describe("changePasswordSchema", () => {
  const validInput = {
    currentPassword: "oldpass",
    newPassword: "newSecure8",
  };

  it("accepts valid current and new password", () => {
    const result = changePasswordSchema.safeParse(validInput);
    expect(result.success).toBe(true);
  });

  it("rejects empty currentPassword", () => {
    const result = changePasswordSchema.safeParse({
      ...validInput,
      currentPassword: "",
    });
    expect(result.success).toBe(false);
  });

  it("rejects missing currentPassword", () => {
    const result = changePasswordSchema.safeParse({
      newPassword: "newSecure8",
    });
    expect(result.success).toBe(false);
  });

  it("rejects newPassword shorter than 8 characters", () => {
    const result = changePasswordSchema.safeParse({
      ...validInput,
      newPassword: "1234567",
    });
    expect(result.success).toBe(false);
  });

  it("accepts newPassword of exactly 8 characters", () => {
    const result = changePasswordSchema.safeParse({
      ...validInput,
      newPassword: "12345678",
    });
    expect(result.success).toBe(true);
  });

  it("accepts newPassword of exactly 128 characters", () => {
    const result = changePasswordSchema.safeParse({
      ...validInput,
      newPassword: "p".repeat(128),
    });
    expect(result.success).toBe(true);
  });

  it("rejects newPassword longer than 128 characters", () => {
    const result = changePasswordSchema.safeParse({
      ...validInput,
      newPassword: "p".repeat(129),
    });
    expect(result.success).toBe(false);
  });

  it("rejects missing newPassword", () => {
    const result = changePasswordSchema.safeParse({
      currentPassword: "oldpass",
    });
    expect(result.success).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// updateProfileSchema
// ---------------------------------------------------------------------------
describe("updateProfileSchema", () => {
  it("accepts megaprompt preferences on their own", () => {
    const result = updateProfileSchema.safeParse({ megapromptTarget: "gemini", megapromptReasoning: false });
    expect(result.success).toBe(true);
  });

  it("rejects an unknown megaprompt target", () => {
    expect(updateProfileSchema.safeParse({ megapromptTarget: "llama" }).success).toBe(false);
  });

  it("rejects a non-boolean reasoning flag", () => {
    expect(updateProfileSchema.safeParse({ megapromptReasoning: "yes" }).success).toBe(false);
  });

  it("accepts a valid displayName", () => {
    const result = updateProfileSchema.safeParse({ displayName: "Bob" });
    expect(result.success).toBe(true);
  });

  it("accepts an empty object (displayName is optional)", () => {
    const result = updateProfileSchema.safeParse({});
    expect(result.success).toBe(true);
  });

  it("rejects displayName shorter than 2 characters", () => {
    const result = updateProfileSchema.safeParse({ displayName: "B" });
    expect(result.success).toBe(false);
  });

  it("accepts displayName of exactly 2 characters", () => {
    const result = updateProfileSchema.safeParse({ displayName: "Bo" });
    expect(result.success).toBe(true);
  });

  it("accepts displayName of exactly 50 characters", () => {
    const result = updateProfileSchema.safeParse({
      displayName: "N".repeat(50),
    });
    expect(result.success).toBe(true);
  });

  it("rejects displayName longer than 50 characters", () => {
    const result = updateProfileSchema.safeParse({
      displayName: "N".repeat(51),
    });
    expect(result.success).toBe(false);
  });

  it("trims whitespace from displayName", () => {
    const result = updateProfileSchema.safeParse({
      displayName: "  Bob  ",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.displayName).toBe("Bob");
    }
  });

  it("accepts displayName that is only spaces when raw length >= min (Zod v3 trim runs after min)", () => {
    // "  " has length 2 which passes min(2), then gets trimmed to ""
    const result = updateProfileSchema.safeParse({ displayName: "  " });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.displayName).toBe("");
    }
  });

  it("rejects displayName of a single space (raw length 1 < min 2)", () => {
    const result = updateProfileSchema.safeParse({ displayName: " " });
    expect(result.success).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// adminUpdateUserSchema
// ---------------------------------------------------------------------------
describe("adminUpdateUserSchema", () => {
  it("accepts valid storageQuota and role", () => {
    const result = adminUpdateUserSchema.safeParse({
      storageQuota: 1024,
      role: "admin",
    });
    expect(result.success).toBe(true);
  });

  it("accepts an empty object (all fields optional)", () => {
    const result = adminUpdateUserSchema.safeParse({});
    expect(result.success).toBe(true);
  });

  it("accepts storageQuota alone", () => {
    const result = adminUpdateUserSchema.safeParse({ storageQuota: 500 });
    expect(result.success).toBe(true);
  });

  it("accepts role alone", () => {
    const result = adminUpdateUserSchema.safeParse({ role: "user" });
    expect(result.success).toBe(true);
  });

  it("accepts role 'admin'", () => {
    const result = adminUpdateUserSchema.safeParse({ role: "admin" });
    expect(result.success).toBe(true);
  });

  it("rejects invalid role value", () => {
    const result = adminUpdateUserSchema.safeParse({ role: "superadmin" });
    expect(result.success).toBe(false);
  });

  it("rejects storageQuota of zero (must be positive)", () => {
    const result = adminUpdateUserSchema.safeParse({ storageQuota: 0 });
    expect(result.success).toBe(false);
  });

  it("rejects negative storageQuota", () => {
    const result = adminUpdateUserSchema.safeParse({ storageQuota: -100 });
    expect(result.success).toBe(false);
  });

  it("rejects non-integer storageQuota", () => {
    const result = adminUpdateUserSchema.safeParse({ storageQuota: 10.5 });
    expect(result.success).toBe(false);
  });

  it("accepts storageQuota of 1 (minimum positive integer)", () => {
    const result = adminUpdateUserSchema.safeParse({ storageQuota: 1 });
    expect(result.success).toBe(true);
  });

  it("rejects string storageQuota", () => {
    const result = adminUpdateUserSchema.safeParse({ storageQuota: "1024" });
    expect(result.success).toBe(false);
  });
});

describe("deleteAccountSchema", () => {
  it("accepts a password", () => {
    const result = deleteAccountSchema.safeParse({ password: "hunter2" });
    expect(result.success).toBe(true);
  });

  it("rejects a missing password", () => {
    // The endpoint used to accept a bare DELETE with nothing but a cookie.
    expect(deleteAccountSchema.safeParse({}).success).toBe(false);
  });

  it("rejects an empty password", () => {
    expect(deleteAccountSchema.safeParse({ password: "" }).success).toBe(false);
  });

  it("rejects a null body", () => {
    expect(deleteAccountSchema.safeParse(null).success).toBe(false);
  });

  it("rejects a non-string password", () => {
    expect(deleteAccountSchema.safeParse({ password: 12345 }).success).toBe(false);
  });
});

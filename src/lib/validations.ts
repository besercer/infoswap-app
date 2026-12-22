import { z } from "zod";
import { MEGAPROMPT_TARGETS } from "@/lib/megaprompt/targets";

export const loginSchema = z.object({
  email: z.string().email("Ungültige E-Mail-Adresse"),
  password: z.string().min(1, "Passwort ist erforderlich"),
});

export const registerSchema = z.object({
  email: z.string().email("Ungültige E-Mail-Adresse"),
  password: z
    .string()
    .min(8, "Passwort muss mindestens 8 Zeichen lang sein")
    .max(128, "Passwort darf maximal 128 Zeichen lang sein"),
  displayName: z
    .string()
    .min(2, "Name muss mindestens 2 Zeichen lang sein")
    .max(50, "Name darf maximal 50 Zeichen lang sein")
    .trim(),
});

export const createTextItemSchema = z.object({
  content: z.string().min(1, "Inhalt darf nicht leer sein").max(100000, "Inhalt zu lang"),
  title: z.string().max(200, "Titel zu lang").optional(),
  expiresAt: z.string().datetime().optional(),
  parentId: z.string().cuid("Ungültige ID des übergeordneten Eintrags").nullish(),
});

/**
 * Deliberately WITHOUT parentId: re-parenting is not offered by the API, and Zod
 * strips unknown keys, so parentId is write-once. Do not add .strict() — that
 * would reject requests that tolerant clients send today.
 */
export const updateItemSchema = z.object({
  content: z.string().min(1).max(100000).optional(),
  title: z.string().max(200).nullable().optional(),
  isPinned: z.boolean().optional(),
  expiresAt: z.string().datetime().nullable().optional(),
});

/** Non-file fields of the multipart upload body. */
export const uploadFieldsSchema = z.object({
  title: z.string().max(200, "Titel zu lang").optional(),
  parentId: z.string().cuid("Ungültige ID des übergeordneten Eintrags").nullish(),
});

/**
 * How to treat sub-entries when deleting an item that has them.
 * `cascade` removes the whole subtree, `promote` lifts the children one level up.
 */
export const deleteStrategySchema = z.enum(["cascade", "promote"]);

export const bulkDeleteSchema = z.object({
  ids: z.array(z.string().cuid()).min(1, "Mindestens eine ID erforderlich"),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Aktuelles Passwort ist erforderlich"),
  newPassword: z
    .string()
    .min(8, "Neues Passwort muss mindestens 8 Zeichen lang sein")
    .max(128, "Passwort darf maximal 128 Zeichen lang sein"),
});

/**
 * Deleting the account requires the password again, not just a valid cookie.
 * An unattended session is otherwise one request away from destroying everything.
 */
export const deleteAccountSchema = z.object({
  password: z.string().min(1, "Passwort ist erforderlich"),
});

export const updateProfileSchema = z.object({
  displayName: z
    .string()
    .min(2, "Name muss mindestens 2 Zeichen lang sein")
    .max(50, "Name darf maximal 50 Zeichen lang sein")
    .trim()
    .optional(),
  megapromptTarget: z.enum(MEGAPROMPT_TARGETS).optional(),
  megapromptReasoning: z.boolean().optional(),
});

export const adminUpdateUserSchema = z.object({
  storageQuota: z.number().int().positive().optional(),
  role: z.enum(["user", "admin"]).optional(),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type CreateTextItemInput = z.infer<typeof createTextItemSchema>;
export type UpdateItemInput = z.infer<typeof updateItemSchema>;
export type DeleteStrategy = z.infer<typeof deleteStrategySchema>;

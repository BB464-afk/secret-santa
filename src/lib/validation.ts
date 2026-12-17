import { z } from "zod";
import { ALLOWED_EMAIL_DOMAIN, SUPER_ADMIN_EMAIL } from "./constants";

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Strictly validates that an email address belongs exactly to @hiddenbrains.in
 * (no subdomains, no lookalikes, no Gmail/personal domains).
 */
export function isValidCompanyEmail(email: string): boolean {
  const normalized = normalizeEmail(email);
  const parsed = z.string().email().safeParse(normalized);
  if (!parsed.success) return false;

  const atIndex = normalized.lastIndexOf("@");
  if (atIndex <= 0) return false;

  const localPart = normalized.slice(0, atIndex);
  const domainPart = normalized.slice(atIndex + 1);

  if (!localPart || localPart.includes("..")) return false;
  return domainPart === ALLOWED_EMAIL_DOMAIN;
}

export function isSuperAdminEmail(email: string): boolean {
  return isValidCompanyEmail(email) && normalizeEmail(email) === SUPER_ADMIN_EMAIL;
}

/**
 * Validates product wishlist URLs:
 * - Only allows https:// URLs
 * - Rejects javascript:, data:, vbscript:, file:, http:, ftp:, etc.
 */
export function validateWishlistUrl(rawUrl: string): {
  valid: boolean;
  normalizedUrl?: string;
  error?: string;
} {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, error: "Product URL cannot be empty." };
  }
  if (trimmed.length > 2048) {
    return { valid: false, error: "Product URL is too long (max 2048 characters)." };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      error: "Enter a valid HTTPS product link (e.g., https://www.amazon.in/...).",
    };
  }

  if (parsed.protocol !== "https:") {
    return {
      valid: false,
      error: "Only secure HTTPS product links are permitted.",
    };
  }

  if (!parsed.hostname || !parsed.hostname.includes(".")) {
    return { valid: false, error: "Enter a valid product website URL." };
  }

  return { valid: true, normalizedUrl: parsed.toString() };
}

/**
 * Strips potentially dangerous control characters and trims strings.
 */
export function sanitizeText(value: string, maxLength = 2000): string {
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim()
    .slice(0, maxLength);
}

/**
 * Prevents CSV / Excel spreadsheet formula injection (=, +, -, @, tab, CR).
 */
export function sanitizeSpreadsheetCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  const str = String(value);
  if (str.length === 0) return "";
  const firstChar = str[0];
  if (
    firstChar === "=" ||
    firstChar === "+" ||
    firstChar === "-" ||
    firstChar === "@" ||
    firstChar === "\t" ||
    firstChar === "\r"
  ) {
    return `'${str}`;
  }
  return str;
}

export const companyEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email("Enter a valid email address.")
  .refine(isValidCompanyEmail, {
    message: `Only official @${ALLOWED_EMAIL_DOMAIN} company email addresses are permitted.`,
  });

export const wishlistLinkSchema = z.object({
  title: z
    .string()
    .max(120, "Product title must be 120 characters or fewer.")
    .optional()
    .default("")
    .transform((v) => sanitizeText(v, 120)),
  url: z
    .string()
    .trim()
    .superRefine((val, ctx) => {
      const check = validateWishlistUrl(val);
      if (!check.valid) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: check.error || "Invalid product URL.",
        });
      }
    })
    .transform((val) => validateWishlistUrl(val).normalizedUrl || val),
});

export const submitResponseSchema = z
  .object({
    availability: z.enum(["AVAILABLE", "UNAVAILABLE"]),
    categoryIds: z.array(z.string().min(1).max(80)).max(50).optional().default([]),
    notes: z
      .string()
      .max(2000, "Note for Santa must be 2000 characters or fewer.")
      .optional()
      .default("")
      .transform((v) => sanitizeText(v, 2000)),
    wishlistLinks: z
      .array(wishlistLinkSchema)
      .max(15, "You can add up to 15 wishlist links.")
      .optional()
      .default([]),
  })
  .superRefine((data, ctx) => {
    if (data.availability === "AVAILABLE" && data.categoryIds.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["categoryIds"],
        message: "Please select at least one gift preference category.",
      });
    }
  });

export const employeeCreateSchema = z.object({
  employeeCode: z
    .string()
    .trim()
    .min(1, "Employee ID is required.")
    .max(40, "Employee ID must be 40 characters or fewer.")
    .transform((v) => sanitizeText(v, 40)),
  name: z
    .string()
    .trim()
    .min(2, "Employee name must be at least 2 characters.")
    .max(120, "Employee name must be 120 characters or fewer.")
    .transform((v) => sanitizeText(v, 120)),
  email: companyEmailSchema,
  department: z
    .string()
    .max(80, "Department must be 80 characters or fewer.")
    .nullable()
    .optional()
    .transform((v) => (v ? sanitizeText(v, 80) || null : null)),
  active: z.boolean().optional().default(true),
  invited: z.boolean().optional().default(true),
});

export const employeeUpdateSchema = employeeCreateSchema.partial().refine(
  (data) => Object.keys(data).length > 0,
  { message: "At least one field must be provided for update." }
);

export const manualAssignmentSchema = z.object({
  giverEmployeeId: z.string().min(1),
  recipientEmployeeId: z.string().min(1),
  allowDuplicateOverride: z.boolean().optional().default(false),
  overrideReason: z
    .string()
    .max(500)
    .optional()
    .default("")
    .transform((v) => sanitizeText(v, 500)),
  confirmReassign: z.boolean().optional().default(false),
});

export const eventSettingsUpdateSchema = z.object({
  name: z
    .string()
    .trim()
    .min(3)
    .max(120)
    .transform((v) => sanitizeText(v, 120))
    .optional(),
  eventDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Event date must be YYYY-MM-DD.")
    .optional(),
  timezone: z
    .string()
    .trim()
    .min(2)
    .max(64)
    .transform((v) => sanitizeText(v, 64))
    .optional(),
  giftBudgetInr: z
    .number()
    .int()
    .min(1)
    .max(1000000)
    .nullable()
    .optional(),
  submissionDeadline: z.string().nullable().optional(),
  registrationOpen: z.boolean().optional(),
  editingOpen: z.boolean().optional(),
  invitedOnlyMode: z.boolean().optional(),
  messageTemplate: z
    .string()
    .min(20)
    .max(4000)
    .optional(),
  instructions: z
    .string()
    .max(2000)
    .transform((v) => sanitizeText(v, 2000))
    .optional(),
});

export const giftCategorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .transform((v) => sanitizeText(v, 80)),
  description: z
    .string()
    .max(200)
    .optional()
    .default("")
    .transform((v) => sanitizeText(v, 200)),
  iconKey: z
    .string()
    .trim()
    .min(1)
    .max(40)
    .optional()
    .default("gift"),
  sortOrder: z.number().int().min(0).max(999).optional().default(100),
  active: z.boolean().optional().default(true),
});

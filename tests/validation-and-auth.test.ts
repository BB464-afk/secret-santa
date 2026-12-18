import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { FilePersistenceAdapter } from "@/lib/db/adapters";
import { SecretSantaRepository } from "@/lib/db/repository";
import {
  isSuperAdminEmail,
  isValidCompanyEmail,
  normalizeEmail,
  sanitizeSpreadsheetCell,
  submitResponseSchema,
  validateWishlistUrl,
} from "@/lib/validation";
import { normalizePrivateKey } from "@/lib/firebase-env";
import { verifySuperAdminPassword } from "@/lib/admin-auth";

describe("Company email domain & Super Admin validation", () => {
  it("accepts verified @hiddenbrains.in emails case-insensitively", () => {
    expect(isValidCompanyEmail("Aarav.Patel@hiddenbrains.in")).toBe(true);
    expect(isValidCompanyEmail("  bhoomi.barot@HIDDENBRAINS.IN ")).toBe(true);
    expect(normalizeEmail("  Bhoomi.Barot@HiddenBrains.In ")).toBe(
      "bhoomi.barot@hiddenbrains.in"
    );
  });

  it("rejects Gmail, personal, subdomain, and lookalike domains", () => {
    expect(isValidCompanyEmail("user@gmail.com")).toBe(false);
    expect(isValidCompanyEmail("user@yahoo.com")).toBe(false);
    expect(isValidCompanyEmail("user@sub.hiddenbrains.in")).toBe(false);
    expect(isValidCompanyEmail("user@hiddenbrains.in.evil.com")).toBe(false);
    expect(isValidCompanyEmail("user@myhiddenbrains.in")).toBe(false);
    expect(isValidCompanyEmail("user@hiddenbrains.com")).toBe(false);
    expect(isValidCompanyEmail("invalid-email")).toBe(false);
  });

  it("recognizes only bhoomi.barot@hiddenbrains.in as Super Admin", () => {
    expect(isSuperAdminEmail("bhoomi.barot@hiddenbrains.in")).toBe(true);
    expect(isSuperAdminEmail("BHOOMI.BAROT@hiddenbrains.in")).toBe(true);
    expect(isSuperAdminEmail("someone.else@hiddenbrains.in")).toBe(false);
    expect(isSuperAdminEmail("bhoomi.barot@gmail.com")).toBe(false);
  });
});

describe("Wishlist URL & response payload validation", () => {
  it("accepts valid HTTPS Amazon and Flipkart URLs", () => {
    const amazon = validateWishlistUrl("https://www.amazon.in/dp/B09XS7JWHH");
    const flipkart = validateWishlistUrl("https://www.flipkart.com/item/p/123");
    expect(amazon.valid).toBe(true);
    expect(flipkart.valid).toBe(true);
  });

  it("rejects unsafe protocols and non-HTTPS URLs", () => {
    expect(validateWishlistUrl("javascript:alert(1)").valid).toBe(false);
    expect(validateWishlistUrl("data:text/html,<script>alert(1)</script>").valid).toBe(false);
    expect(validateWishlistUrl("http://www.amazon.in/dp/123").valid).toBe(false);
    expect(validateWishlistUrl("file:///etc/passwd").valid).toBe(false);
    expect(validateWishlistUrl("not-a-url").valid).toBe(false);
  });

  it("requires at least one category when AVAILABLE, but allows empty categories when UNAVAILABLE", () => {
    const availFail = submitResponseSchema.safeParse({
      availability: "AVAILABLE",
      categoryIds: [],
      notes: "",
      wishlistLinks: [],
    });
    expect(availFail.success).toBe(false);

    const unavailOk = submitResponseSchema.safeParse({
      availability: "UNAVAILABLE",
      categoryIds: [],
      notes: "",
      wishlistLinks: [],
    });
    expect(unavailOk.success).toBe(true);

    const unavailWithWishlistOk = submitResponseSchema.safeParse({
      availability: "UNAVAILABLE",
      categoryIds: ["coffee-tea-mugs"],
      notes: "I'll be travelling on Dec 25",
      wishlistLinks: [{ title: "Mug", url: "https://www.amazon.in/dp/B0123" }],
    });
    expect(unavailWithWishlistOk.success).toBe(true);
  });
});

describe("Spreadsheet formula injection sanitization", () => {
  it("prefixes formula-triggering characters with a single quote", () => {
    expect(sanitizeSpreadsheetCell("=CMD('calc')")).toBe("'=CMD('calc')");
    expect(sanitizeSpreadsheetCell("+1234")).toBe("'+1234");
    expect(sanitizeSpreadsheetCell("-1+1")).toBe("'-1+1");
    expect(sanitizeSpreadsheetCell("@SUM(A1:A2)")).toBe("'@SUM(A1:A2)");
    expect(sanitizeSpreadsheetCell("\t=1+1")).toBe("'\t=1+1");
    expect(sanitizeSpreadsheetCell("Normal Note")).toBe("Normal Note");
  });
});

describe("FilePersistenceAdapter durability", () => {
  it("persists employees and responses across fresh adapter instances", async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "hb-ss-test-"));
    const dbFile = path.join(tmpDir, "store.json");
    try {
      const repo1 = new SecretSantaRepository(new FilePersistenceAdapter(dbFile));
      const { employee } = await repo1.resolveOrProvisionEmployeeOnLogin({
        uid: "email:aarav.patel@hiddenbrains.in",
        email: "aarav.patel@hiddenbrains.in",
        name: "Aarav Patel",
        photoURL: null,
        role: "EMPLOYEE",
      });
      expect(employee).not.toBeNull();

      // New instance reading same file from disk
      const repo2 = new SecretSantaRepository(new FilePersistenceAdapter(dbFile));
      const loaded = await repo2.getEmployeeByEmail("aarav.patel@hiddenbrains.in");
      expect(loaded?.name).toBe("Aarav Patel");
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });

  it("normalizes Firebase private keys wrapped in quotes or escaped newlines", () => {
    const raw = '"-----BEGIN PRIVATE KEY-----\\nABC\\n-----END PRIVATE KEY-----\\n"';
    expect(normalizePrivateKey(raw)).toBe(
      "-----BEGIN PRIVATE KEY-----\nABC\n-----END PRIVATE KEY-----\n"
    );
  });

  it("verifies the Super Admin organizer password strictly with scrypt", () => {
    expect(verifySuperAdminPassword("Firstsnow1234@#")).toBe(true);
    expect(verifySuperAdminPassword("firstsnow1234@#")).toBe(false);
    expect(verifySuperAdminPassword("Firstsnow1234")).toBe(false);
    expect(verifySuperAdminPassword("")).toBe(false);
  });
});

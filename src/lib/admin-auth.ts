import { scryptSync, timingSafeEqual } from "node:crypto";

const DEFAULT_ADMIN_PASSWORD_SALT = "9df8a8cc063e29dabb3cbb14368bb178";
const DEFAULT_ADMIN_PASSWORD_HASH =
  "20ee3e91b293988acdb5e1077f2b9d274503831b7f3a56b7d0ea0ccfaada3b97fdb30e20232bf4a2a3233f254771efa9b3e0445ba36975296b26f94cc541072d";

export function verifySuperAdminPassword(candidate: string): boolean {
  if (!candidate || typeof candidate !== "string") return false;

  const envPassword = process.env.SUPER_ADMIN_PASSWORD;
  if (envPassword) {
    const a = Buffer.from(candidate, "utf8");
    const b = Buffer.from(envPassword, "utf8");
    return a.length === b.length && timingSafeEqual(a, b);
  }

  const derived = scryptSync(candidate, DEFAULT_ADMIN_PASSWORD_SALT, 64);
  const expected = Buffer.from(DEFAULT_ADMIN_PASSWORD_HASH, "hex");
  return derived.length === expected.length && timingSafeEqual(derived, expected);
}

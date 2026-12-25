import "dotenv/config";
import type { SignOptions } from "jsonwebtoken";

const secret = process.env.JWT_SECRET;

if (!secret) {
  throw new Error("JWT_SECRET is not configured");
}

export function resolveJwtExpiresIn(value: string | undefined): NonNullable<SignOptions["expiresIn"]> {
  const trimmed = value?.trim();
  if (!trimmed) return "1d";
  if (/^\d+$/.test(trimmed)) return Number(trimmed);
  if (/^\d+(?:ms|s|m|h|d|w|y)$/i.test(trimmed)) {
    return trimmed as NonNullable<SignOptions["expiresIn"]>;
  }
  throw new Error(`Invalid JWT_EXPIRES_IN value: ${trimmed}`);
}

export const jwtSecret = secret;
export const jwtExpiresIn = resolveJwtExpiresIn(process.env.JWT_EXPIRES_IN);

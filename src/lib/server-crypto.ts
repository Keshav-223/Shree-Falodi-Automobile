import crypto from "node:crypto";

export const SESSION_COOKIE_NAME = "sfa_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

/** Normalize an employee email address cleanly for consistent lookup. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Validate basic email format and non-empty length. */
export function isValidEmail(email: string): boolean {
  const normalized = normalizeEmail(email);
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized);
}

/** Hash a password with a per-user random salt via scrypt. */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

/** Verify a candidate password against a stored salt:hash using constant-time comparison. */
export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  const salt = parts[0];
  const expectedHex = parts[1];
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, "hex");
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

/** Derive a server-side signing secret without storing any hardcoded credential in code. */
export function generateRuntimeSecret(): string {
  return crypto.randomBytes(32).toString("hex");
}

/** Sign an opaque session ID with HMAC-SHA256. */
export function signSessionToken(sessionId: string, secret: string): string {
  const sig = crypto.createHmac("sha256", secret).update(sessionId).digest("base64url");
  return `${sessionId}.${sig}`;
}

/** Verify an incoming HMAC-signed session token and extract its session ID. */
export function verifySessionToken(token: string, secret: string): string | null {
  const dotIdx = token.lastIndexOf(".");
  if (dotIdx <= 0) return null;
  const sessionId = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!sessionId || !sig) return null;
  try {
    const expected = crypto.createHmac("sha256", secret).update(sessionId).digest("base64url");
    const sigBuf = Buffer.from(sig, "utf8");
    const expBuf = Buffer.from(expected, "utf8");
    if (sigBuf.length !== expBuf.length) return null;
    return crypto.timingSafeEqual(sigBuf, expBuf) ? sessionId : null;
  } catch {
    return null;
  }
}

/** Parse a specific cookie value from a Cookie header. */
export function readCookieValue(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(";");
  for (const part of parts) {
    const eqIdx = part.indexOf("=");
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    if (key !== name) continue;
    const rawVal = part.slice(eqIdx + 1).trim();
    try {
      return decodeURIComponent(rawVal);
    } catch {
      return rawVal;
    }
  }
  return null;
}

/** Format an HttpOnly session Set-Cookie header respecting HTTPS connections. */
export function buildSessionCookieHeader(
  token: string | null,
  requestUrl: string,
  maxAgeSeconds = SESSION_TTL_SECONDS,
): string {
  let isHttps = false;
  try {
    isHttps = new URL(requestUrl).protocol === "https:";
  } catch {
    isHttps = false;
  }
  const value = token ? encodeURIComponent(token) : "";
  const age = token ? maxAgeSeconds : 0;
  const flags = [
    `${SESSION_COOKIE_NAME}=${value}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${age}`,
  ];
  if (isHttps) flags.push("Secure");
  return flags.join("; ");
}

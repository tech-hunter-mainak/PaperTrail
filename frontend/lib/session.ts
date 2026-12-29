import "server-only";
import crypto from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

const SESSION_COOKIE_NAME = "papertrail_team_session";
const SESSION_TTL_SECONDS = 60 * 60 * 8; // 8 hours

interface SessionPayload {
  role: "team";
  exp: number;
}

function constantTimeMatch(a: string, b: string): boolean {
  if (a.length === 0 || b.length === 0) {
    return false;
  }
  const digestA = crypto.createHash("sha256").update(a, "utf8").digest();
  const digestB = crypto.createHash("sha256").update(b, "utf8").digest();
  const equalDigests = crypto.timingSafeEqual(digestA, digestB);
  return equalDigests && a.length === b.length;
}

function signPayload(payloadBase64Url: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(payloadBase64Url, "utf8").digest("base64url");
}

export function verifyTeamPasscode(providedPasscode: string): boolean {
  const expectedPasscode = process.env.TEAM_PASSCODE;
  if (!expectedPasscode || expectedPasscode.length === 0) {
    return false;
  }
  return constantTimeMatch(providedPasscode, expectedPasscode);
}

export function createSessionToken(secret: string): { token: string; expiresAt: Date } {
  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
  const payload: SessionPayload = { role: "team", exp };
  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const signature = signPayload(encodedPayload, secret);
  return {
    token: `${encodedPayload}.${signature}`,
    expiresAt: new Date(exp * 1000),
  };
}

export function verifySessionToken(token: string, secret: string): boolean {
  if (!secret || secret.length === 0 || !token) {
    return false;
  }

  const parts = token.split(".");
  if (parts.length !== 2) {
    return false;
  }

  const [encodedPayload, providedSignature] = parts;
  if (!encodedPayload || !providedSignature) {
    return false;
  }

  const expectedSignature = signPayload(encodedPayload, secret);
  if (!constantTimeMatch(providedSignature, expectedSignature)) {
    return false;
  }

  try {
    const rawJson = Buffer.from(encodedPayload, "base64url").toString("utf8");
    const parsed = JSON.parse(rawJson) as Partial<SessionPayload>;
    if (parsed.role !== "team" || typeof parsed.exp !== "number") {
      return false;
    }
    const nowSeconds = Math.floor(Date.now() / 1000);
    return parsed.exp > nowSeconds;
  } catch {
    return false;
  }
}

export async function setTeamSessionCookie(): Promise<void> {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length === 0) {
    throw new Error("SESSION_SECRET environment variable is not configured.");
  }

  const { token, expiresAt } = createSessionToken(secret);
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
    expires: expiresAt,
  });
}

export async function clearTeamSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function hasValidTeamSession(): Promise<boolean> {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length === 0) {
    return false;
  }

  const cookieStore = await cookies();
  const cookie = cookieStore.get(SESSION_COOKIE_NAME);
  if (!cookie?.value) {
    return false;
  }

  return verifySessionToken(cookie.value, secret);
}

export async function requireTeamSession(): Promise<void> {
  const authenticated = await hasValidTeamSession();
  if (!authenticated) {
    redirect("/team/login");
  }
}

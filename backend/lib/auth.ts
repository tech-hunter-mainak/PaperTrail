import crypto from "node:crypto";
import { NextResponse } from "next/server";

export function errorResponse(status: number, code: string, message: string): NextResponse {
  return NextResponse.json(
    {
      error: {
        code,
        message,
      },
    },
    {
      status,
      headers: { "Cache-Control": "no-store" },
    }
  );
}

export function jsonResponse<T>(data: T, status: number = 200): NextResponse {
  return NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export function verifyApiKey(
  providedKey: string | null,
  expectedKey: string | undefined = process.env.API_KEY
): boolean {
  if (!expectedKey || expectedKey.length === 0) {
    return false;
  }
  if (!providedKey || providedKey.length === 0) {
    return false;
  }

  const providedDigest = crypto.createHash("sha256").update(providedKey, "utf8").digest();
  const expectedDigest = crypto.createHash("sha256").update(expectedKey, "utf8").digest();
  const digestsMatch = crypto.timingSafeEqual(providedDigest, expectedDigest);

  return digestsMatch && providedKey.length === expectedKey.length;
}

export function requireApiKey(request: Request): NextResponse | null {
  const headerKey = request.headers.get("x-api-key");
  if (!verifyApiKey(headerKey)) {
    return errorResponse(401, "UNAUTHORIZED", "Invalid or missing API key.");
  }
  return null;
}

export async function parseJsonBody(
  request: Request
): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; response: NextResponse }> {
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {
        ok: false,
        response: errorResponse(400, "INVALID_JSON", "Request body must be a JSON object."),
      };
    }
    return { ok: true, data: parsed as Record<string, unknown> };
  } catch {
    return {
      ok: false,
      response: errorResponse(400, "INVALID_JSON", "Request body must be valid JSON."),
    };
  }
}

function inspectConfiguredDbHost(): string | null {
  const raw =
    process.env.DATABASE_URL?.trim() ||
    process.env.POSTGRES_PRISMA_URL?.trim() ||
    process.env.POSTGRES_URL?.trim();
  if (!raw) {
    return null;
  }
  try {
    return new URL(raw).hostname.toLowerCase();
  } catch {
    return "invalid-url";
  }
}

export function handleApiError(
  error: unknown,
  options: { publicEndpoint?: boolean } = {}
): NextResponse {
  console.error("[PaperTrail API error]", error);

  if (options.publicEndpoint) {
    return errorResponse(
      503,
      "SERVICE_UNAVAILABLE",
      "Order status lookup is temporarily unavailable. Please try again shortly."
    );
  }

  const rawMessage = error instanceof Error ? error.message : String(error);
  const dbHost = inspectConfiguredDbHost();

  if (!dbHost || rawMessage.includes("DATABASE_URL environment variable is not set")) {
    return errorResponse(
      503,
      "DATABASE_URL_MISSING",
      "DATABASE_URL is not set on the backend server. Add DATABASE_URL in your Vercel Backend project's Environment Variables and redeploy."
    );
  }

  if (
    process.env.VERCEL &&
    (dbHost === "localhost" || dbHost === "127.0.0.1" || dbHost === "::1" || dbHost === "[::1]")
  ) {
    return errorResponse(
      503,
      "DATABASE_URL_LOCALHOST_ON_VERCEL",
      "DATABASE_URL on Vercel points to localhost/127.0.0.1. Replace it in Vercel Backend Environment Variables with your hosted Supabase Transaction Pooler URI (port 6543) and redeploy."
    );
  }

  if (dbHost.startsWith("db.") && dbHost.endsWith(".supabase.co")) {
    return errorResponse(
      503,
      "SUPABASE_DIRECT_HOST_IPV6_ONLY",
      `DATABASE_URL is using Supabase's direct IPv6 host (${dbHost}), which Vercel cannot reach over IPv4. Use Supabase's Transaction Pooler URI (aws-0-<region>.pooler.supabase.com:6543) instead and redeploy.`
    );
  }

  if (
    rawMessage.includes("does not exist in the current database") ||
    (rawMessage.includes("relation") && rawMessage.includes("does not exist"))
  ) {
    return errorResponse(
      503,
      "DATABASE_NOT_MIGRATED",
      "Connected to PostgreSQL, but database tables do not exist yet. Run `pnpm run db:migrate` and `ALLOW_REMOTE_SEED=true pnpm run db:seed` against your hosted Supabase database."
    );
  }

  if (
    rawMessage.includes("Can't reach database server") ||
    rawMessage.includes("ECONNREFUSED") ||
    rawMessage.includes("ENOTFOUND") ||
    rawMessage.includes("ETIMEDOUT") ||
    rawMessage.includes("Connection terminated") ||
    rawMessage.includes("certificate")
  ) {
    return errorResponse(
      503,
      "DATABASE_UNAVAILABLE",
      `Cannot connect to PostgreSQL host "${dbHost}". Check your DATABASE_URL password/host in Vercel (or start Docker Desktop locally and run \`pnpm --dir backend run setup\`).`
    );
  }

  return errorResponse(500, "INTERNAL_ERROR", "An unexpected server error occurred.");
}

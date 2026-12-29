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

  if (
    rawMessage.includes("Can't reach database server") ||
    rawMessage.includes("ECONNREFUSED") ||
    rawMessage.includes("Connection terminated") ||
    rawMessage.includes("DATABASE_URL")
  ) {
    return errorResponse(
      503,
      "DATABASE_UNAVAILABLE",
      "Cannot reach the PostgreSQL database. Start Docker Desktop and run `pnpm --dir backend run setup`, or update DATABASE_URL in backend/.env."
    );
  }

  if (rawMessage.includes("does not exist in the current database")) {
    return errorResponse(
      503,
      "DATABASE_NOT_MIGRATED",
      "Database tables are missing. Run `pnpm --dir backend run db:migrate` and `pnpm --dir backend run db:seed`."
    );
  }

  return errorResponse(500, "INTERNAL_ERROR", "An unexpected server error occurred.");
}

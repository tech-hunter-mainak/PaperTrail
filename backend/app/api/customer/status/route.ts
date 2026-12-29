import { NextResponse } from "next/server";
import {
  errorResponse,
  handleApiError,
  jsonResponse,
  parseJsonBody,
  requireApiKey,
} from "@/lib/auth";
import { getDb } from "@/lib/db";
import { buildCustomerStatus, normaliseEmail, normaliseReference } from "@/lib/rules";

const CUSTOMER_NOT_FOUND = () =>
  errorResponse(
    404,
    "ORDER_NOT_FOUND",
    "We could not find an order matching that reference and email."
  );

export async function POST(request: Request): Promise<NextResponse> {
  const authError = requireApiKey(request);
  if (authError) {
    return authError;
  }

  const parsed = await parseJsonBody(request);
  if (!parsed.ok) {
    return parsed.response;
  }

  const rawReference = parsed.data.reference;
  const rawEmail = parsed.data.email;

  if (typeof rawReference !== "string" || rawReference.trim().length === 0) {
    return errorResponse(400, "INVALID_INPUT", "Order reference is required.");
  }

  if (typeof rawEmail !== "string" || rawEmail.trim().length === 0) {
    return errorResponse(400, "INVALID_INPUT", "Email address is required.");
  }

  const reference = normaliseReference(rawReference);
  const email = normaliseEmail(rawEmail);

  try {
    const db = getDb();
    const order = await db.order.findUnique({
      where: { reference },
    });

    if (!order || normaliseEmail(order.email) !== email) {
      return CUSTOMER_NOT_FOUND();
    }

    return jsonResponse(buildCustomerStatus(order));
  } catch (error) {
    return handleApiError(error, { publicEndpoint: true });
  }
}

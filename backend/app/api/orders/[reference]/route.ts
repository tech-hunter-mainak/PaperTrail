import { NextResponse } from "next/server";
import { errorResponse, handleApiError, jsonResponse, requireApiKey } from "@/lib/auth";
import { getAppToday } from "@/lib/dates";
import { getOrderDetailByReference } from "@/lib/orders-service";
import { normaliseReference } from "@/lib/rules";

interface RouteContext {
  params: Promise<{ reference: string }>;
}

export async function GET(request: Request, context: RouteContext): Promise<NextResponse> {
  const authError = requireApiKey(request);
  if (authError) {
    return authError;
  }

  const { reference } = await context.params;
  const normalised = normaliseReference(reference);
  if (!normalised) {
    return errorResponse(400, "INVALID_INPUT", "Order reference is required.");
  }

  try {
    const today = getAppToday();
    const order = await getOrderDetailByReference(normalised, today);
    if (!order) {
      return errorResponse(404, "NOT_FOUND", `Order ${normalised} was not found.`);
    }

    return jsonResponse({ today, order });
  } catch (error) {
    return handleApiError(error);
  }
}

import { NextResponse } from "next/server";
import {
  errorResponse,
  handleApiError,
  jsonResponse,
  parseJsonBody,
  requireApiKey,
} from "@/lib/auth";
import { getAppToday } from "@/lib/dates";
import { mutateOrderStage } from "@/lib/orders-service";

interface RouteContext {
  params: Promise<{ reference: string }>;
}

export async function POST(request: Request, context: RouteContext): Promise<NextResponse> {
  const authError = requireApiKey(request);
  if (authError) {
    return authError;
  }

  const parsed = await parseJsonBody(request);
  if (!parsed.ok) {
    return parsed.response;
  }

  const { reference } = await context.params;

  try {
    const today = getAppToday();
    const outcome = await mutateOrderStage({
      rawReference: reference,
      action: "HOLD",
      actorName: parsed.data.actorName,
      expectedStage: parsed.data.expectedStage,
      reason: parsed.data.reason,
      today,
    });

    if (!outcome.ok) {
      return errorResponse(outcome.status, outcome.code, outcome.message);
    }

    return jsonResponse({ today, order: outcome.order });
  } catch (error) {
    return handleApiError(error);
  }
}

import { NextResponse } from "next/server";
import { errorResponse, handleApiError, jsonResponse, requireApiKey } from "@/lib/auth";
import { getAppToday } from "@/lib/dates";
import { getDb } from "@/lib/db";
import { toOrderRecord } from "@/lib/orders-service";
import { enrichOrders, isStage } from "@/lib/rules";

const ALLOWED_FILTER_FLAGS = new Set(["LATE", "AT_RISK"]);

export async function GET(request: Request): Promise<NextResponse> {
  const authError = requireApiKey(request);
  if (authError) {
    return authError;
  }

  const url = new URL(request.url);
  const rawStage = url.searchParams.get("stage")?.trim() ?? "";
  const rawFlag = url.searchParams.get("flag")?.trim() ?? "";

  if (rawStage && !isStage(rawStage)) {
    return errorResponse(400, "INVALID_STAGE", `Invalid stage filter: "${rawStage}".`);
  }

  if (rawFlag && !ALLOWED_FILTER_FLAGS.has(rawFlag)) {
    return errorResponse(
      400,
      "INVALID_FLAG",
      `Invalid flag filter: "${rawFlag}". Allowed values are LATE or AT_RISK.`
    );
  }

  try {
    const today = getAppToday();
    const db = getDb();
    const rows = await db.order.findMany({
      orderBy: { reference: "asc" },
    });

    // Enrich across all orders first so duplicate warnings stay accurate when filters are active
    let orders = enrichOrders(rows.map(toOrderRecord), today);

    if (rawStage) {
      orders = orders.filter((order) => order.stage === rawStage);
    }

    if (rawFlag) {
      orders = orders.filter((order) => order.flag === rawFlag);
    }

    return jsonResponse({ today, orders });
  } catch (error) {
    return handleApiError(error);
  }
}

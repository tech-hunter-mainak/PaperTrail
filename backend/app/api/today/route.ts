import { NextResponse } from "next/server";
import { handleApiError, jsonResponse, requireApiKey } from "@/lib/auth";
import { getAppToday } from "@/lib/dates";
import { getDb } from "@/lib/db";
import { toOrderRecord } from "@/lib/orders-service";
import { selectTodaysTen } from "@/lib/rules";

export async function GET(request: Request): Promise<NextResponse> {
  const authError = requireApiKey(request);
  if (authError) {
    return authError;
  }

  try {
    const today = getAppToday();
    const db = getDb();
    const rows = await db.order.findMany();

    const orders = selectTodaysTen(rows.map(toOrderRecord), today);
    return jsonResponse({ today, orders });
  } catch (error) {
    return handleApiError(error);
  }
}

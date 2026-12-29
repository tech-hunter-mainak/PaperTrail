import { NextResponse } from "next/server";

export async function GET(): Promise<NextResponse> {
  return NextResponse.json(
    { error: { code: "UNAUTHORIZED", message: "Invalid or missing API key." } },
    { status: 401 }
  );
}

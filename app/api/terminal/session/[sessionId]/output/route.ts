import { NextResponse } from "next/server";

import { readTerminalSessionOutput } from "@/lib/terminal/manager";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ sessionId: string }> }
) {
  const { sessionId } = await context.params;
  const url = new URL(request.url);
  const cursor = Number(url.searchParams.get("cursor") ?? "0");

  const snapshot = readTerminalSessionOutput(sessionId, Number.isNaN(cursor) ? 0 : cursor);
  if (!snapshot) {
    return NextResponse.json(
      {
        ok: false,
        error: "Session not found.",
      },
      { status: 404 }
    );
  }

  return NextResponse.json({
    ok: true,
    ...snapshot,
  });
}

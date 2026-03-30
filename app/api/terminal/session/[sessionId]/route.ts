import { NextResponse } from "next/server";

import { closeTerminalSession } from "@/lib/terminal/manager";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ sessionId: string }> }
) {
  const { sessionId } = await context.params;
  const closed = closeTerminalSession(sessionId);

  if (!closed) {
    return NextResponse.json(
      {
        ok: false,
        error: "Session not found.",
      },
      { status: 404 }
    );
  }

  return NextResponse.json({ ok: true });
}

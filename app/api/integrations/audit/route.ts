import { NextResponse } from "next/server";

import { readAiAuditEvents } from "@/lib/ai/security/audit-log";
import { requireAiApiKey } from "@/lib/ai/security/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const authFailure = requireAiApiKey(request);
  if (authFailure) {
    return authFailure;
  }

  const { searchParams } = new URL(request.url);
  const limitParam = Number(searchParams.get("limit") ?? "40");
  const limit = Number.isFinite(limitParam) ? Math.max(1, Math.min(300, Math.floor(limitParam))) : 40;

  try {
    const events = await readAiAuditEvents(limit);
    return NextResponse.json({
      ok: true,
      events,
    });
  } catch (error) {
    const message =
      typeof error === "object" && error !== null && "message" in error
        ? String((error as { message?: string }).message)
        : "Failed to read audit log.";

    return NextResponse.json(
      {
        ok: false,
        error: message,
      },
      { status: 500 }
    );
  }
}

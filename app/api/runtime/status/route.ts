import { NextResponse } from "next/server";

import { isMongoEnabled } from "@/lib/db/mongodb";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "compilex",
    status: "ready",
    storage: {
      aiAudit: isMongoEnabled() ? "mongodb" : "file",
    },
    timestamp: Date.now(),
  });
}

import { NextResponse } from "next/server";

import { getServerEnv } from "@/lib/config/env.server";

export function requireAiApiKey(request: Request): NextResponse | null {
  const expected = getServerEnv("COMPILEX_API_KEY");

  if (!expected) {
    if (process.env.NODE_ENV !== "production") {
      return null;
    }

    return NextResponse.json(
      {
        ok: false,
        error: "Server is missing COMPILEX_API_KEY.",
      },
      { status: 500 }
    );
  }

  const received = request.headers.get("x-api-key")?.trim();
  if (!received || received !== expected) {
    return NextResponse.json(
      {
        ok: false,
        error: "Unauthorized. Provide a valid x-api-key.",
      },
      { status: 401 }
    );
  }

  return null;
}

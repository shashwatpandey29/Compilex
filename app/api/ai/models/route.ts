import { NextResponse } from "next/server";

import { checkRateLimit } from "@/lib/ai/rate-limiter";
import { createProviderMap } from "@/lib/ai/providers/provider.factory";
import { requireAiApiKey } from "@/lib/ai/security/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function getClientId(request: Request): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anonymous";
}

export async function GET(request: Request) {
  const authFailure = requireAiApiKey(request);
  if (authFailure) {
    return authFailure;
  }

  const limit = checkRateLimit(`models:${getClientId(request)}`, 90, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        ok: false,
        error: "Rate limit exceeded for models endpoint.",
        resetAt: new Date(limit.resetAt).toISOString(),
      },
      { status: 429 }
    );
  }

  const providers = createProviderMap();

  return NextResponse.json({
    ok: true,
    providerOrder: ["openai", "gemini", "openrouter"],
    providers: [
      {
        name: "openai",
        configured: providers.openai.isConfigured(),
        defaultModels: providers.openai.defaultModels,
      },
      {
        name: "gemini",
        configured: providers.gemini.isConfigured(),
        defaultModels: providers.gemini.defaultModels,
      },
      {
        name: "openrouter",
        configured: providers.openrouter.isConfigured(),
        defaultModels: providers.openrouter.defaultModels,
      },
    ],
    rateLimit: {
      remaining: limit.remaining,
      resetAt: new Date(limit.resetAt).toISOString(),
    },
  });
}

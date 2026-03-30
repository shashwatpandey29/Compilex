import { NextResponse } from "next/server";

import { AIOrchestrationError, orchestrateAIRequest } from "@/lib/ai/orchestrator";
import { checkRateLimit } from "@/lib/ai/rate-limiter";
import { type AIMessage, type AIProviderName } from "@/lib/ai/providers/types";
import { appendAiAuditEvent } from "@/lib/ai/security/audit-log";
import { requireAiApiKey } from "@/lib/ai/security/auth";
import { containsLikelySecret, redactLikelySecrets } from "@/lib/ai/security/sanitizer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type ChatBody = {
  messages: AIMessage[];
  provider?: AIProviderName;
  model?: string;
  temperature?: number;
  maxTokens?: number;
};

function getClientId(request: Request): string {
  const key = request.headers.get("x-api-key")?.trim();
  return key ? `key:${key.slice(-6)}` : request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anonymous";
}

function parseBody(input: unknown): ChatBody | null {
  if (!input || typeof input !== "object") {
    return null;
  }

  const data = input as Record<string, unknown>;
  if (!Array.isArray(data.messages)) {
    return null;
  }

  const messages = data.messages
    .filter((item) => typeof item === "object" && item !== null)
    .map((item) => item as { role?: unknown; content?: unknown })
    .filter((item) => (item.role === "system" || item.role === "user" || item.role === "assistant") && typeof item.content === "string")
    .map((item) => ({ role: item.role, content: item.content })) as AIMessage[];

  if (!messages.length) {
    return null;
  }

  const provider =
    data.provider === "openai" || data.provider === "gemini" || data.provider === "openrouter"
      ? data.provider
      : undefined;

  return {
    messages,
    provider,
    model: typeof data.model === "string" ? data.model : undefined,
    temperature: typeof data.temperature === "number" ? data.temperature : undefined,
    maxTokens: typeof data.maxTokens === "number" ? data.maxTokens : undefined,
  };
}

export async function POST(request: Request) {
  const startedAt = Date.now();
  const authFailure = requireAiApiKey(request);
  if (authFailure) {
    return authFailure;
  }

  const clientId = getClientId(request);
  const limit = checkRateLimit(`chat:${clientId}`, 40, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        ok: false,
        error: "Rate limit exceeded for chat endpoint.",
        resetAt: new Date(limit.resetAt).toISOString(),
      },
      { status: 429 }
    );
  }

  let body: ChatBody | null = null;
  try {
    body = parseBody(await request.json());
  } catch {
    body = null;
  }

  if (!body) {
    return NextResponse.json(
      {
        ok: false,
        error: "Expected body { messages: [{ role, content }], ...optional fields }.",
      },
      { status: 400 }
    );
  }

  const sanitizedMessages = body.messages.map((message) => {
    if (!containsLikelySecret(message.content)) {
      return message;
    }

    return {
      ...message,
      content: redactLikelySecrets(message.content),
    };
  });

  try {
    const model = body.model ?? "gpt-4.1-mini";
    const result = await orchestrateAIRequest(
      {
        model,
        messages: sanitizedMessages,
        temperature: body.temperature ?? 0.4,
        maxTokens: body.maxTokens ?? 1200,
      },
      {
        preferredProvider: body.provider,
      }
    );

    try {
      await appendAiAuditEvent({
        timestamp: new Date().toISOString(),
        route: "/api/ai/chat",
        task: "chat",
        clientId,
        preferredProvider: body.provider,
        provider: result.response.provider,
        model: result.response.model,
        success: true,
        durationMs: Date.now() - startedAt,
        usage: result.response.usage,
        secretsRedacted: sanitizedMessages.some((item, index) => item.content !== body.messages[index]?.content),
      });
    } catch {
      // Keep primary request success even if audit persistence is unavailable.
    }

    return NextResponse.json({
      ok: true,
      provider: result.response.provider,
      model: result.response.model,
      content: result.response.content,
      usage: result.response.usage,
      attempts: result.attempts,
      reviewRequired: true,
      rateLimit: {
        remaining: limit.remaining,
        resetAt: new Date(limit.resetAt).toISOString(),
      },
    });
  } catch (error) {
    const isOrchestrationError = error instanceof AIOrchestrationError;
    const message =
      typeof error === "object" && error !== null && "message" in error
        ? String((error as { message?: string }).message)
        : "AI chat request failed.";

    const attempts = isOrchestrationError ? error.attempts : undefined;
    const hint = isOrchestrationError && error.reason === "no-configured-providers"
      ? "Set provider keys in .env.local (OPENAI_API_KEY / GOOGLE_API_KEY / OPENROUTER_API_KEY) and restart the server."
      : undefined;
    const status = isOrchestrationError && error.reason === "no-configured-providers" ? 503 : 502;

    try {
      await appendAiAuditEvent({
        timestamp: new Date().toISOString(),
        route: "/api/ai/chat",
        task: "chat",
        clientId,
        preferredProvider: body.provider,
        success: false,
        durationMs: Date.now() - startedAt,
        error: `${message}${hint ? ` | ${hint}` : ""}`,
        secretsRedacted: sanitizedMessages.some((item, index) => item.content !== body.messages[index]?.content),
      });
    } catch {
      // Keep primary request failure shape stable even if audit persistence fails.
    }

    return NextResponse.json(
      {
        ok: false,
        error: message,
        attempts,
        hint,
      },
      { status }
    );
  }
}

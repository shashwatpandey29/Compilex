import { NextResponse } from "next/server";

import { AIOrchestrationError, orchestrateAIRequest } from "@/lib/ai/orchestrator";
import { buildSystemPrompt, buildUserPrompt, type AITaskType } from "@/lib/ai/prompt-manager";
import { checkRateLimit } from "@/lib/ai/rate-limiter";
import { createProviderMap } from "@/lib/ai/providers/provider.factory";
import { type AIProviderName } from "@/lib/ai/providers/types";
import { appendAiAuditEvent } from "@/lib/ai/security/audit-log";
import { requireAiApiKey } from "@/lib/ai/security/auth";
import { containsLikelySecret, redactLikelySecrets } from "@/lib/ai/security/sanitizer";

type TaskRequestBody = {
  language: string;
  code: string;
  instruction?: string;
  provider?: AIProviderName;
  model?: string;
  temperature?: number;
  maxTokens?: number;
};

const MAX_CODE_LENGTH = 120_000;

function getClientId(request: Request): string {
  const key = request.headers.get("x-api-key")?.trim();
  if (key) {
    return `key:${key.slice(-6)}`;
  }

  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (forwarded) {
    return `ip:${forwarded}`;
  }

  return "anonymous";
}

function defaultModelFor(provider?: AIProviderName): string {
  const providers = createProviderMap();

  if (provider) {
    return providers[provider].defaultModels[0] ?? "gpt-4.1-mini";
  }

  return providers.openai.defaultModels[0] ?? "gpt-4.1-mini";
}

function parseBody(input: unknown): TaskRequestBody | null {
  if (!input || typeof input !== "object") {
    return null;
  }

  const data = input as Record<string, unknown>;

  if (typeof data.language !== "string" || typeof data.code !== "string") {
    return null;
  }

  if (data.code.length > MAX_CODE_LENGTH) {
    return null;
  }

  const provider =
    data.provider === "openai" || data.provider === "gemini" || data.provider === "openrouter"
      ? data.provider
      : undefined;

  return {
    language: data.language,
    code: data.code,
    instruction: typeof data.instruction === "string" ? data.instruction : undefined,
    provider,
    model: typeof data.model === "string" ? data.model : undefined,
    temperature: typeof data.temperature === "number" ? data.temperature : undefined,
    maxTokens: typeof data.maxTokens === "number" ? data.maxTokens : undefined,
  };
}

export async function handleAiTask(request: Request, task: AITaskType) {
  const startedAt = Date.now();
  const authFailure = requireAiApiKey(request);
  if (authFailure) {
    return authFailure;
  }

  const clientId = getClientId(request);
  const limit = checkRateLimit(`${task}:${clientId}`, 30, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        ok: false,
        error: "Rate limit exceeded for AI endpoint.",
        resetAt: new Date(limit.resetAt).toISOString(),
      },
      { status: 429 }
    );
  }

  let body: TaskRequestBody | null = null;

  try {
    body = parseBody(await request.json());
  } catch {
    body = null;
  }

  if (!body) {
    return NextResponse.json(
      {
        ok: false,
        error: "Expected body { language: string, code: string, ...optional fields }.",
      },
      { status: 400 }
    );
  }

  const sanitizedCode = containsLikelySecret(body.code)
    ? redactLikelySecrets(body.code)
    : body.code;

  try {
    const model = body.model ?? defaultModelFor(body.provider);
    const systemPrompt = buildSystemPrompt(task, body.language);
    const userPrompt = buildUserPrompt(task, body.language, sanitizedCode, body.instruction);

    const result = await orchestrateAIRequest(
      {
        model,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        temperature: body.temperature ?? 0.2,
        maxTokens: body.maxTokens ?? 1200,
      },
      {
        preferredProvider: body.provider,
      }
    );

    try {
      await appendAiAuditEvent({
        timestamp: new Date().toISOString(),
        route: `/api/ai/${task}`,
        task,
        clientId,
        language: body.language,
        preferredProvider: body.provider,
        provider: result.response.provider,
        model: result.response.model,
        success: true,
        durationMs: Date.now() - startedAt,
        usage: result.response.usage,
        secretsRedacted: sanitizedCode !== body.code,
      });
    } catch {
      // Keep primary request success even if audit persistence is unavailable.
    }

    return NextResponse.json({
      ok: true,
      task,
      provider: result.response.provider,
      model: result.response.model,
      content: result.response.content,
      usage: result.response.usage,
      attempts: result.attempts,
      reviewRequired: true,
      secretsRedacted: sanitizedCode !== body.code,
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
        : "AI request failed.";

    const attempts = isOrchestrationError ? error.attempts : undefined;
    const hint = isOrchestrationError && error.reason === "no-configured-providers"
      ? "Set provider keys in .env.local (OPENAI_API_KEY / GOOGLE_API_KEY / OPENROUTER_API_KEY) and restart the server."
      : undefined;
    const status = isOrchestrationError && error.reason === "no-configured-providers" ? 503 : 502;

    try {
      await appendAiAuditEvent({
        timestamp: new Date().toISOString(),
        route: `/api/ai/${task}`,
        task,
        clientId,
        language: body.language,
        preferredProvider: body.provider,
        success: false,
        durationMs: Date.now() - startedAt,
        error: `${message}${hint ? ` | ${hint}` : ""}`,
        secretsRedacted: sanitizedCode !== body.code,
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

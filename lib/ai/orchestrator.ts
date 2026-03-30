import {
  createProviderMap,
  getProviderPreference,
} from "@/lib/ai/providers/provider.factory";
import {
  type AIProviderName,
  type AIRequest,
  type AIResponse,
} from "@/lib/ai/providers/types";

export class AIOrchestrationError extends Error {
  constructor(
    message: string,
    public readonly attempts: Array<{ provider: AIProviderName; error?: string }>,
    public readonly reason: "no-configured-providers" | "all-failed"
  ) {
    super(message);
    this.name = "AIOrchestrationError";
  }
}

export type OrchestrateOptions = {
  preferredProvider?: AIProviderName;
  timeoutMs?: number;
};

export type OrchestrateResult = {
  response: AIResponse;
  attempts: Array<{ provider: AIProviderName; error?: string }>;
};

export async function orchestrateAIRequest(
  request: AIRequest,
  options: OrchestrateOptions = {}
): Promise<OrchestrateResult> {
  const providers = createProviderMap();
  const order = getProviderPreference(options.preferredProvider);
  const attempts: Array<{ provider: AIProviderName; error?: string }> = [];
  let configuredProviderCount = 0;

  const timeoutMs = options.timeoutMs ?? 25_000;

  for (const providerName of order) {
    const provider = providers[providerName];

    if (!provider.isConfigured()) {
      attempts.push({ provider: providerName, error: "Provider not configured." });
      continue;
    }

    configuredProviderCount += 1;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await provider.sendMessage(request, controller.signal);
      clearTimeout(timer);
      attempts.push({ provider: providerName });
      return { response, attempts };
    } catch (error) {
      clearTimeout(timer);
      const message =
        typeof error === "object" && error !== null && "message" in error
          ? String((error as { message?: string }).message)
          : "Unknown provider failure.";
      attempts.push({ provider: providerName, error: message });
    }
  }

  if (configuredProviderCount === 0) {
    throw new AIOrchestrationError(
      "No AI providers are configured. Add provider keys to environment variables and restart the server.",
      attempts,
      "no-configured-providers"
    );
  }

  throw new AIOrchestrationError(
    `All AI providers failed. Attempts: ${attempts.map((item) => `${item.provider}${item.error ? ` (${item.error})` : ""}`).join(", ")}`,
    attempts,
    "all-failed"
  );
}

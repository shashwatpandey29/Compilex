import { GeminiProvider } from "@/lib/ai/providers/gemini";
import { OpenAIProvider } from "@/lib/ai/providers/openai";
import { OpenRouterProvider } from "@/lib/ai/providers/openrouter";
import { type AIProviderName, type ProviderAdapter } from "@/lib/ai/providers/types";
import { getServerEnv } from "@/lib/config/env.server";

const providerOrder: AIProviderName[] = ["openai", "gemini", "openrouter"];

export function createProviderMap(): Record<AIProviderName, ProviderAdapter> {
  return {
    openai: new OpenAIProvider(getServerEnv("OPENAI_API_KEY")),
    gemini: new GeminiProvider(getServerEnv("GOOGLE_API_KEY")),
    openrouter: new OpenRouterProvider(getServerEnv("OPENROUTER_API_KEY")),
  };
}

export function getConfiguredProviders(): ProviderAdapter[] {
  const providers = createProviderMap();
  return providerOrder.map((name) => providers[name]).filter((provider) => provider.isConfigured());
}

export function getProviderPreference(preferred?: AIProviderName): AIProviderName[] {
  if (!preferred) {
    return [...providerOrder];
  }

  return [preferred, ...providerOrder.filter((item) => item !== preferred)];
}

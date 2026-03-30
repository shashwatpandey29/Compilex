export type AIProviderName = "openai" | "gemini" | "openrouter";

export type AIMessageRole = "system" | "user" | "assistant";

export type AIMessage = {
  role: AIMessageRole;
  content: string;
};

export type AIRequest = {
  model: string;
  messages: AIMessage[];
  temperature?: number;
  maxTokens?: number;
};

export type AIUsage = {
  input: number;
  output: number;
  total: number;
};

export type AIResponse = {
  provider: AIProviderName;
  model: string;
  content: string;
  stopReason: string;
  usage?: AIUsage;
  raw?: unknown;
};

export interface ProviderAdapter {
  readonly name: AIProviderName;
  readonly defaultModels: string[];
  isConfigured(): boolean;
  sendMessage(request: AIRequest, signal?: AbortSignal): Promise<AIResponse>;
}
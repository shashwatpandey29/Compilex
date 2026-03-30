import { type AIRequest, type AIResponse, type ProviderAdapter } from "@/lib/ai/providers/types";

function extractContent(raw: unknown): string {
  const item = raw as {
    choices?: Array<{ message?: { content?: string | Array<{ type?: string; text?: string }> } }>;
  };

  const content = item.choices?.[0]?.message?.content;
  if (typeof content === "string") {
    return content;
  }

  if (Array.isArray(content)) {
    return content
      .map((part) => (part?.type === "text" && typeof part.text === "string" ? part.text : ""))
      .join("");
  }

  return "";
}

export class OpenAIProvider implements ProviderAdapter {
  readonly name = "openai" as const;
  readonly defaultModels = ["gpt-4.1-mini", "gpt-4.1", "gpt-4o-mini"];

  constructor(private readonly apiKey: string | undefined) {}

  isConfigured(): boolean {
    return Boolean(this.apiKey);
  }

  async sendMessage(request: AIRequest, signal?: AbortSignal): Promise<AIResponse> {
    if (!this.apiKey) {
      throw new Error("OpenAI provider is not configured.");
    }

    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: request.model,
        messages: request.messages,
        temperature: request.temperature,
        max_tokens: request.maxTokens,
      }),
    });

    const raw = (await response.json()) as {
      error?: { message?: string };
      usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
      choices?: Array<{ finish_reason?: string }>;
    };

    if (!response.ok) {
      throw new Error(raw.error?.message ?? `OpenAI request failed with status ${response.status}.`);
    }

    return {
      provider: this.name,
      model: request.model,
      content: extractContent(raw),
      stopReason: raw.choices?.[0]?.finish_reason ?? "stop",
      usage: {
        input: raw.usage?.prompt_tokens ?? 0,
        output: raw.usage?.completion_tokens ?? 0,
        total: raw.usage?.total_tokens ?? 0,
      },
      raw,
    };
  }
}

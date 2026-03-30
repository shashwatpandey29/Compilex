import { type AIMessage, type AIRequest, type AIResponse, type ProviderAdapter } from "@/lib/ai/providers/types";

type GeminiContent = {
  role: "user" | "model";
  parts: Array<{ text: string }>;
};

function toGeminiContents(messages: AIMessage[]): { systemInstruction?: { parts: Array<{ text: string }> }; contents: GeminiContent[] } {
  const systemMessages = messages.filter((item) => item.role === "system");
  const nonSystem = messages.filter((item) => item.role !== "system");

  const contents: GeminiContent[] = nonSystem.map((item) => ({
    role: item.role === "assistant" ? "model" : "user",
    parts: [{ text: item.content }],
  }));

  const systemInstruction = systemMessages.length
    ? { parts: [{ text: systemMessages.map((item) => item.content).join("\n\n") }] }
    : undefined;

  return { systemInstruction, contents };
}

export class GeminiProvider implements ProviderAdapter {
  readonly name = "gemini" as const;
  readonly defaultModels = ["gemini-2.5-flash", "gemini-2.5-pro"];

  constructor(private readonly apiKey: string | undefined) {}

  isConfigured(): boolean {
    return Boolean(this.apiKey);
  }

  async sendMessage(request: AIRequest, signal?: AbortSignal): Promise<AIResponse> {
    if (!this.apiKey) {
      throw new Error("Gemini provider is not configured.");
    }

    const { systemInstruction, contents } = toGeminiContents(request.messages);

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(request.model)}:generateContent?key=${encodeURIComponent(this.apiKey)}`,
      {
        method: "POST",
        signal,
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          systemInstruction,
          contents,
          generationConfig: {
            temperature: request.temperature,
            maxOutputTokens: request.maxTokens,
          },
        }),
      }
    );

    const raw = (await response.json()) as {
      error?: { message?: string };
      candidates?: Array<{ finishReason?: string; content?: { parts?: Array<{ text?: string }> } }>;
      usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; totalTokenCount?: number };
    };

    if (!response.ok) {
      throw new Error(raw.error?.message ?? `Gemini request failed with status ${response.status}.`);
    }

    const content = raw.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("") ?? "";

    return {
      provider: this.name,
      model: request.model,
      content,
      stopReason: raw.candidates?.[0]?.finishReason ?? "STOP",
      usage: {
        input: raw.usageMetadata?.promptTokenCount ?? 0,
        output: raw.usageMetadata?.candidatesTokenCount ?? 0,
        total: raw.usageMetadata?.totalTokenCount ?? 0,
      },
      raw,
    };
  }
}

import {
  buildAiSlicingPrompt,
  collectBreakdownNodeIds,
  parseAiSlicingResponse,
  type AiSlicingInput,
  type AiSlicingProvider,
  type AiSlicingRecommendation,
} from "../domain/slicing/aiSlicing";

export interface OpenAiCompatibleConfig {
  endpoint: string;
  model: string;
  apiKey?: string;
  fetchImpl?: typeof fetch;
}

/**
 * General OpenAI-compatible HTTP chat-completions provider.
 * Works with OpenAI, OpenRouter, Groq, Ollama, LM Studio, or any compatible endpoint.
 */
export class OpenAiCompatibleProvider implements AiSlicingProvider {
  public readonly id = "custom-endpoint";
  public readonly name = "Custom OpenAI-Compatible Endpoint";

  constructor(private readonly config: OpenAiCompatibleConfig) {}

  public async enrich(input: AiSlicingInput): Promise<AiSlicingRecommendation> {
    if (!this.config.endpoint.trim()) {
      throw new Error("AI endpoint is not configured (set figcraft.ai.endpoint).");
    }
    if (!this.config.model.trim()) {
      throw new Error("AI model is not configured (set figcraft.ai.model).");
    }

    const fetchFn = this.config.fetchImpl ?? fetch;
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (this.config.apiKey) {
      headers.Authorization = `Bearer ${this.config.apiKey}`;
    }

    const response = await fetchFn(this.config.endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model: this.config.model,
        messages: [
          {
            role: "user",
            content: buildAiSlicingPrompt(input),
          },
        ],
        temperature: 0.2,
      }),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      throw new Error(`AI endpoint returned HTTP ${response.status}: ${errText || response.statusText}`);
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data.choices?.[0]?.message?.content ?? "";
    const validIds = collectBreakdownNodeIds(input.breakdown.tree);
    return parseAiSlicingResponse(content, validIds);
  }
}

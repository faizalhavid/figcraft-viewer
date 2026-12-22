import * as vscode from "vscode";
import {
  buildAiSlicingPrompt,
  collectBreakdownNodeIds,
  parseAiSlicingResponse,
  type AiSlicingInput,
  type AiSlicingProvider,
  type AiSlicingRecommendation,
} from "../domain/slicing/aiSlicing";

/**
 * Uses VS Code's built-in Language Model API (`vscode.lm`) when available,
 * allowing users to use their existing VS Code AI provider without extra keys.
 */
export class VsCodeLmProvider implements AiSlicingProvider {
  public readonly id = "vscode-lm";
  public readonly name = "VS Code Language Model";

  public async enrich(input: AiSlicingInput): Promise<AiSlicingRecommendation> {
    if (!vscode.lm || typeof vscode.lm.selectChatModels !== "function") {
      throw new Error("VS Code Language Model API (vscode.lm) is not available in this environment.");
    }

    const models = await vscode.lm.selectChatModels();
    if (!models || models.length === 0) {
      throw new Error(
        "No VS Code Language Models available. Configure a custom AI endpoint or install a VS Code chat model provider.",
      );
    }

    const model = models[0]!;
    const prompt = buildAiSlicingPrompt(input);
    const messages = [vscode.LanguageModelChatMessage.User(prompt)];
    const cts = new vscode.CancellationTokenSource();

    try {
      const response = await model.sendRequest(messages, {}, cts.token);
      let text = "";
      for await (const chunk of response.text) {
        text += chunk;
      }
      const validIds = collectBreakdownNodeIds(input.breakdown.tree);
      return parseAiSlicingResponse(text, validIds);
    } finally {
      cts.dispose();
    }
  }
}

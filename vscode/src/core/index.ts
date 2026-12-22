/**
 * Pure IDE-agnostic core barrel export (PD-001 / PD-007).
 * Intended as the portable anchor for future IDE adapters (e.g., Zed).
 * Must NEVER import `vscode`.
 */

export * from "../adapter/ProviderToolAdapter";
export * from "../domain/asset/exporter";
export * from "../domain/design/models";
export * from "../domain/slicing/aiPromptPack";
export * from "../domain/slicing/aiSlicing";
export * from "../domain/slicing/markdownSerializer";
export * from "../domain/slicing/slicingEngine";
export * from "../domain/suggestion/cssMapper";
export * from "../domain/suggestion/mobileMapper";
export * from "../domain/suggestion/reactMapper";
export * from "../domain/suggestion/tailwindMapper";
export * from "../domain/suggestion/tokenMatcher";
export * from "../figcraftState";
export * from "../mcp/McpClient";
export * from "../provider/adbCapture";
export * from "../provider/diagnostics";
export * from "../provider/errors";
export * from "../provider/figConverter";
export * from "../provider/ProviderProcessManager";
export * from "../workspace/awareness";
export * from "../workspace/componentScanner";

# Sprint 1 — Completion Status

**Date:** 2026-12-22
**Scope:** EPIC-01 through EPIC-09 (Phases 0–6)

## Delivered

- **EPIC-01 Extension Foundation (`US-001`, `US-002`):** Activation (`onStartupFinished`), `figcraft` Activity Bar container, 5 native Tree Views (Connection, Design Browser, Inspector, Asset Manager, Slicing), 17 registered commands, workspace detection, `figcraft.serverPath` and `figcraft.ai.*` settings.
- **EPIC-02 Provider Integration (`US-003`, `US-004`, `US-005`):** Node >= 20 & path diagnostics (`src/provider/diagnostics.ts`), `ProviderProcessManager`, stdio `McpClient`, `ProviderToolAdapter` normalizing `get_current_page`, `get_selection`, `nodes.get`, `get_design_context`, `export_image`.
- **EPIC-03 Design Browser (`US-006`, `US-007`):** Lazy-loaded page/node hierarchy and click-to-select synchronization across views.
- **EPIC-04 Design Inspector (`US-008`, `US-009`, `US-010`):** Structured property groups (Identity, Dimensions & Position, Layout, Visual, Typography, Variables, Unsupported) with click-to-copy and context copy.
- **EPIC-05 Asset Manager (`US-011`, `US-012`):** Base64 decoding, workspace path confinement, filename sanitization, conflict prompts (skip/rename/overwrite), export history, copy file path.
- **EPIC-06 Code Suggestions (`US-013`, `US-014`):** Pure CSS, Tailwind, and React/Next.js snippet mappers with unsupported property disclosure (`src/domain/suggestion/`).
- **EPIC-07 Deterministic Slicing (`US-015`..`US-018`):** Deterministic slicing engine (`src/domain/slicing/slicingEngine.ts`), Markdown serializer with source node IDs, and conflict-safe workspace export.
- **EPIC-08 AI-Assisted Slicing (`US-019`):** Optional `AiSlicingProvider` abstraction with `VsCodeLmProvider` and `OpenAiCompatibleProvider` (API key stored in VS Code `SecretStorage`), plus `PreviewWebviewPanel` (`OQ-006`).
- **Workspace Awareness (`MVP-09`):** Local detection of React/Next.js, Tailwind/CSS, component/asset directories, and token files (`src/workspace/awareness.ts`).
- **EPIC-09 Quality & Release (`US-020`, `US-021`):** Unit/integration test suite (`test/*.test.ts`), `PD-001`/`PD-007` domain boundary test, `bundle` & `package` scripts in `package.json`, CI workflow (`.github/workflows/ci.yml`), and example workspace (`examples/nextjs-tailwind-demo/`).

## Remaining External / Manual Verification

- Live end-to-end smoke test against a local FigCraft clone (`figcraft.serverPath`) with Figma Desktop + FigCraft plugin connected (`PD-010`, `PD-011`).
- Clean-install verification of the `.vsix` package in a fresh VS Code profile (`code --install-extension figcraft-0.1.0.vsix`).

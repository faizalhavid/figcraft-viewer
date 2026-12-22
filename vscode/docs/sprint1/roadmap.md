# Sprint 1 — Implementation Roadmap

**Project:** Figcraft IDE Extensions — Sprint 1 Baseline
**Date:** 2026-12-21
**Rule:** no implementation before product approval; this roadmap is the proposed sequence.

## Phase 0 — Foundations (EPIC-01, EPIC-09 slice: US-001, US-002, US-020, US-021 prep)

1. Scaffold VS Code extension project (TypeScript, ESM), package.json, activation events.
2. Implement Activity Bar container, native Tree Views (Connection, Design Browser, Inspector,
   Asset Manager, Slicing), command registration, workspace detection, configuration
   (`figcraft.serverPath`).
3. Test harness + packaging skeleton.

## Phase 1 — Provider Integration spike (EPIC-02, US-003, US-004)

1. Provider diagnostics: Node >= 20 check, `figcraft.serverPath` resolution, error messages.
2. ProviderProcessManager: spawn `node <path>/dist/mcp-server/index.js` (cwd = path) or tsx source.
3. MCP stdio client (initialize, tools/list, tools/call) using @modelcontextprotocol/sdk.
4. Connection state machine (disconnected/starting/connecting/connected/error) + status UI + reconnect.
5. Spike: verify tool registry listing (ping, get_mode, get_design_context, export_image, ...) against a local Figcraft clone.

## Phase 2 — Design Browser & Inspector (EPIC-03, EPIC-04, US-005..US-010)

1. Provider adapter: get_current_page (lazy maxDepth/maxNodes), get_selection, nodes.get (node
   detail), get_design_context; normalize to domain models (Node, DesignContext, Selection).
2. Tree View for hierarchy; Inspector property views (layout, visual, copy actions).
3. Workspace awareness detection (framework React/Next.js, directories, tokens) — local only.

Gated on: local Figcraft clone configured (PD-010) and Figma Desktop + plugin open (PD-011).

## Phase 3 — Asset Manager (EPIC-05, US-011, US-012)

1. export_image adapter (base64), destination selection (workspace), filename normalization,
   conflict prompt (never silent overwrite), per-asset error reporting, export history.

## Phase 4 — Code Suggestions + Deterministic Slicing (EPIC-06, EPIC-07, US-013..US-018)

1. Deterministic suggestion mappers (CSS, Tailwind) from domain node model; unsupported disclosed.
2. Slicing engine: normalize hierarchy → layout groups → repeated structures → component
   boundaries → implementation tree, checklist, warnings.
3. Markdown serializer with source node references; save with conflict handling.

## Phase 5 — AI-Assisted Slicing (EPIC-08, US-019) — post-MVP (P2)

Deferred until OQ-004 resolved.

## Phase 6 — Release validation (EPIC-09, US-020, US-021)

1. Full test suites (unit, adapter fakes, lifecycle, extension integration, asset export).
2. Packaging (vsix), prerequisites documentation, clean-install verification.

## Milestones

| Milestone | Stories | Exit criteria |
|---|---|---|
| M1 Extension foundation | US-001, US-002 | Extension activates, views render, no workspace → informative empty states |
| M2 Provider connection | US-003, US-004 | server spawn/kill works with configured path; status visible; diagnostics actionable |
| M3 Design browsing & inspection | US-005..US-010 | page/selection/node detail retrievable (requires Figma Desktop+plugin); inspector shows properties; copy works |
| M4 Asset export | US-011, US-012 | assets exported to workspace, conflicts handled, results listed |
| M5 Suggestions + slicing | US-013..US-018 | suggestions copied, slicing Markdown exported with source refs |
| M6 Release | US-020, US-021 | tests pass, packaging works, docs complete |

## Cross-cutting non-goals enforced throughout

- No Zed/IntelliJ adapters (PD-001).
- Domain/slicing/suggestion code independent of `vscode` (PD-001/PD-007).
- Deterministic features independent of AI (PD-004/PD-008).
- Local-first; no silent project file modification (PD-009).
- Native VS Code UI (PD-005).

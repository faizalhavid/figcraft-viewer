# Sprint 1 — Product Decision Log Update

**Project:** Figcraft IDE Extensions — Sprint 1 Baseline
**Date:** 2026-12-21
**Status:** Baseline + Sprint 1 refinement

## PD-001 … PD-009 — unchanged (see original log)

Rationale for no change: all Sprint 1 decisions were validated against the provider during
Phase 1/2 without contradiction. PD-003 was explicitly preserved (see below).

## PD-010 — Provider Provisioning (new, replaces OQ-002)

**Decision:** The VS Code extension locates the FigCraft MCP server through configuration rather
than assuming a published package.

**Rule:**
- Add a configuration setting, e.g. `figcraft.serverPath`, pointing to a local Figcraft clone
  (absolute path) or a command template.
- Preferred spawn: `node <path>/dist/mcp-server/index.js` with `cwd = <path>`.
- Alternative: run from source via `tsx packages/figcraft-design/src/index.ts`.
- If unset, the extension reports a clear prerequisite error explaining how to obtain FigCraft
  (clone https://github.com/DivikWu/figcraft, `npm install`, `npm run build`).
- The extension still manages the child process lifecycle (no separate background service).

**Rationale:** The provider is not published to npm (verified). PD-003 (extension-managed runtime,
no independent backend) is preserved; the local checkout is an external prerequisite, documented
explicitly.

**Impact:** Provider Integration epic can start once the user sets `figcraft.serverPath` (or
auto-discovery finds a clone). Stories US-003 and later provider-dependent stories are
provider-feasibility gated on this setting.

## PD-011 — Figma Desktop / Plugin as External Prerequisite (answers OQ-003)

**Decision:** Design data (pages, nodes, selection, design context, tokens from Figma, component
operations) requires Figma Desktop with the Figcraft plugin imported (via manifest).

**Rule:** The extension detects and reports this prerequisite; design features are disabled with
an actionable message when the plugin is not connected. The read-only Figma REST fallback is a
provider detail and is not relied upon by the extension.

**Rationale:** Verified in discovery: design data flows MCP server → relay (WebSocket) → Figma
plugin; without the plugin, design tools fail.

**Impact:** Design Browser, Design Inspector, Asset export (node geometry), Code Suggestions,
Deterministic Slicing are gated on Figma Desktop + plugin.

## OQ status update

| ID | Decision | Status |
|---|---|---|
| OQ-001 Exact FigCraft repository version / fork strategy | Open (use upstream main; pin a commit hash when consuming a clone) | Open |
| OQ-002 FigCraft MCP process distribution | **Answered by PD-010** | Closed |
| OQ-003 Whether Figma Desktop must remain open | **Answered by PD-011** | Closed |
| OQ-004 AI provider and authentication model | Open (post-MVP; PD-008 unchanged) | Open |
| OQ-005 Initial framework-specific code generation | Open (suggestions are CSS/Tailwind only in MVP; framework targets React/Next.js detected in MVP-09) | Open |
| OQ-006 Companion Webview for visual comparison | Open | Open |
| OQ-007 Commercial licensing and distribution strategy | Answered: MIT for Figcraft; not published to npm; extension not published to a commercial marketplace (mvp-scope "Explicitly Out of Scope") | Partially answered |

## Input correction record

- `docs/techincal-architecture.md` was found to contain the initial product backlog content
  (duplicate). It is not an architecture document. The authoritative product/backlog inputs are
  `mvp-scope.md` and `docs/sprint1/backlog-refinement.md`.

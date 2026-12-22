# Sprint 1 — Phase 3 Product Requirements

**Project:** Figcraft IDE Extensions — Sprint 1 Baseline
**Inputs:** `mvp-scope.md`, `product-decision-log.md`, `docs/sprint1/discovery.md`, `docs/sprint1/architecture-validation.md`
**Rules:** PD-001..PD-009 preserved; PD-003 preserved (see architecture-validation.md).

## 1. Product Requirements Document (PRD)

### 1.1 Objective
Build a usable VS Code extension that connects to the existing FigCraft provider (via its MCP stdio
server) and delivers a developer-oriented design-to-code workflow: connect, browse/inspect the
current Figma design, export assets, generate CSS/Tailwind suggestions, and produce a deterministic
slicing breakdown (Markdown), with optional AI enrichment (out of MVP).

### 1.2 Target users
- Frontend developers working in VS Code with a Figma Desktop design open.

### 1.2.1 User journey
1. Open a frontend repository in VS Code.
2. Open Figcraft from the Activity Bar.
3. Figcraft checks the provider connection (server process + Figma plugin prerequisites).
4. Select the current Figma design context / selection.
5. Inspect frames and child nodes (native Tree View + Inspector panel).
6. Export selected design assets (files written into the workspace, no silent overwrite).
7. Obtain CSS / Tailwind implementation suggestions (copied, never applied automatically).
8. Produce a structured slicing breakdown (deterministic), optionally enriched by AI (P2).
9. Review output and begin implementation.

### 1.3 Out of scope (from mvp-scope + decisions)
Zed, IntelliJ, cloud backend, team collaboration, real-time design notifications, autonomous
coding agent, automatic project-wide refactoring, automatic visual discrepancy correction,
full visual regression, multi-provider design integration, full framework-agnostic code
generation, publishing to a commercial marketplace.

### 1.4 Constraints
- PD-001: VS Code first; domain logic must not depend on VS Code APIs.
- PD-002: use existing FigCraft capabilities; do not duplicate provider features.
- PD-003: extension-managed runtime; no separate Figcraft background service; external prerequisites documented explicitly.
- PD-004: deterministic slicing is the foundation; AI optional enrichment only.
- PD-005: native VS Code UI first.
- PD-006/PD-007/PD-008/PD-009: deterministic features independent of AI; local-first; secrets via SecretStorage; no silent project file modification; make external data transmission transparent.

### 1.5 Success criteria (MVP)
The MVP is useful when a developer can: establish a working FigCraft connection; retrieve a design
selection; inspect its implementation-relevant properties; export a design asset; generate a CSS or
Tailwind suggestion; produce a structured slicing breakdown; export the breakdown into a Markdown
document.

## 2. Functional Requirements

### FR-01 Extension foundation (MVP-01)
- FR-01.1 Extension activates without blocking VS Code.
- FR-01.2 Figcraft Activity Bar container.
- FR-01.3 Native Tree Views (Connection, Design Browser, Inspector, Asset Manager, Slicing).
- FR-01.4 Command registration (Command Palette), workspace detection, configuration management,
  connection status, error/notification handling.

### FR-02 Provider connection (MVP-02)
- FR-02.1 Detect FigCraft MCP prerequisites (local Figcraft checkout/build, Node >= 20).
- FR-02.2 Start or connect to the FigCraft MCP process (spawn child process, STDIO MCP).
- FR-02.3 Check provider health; retrieve available capabilities (tool registry via MCP tools/list).
- FR-02.4 Display connection status; handle disconnection/reconnection; actionable error messages.

### FR-03 Design browser (MVP-03)
- FR-03.1 Retrieve current Figma page context and selection.
- FR-03.2 Display frame/node hierarchy in the native Tree View (lazy loading via `maxDepth`).
- FR-03.3 Navigate selected nodes; retrieve node metadata; refresh design context.

### FR-04 Design inspector (MVP-04)
- FR-04.1 Display node identity, type, dimensions, layout (direction, padding, spacing, alignment,
  position, constraints), visual properties (colors, typography, borders, radii, effects, opacity,
  fills, strokes), component info, variable/style references.
- FR-04.2 Copy property values / CSS suggestions / design context; unsupported properties are
  clearly identified.

### FR-05 Asset manager (MVP-05)
- FR-05.1 Export supported design assets (selected nodes), formats PNG/JPG/SVG/PDF, scale config.
- FR-05.2 Choose destination folder; exported files stored inside the selected workspace.
- FR-05.3 Handle filename conflicts (never overwrite silently; ask).
- FR-05.4 Export failures reported individually; file paths displayed after export.

### FR-06 Code suggestion engine (MVP-06, P1)
- FR-06.1 Deterministic CSS suggestions (layout, typography, color, spacing) derived from design metadata.
- FR-06.2 Tailwind CSS suggestions; detect arbitrary-value requirements; unsupported utilities disclosed.
- FR-06.3 Copy snippets; no project file modification.

### FR-07 Deterministic slicing engine (MVP-07, P1)
- FR-07.1 Convert selected frame hierarchy into a structured representation (implementation tree,
  component candidates, asset requirements, checklist, warnings for ambiguous structures).
- FR-07.2 Output follows a predictable schema; every item retains source node references.
- FR-07.3 Export result as Markdown (regenerable, no silent overwrite).

### FR-08 Workspace awareness (MVP-09, P1)
- FR-08.1 Detect project framework (React, Next.js targets), styling approach, component/asset
  directories, existing design tokens, candidate reusable components.

### FR-09 AI-assisted slicing (MVP-08, P2, optional)
- FR-09.1 AI consumes the deterministic slicing representation; enriches recommendations.
- FR-09.2 AI output presented for review; no automatic code changes.

## 3. Non-Functional Requirements

### NFR-01 Performance
- Lazy loading of node details (maxDepth/maxNodes driven); large hierarchies must not block UI.
- MCP calls have bounded timeouts (provider: 30s request timeout, 15s relay connect timeout).

### NFR-02 Reliability
- Provider failures must not crash the extension; errors mapped to actionable messages.
- No orphaned child process after normal shutdown (kill on extension deactivate).
- Deterministic features produce identical output for the same input and algorithm version.

### NFR-03 Security
- Local-first: no repository upload except explicit, consented AI requests.
- Asset export confined to the selected workspace; path traversal rejected.
- Duplicate file handling requires user approval; secrets via VS Code SecretStorage.

### NFR-04 Portability
- Domain models and slicing logic are pure TypeScript, independent of VS Code APIs (PD-001, PD-007).

### NFR-05 UX
- Native VS Code UI (Tree Views, commands, Quick Picks, notifications) per PD-005.

## 4. User Stories

From the backlog (US-001 … US-021), grouped:

- EPIC-01: US-001 Initialize Figcraft Extension; US-002 Create Native Navigation.
- EPIC-02: US-003 Manage MCP Process; US-004 Check Provider Connection; US-005 Retrieve Design Context.
- EPIC-03: US-006 Browse Current Design Page; US-007 Select Design Node.
- EPIC-04: US-008 Inspect Layout Properties; US-009 Inspect Visual Properties; US-010 Copy Design Properties.
- EPIC-05: US-011 Export Design Assets; US-012 Organize Exported Assets.
- EPIC-06: US-013 Generate CSS Suggestions; US-014 Generate Tailwind Suggestions.
- EPIC-07: US-015 Normalize Design Hierarchy; US-016 Analyze Layout Groups; US-017 Generate Slicing Breakdown; US-018 Export Slicing Documentation.
- EPIC-08: US-019 Enrich Slicing Breakdown with AI (P2).
- EPIC-09: US-020 Testing and Quality Assurance; US-021 Package Extension.

## 5. Acceptance Criteria

Each story's acceptance criteria are preserved in the refined backlog (Phase 5) and in
`mvp-scope.md`. Globally:
- All MVP-P0 stories pass before any P1/P2 scope is scheduled.
- Provider-dependent stories are blocked until discovery prerequisites are met (see Phase 5).

## 6. Dependency Matrix

| Dependency | Depends on | Notes |
|---|---|---|
| Extension Foundation | — | base |
| Provider process launch | Node >= 20; local Figcraft checkout (config) | Provider not published to npm |
| Design browser/inspector | Figma Desktop + plugin connected via relay | External prerequisite (OQ-003) |
| Asset export | `export_image` tool; extension writes files | base64 only |
| Code suggestions | design metadata (node properties) | deterministic mappers |
| Deterministic slicing | design context domain model | base |
| AI-assisted slicing | deterministic slicing output; AI provider decision (OQ-004) | P2, optional |
| Workspace awareness | local workspace files | n/a |
| Packaging/release | all above | US-021 |

## 7. MVP Feature Matrix

| MVP module | Priority | In MVP? | Key provider operations used |
|---|---|---|---|
| MVP-01 Extension Foundation | P0 | Yes | n/a |
| MVP-02 Provider Connection | P0 | Yes | process spawn, MCP stdio, tool listing |
| MVP-03 Design Browser | P0 | Yes | get_current_page, get_selection, nodes.get |
| MVP-04 Design Inspector | P0 | Yes | node detail, get_design_context (resolved variables/styles/components) |
| MVP-05 Asset Manager | P0 | Yes | export_image (base64) |
| MVP-06 Code Suggestion Engine | P1 | Conditional | design metadata from node detail |
| MVP-07 Deterministic Slicing | P1 | Conditional | design context domain model |
| MVP-08 AI-Assisted Slicing | P2 | No | — |
| MVP-09 Workspace Awareness | P1 | Conditional | local fs only |

Sprint 1 commitment (per mvp-scope prioritization): Extension Foundation, Provider Connection,
Design Browser, Design Inspector, Asset Manager = Yes; Code Suggestions, Deterministic Slicing =
"If capacity allows"; AI = optional.

## 8. Traceability

- PD-001 → FR-01, NFR-04, "Domain logic independent of VS Code APIs".
- PD-002 → discovery.md "Verified capability summary"; provider operations table.
- PD-003 → architecture-validation.md (verdict + smallest adjustment); preserved.
- PD-004 → FR-07, FR-09 separation.
- PD-005 → NFR-05, native Tree Views.
- PD-006 → MVP scope and sequencing.
- PD-007 → NFR-04, FR-01 layering.
- PD-008 → FR-09 (P2), deterministic independence.
- PD-009 → NFR-03, FR-05 conflict handling.

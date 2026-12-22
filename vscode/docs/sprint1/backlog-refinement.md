# Sprint 1 — Phase 5 Backlog Refinement

**Inputs:** initial backlog (mvp-scope.md, product-decision-log.md, docs/sprint1/*), discovery.md, architecture-validation.md
**Rules:** no arbitrary story points assigned. Priorities derive from product decisions (PD-001..PD-009, mvp-scope prioritization) and provider feasibility (discovery.md).

## 1. Epics

| Epic | Name | Priority | Sprint 1 |
|---|---|---|---|
| EPIC-01 | Extension Foundation | P0 | Yes |
| EPIC-02 | FigCraft Provider Integration | P0 | Yes |
| EPIC-03 | Design Browser | P0 | Yes |
| EPIC-04 | Design Inspector | P0 | Yes |
| EPIC-05 | Asset Manager | P0 | Yes |
| EPIC-06 | Code Suggestion Engine | P1 | If capacity allows |
| EPIC-07 | Deterministic Slicing Engine | P1 | If capacity allows |
| EPIC-08 | AI-Assisted Slicing | P2 | Optional (post-MVP) |
| EPIC-09 | Quality & Release | P0 | Yes |

## 2. Features and user stories

Each story: id, title, priority, sprint, dependencies, blocked-by (provider feasibility), acceptance criteria.

### EPIC-01 — Extension Foundation (P0, Sprint 1)

- **F-01.1 US-001 Initialize Figcraft Extension** (P0, Sprint 1)
  - Tasks: init project, package.json manifest, activation events, Activity Bar container, command registration, workspace detection, config management, error/notification handling.
  - AC: activates without blocking; Figcraft in Activity Bar; commands via Command Palette; workspace detected.
  - Deps: none. Blocked by: none.

- **F-01.2 US-002 Create Native Navigation** (P0, Sprint 1)
  - Tasks: Tree View providers (Connection, Design Browser, Inspector, Asset Manager, Slicing), refresh commands, empty states.
  - AC: all views render; empty states informative; views refresh independently.
  - Deps: F-01.1. Blocked by: none.

### EPIC-02 — FigCraft Provider Integration (P0, Sprint 1)

- **F-02.1 US-003 Manage MCP Process** (P0, Sprint 1)
  - Tasks: prerequisite detection (Node >= 20, local Figcraft checkout via `figcraft.serverPath`), process spawn (node dist/mcp-server/index.js or tsx source), STDIO MCP, init, terminate, startup failure handling, unexpected termination.
  - AC: extension can launch/connect to configured FigCraft MCP server; process status observable; errors actionable; no orphaned child process.
  - Deps: F-01.1. Blocked by: provider not published to npm → requires `figcraft.serverPath` configuration (see architecture-validation.md, smallest adjustment).

- **F-02.2 US-004 Check Provider Connection** (P0, Sprint 1)
  - Tasks: health-check adapter, status → connection state mapping (disconnected/starting/connecting/connected/error), status indicators, reconnect action, prerequisite diagnostics.
  - AC: status displayed; missing Figma plugin connection distinguishable from missing MCP process; retry works.
  - Deps: F-02.1. Blocked by: none.

- **F-02.3 US-005 Retrieve Design Context** (P0, Sprint 1)
  - Tasks: inspect provider tool registry (listTools), identify tool names/params, implement current-page/selection/node-detail retrieval, normalize responses, error mapping.
  - AC: current page, current selection, selected node metadata accessible; provider types do not leak into domain layer.
  - Deps: F-02.1, F-03. Blocked by: Figma Desktop + plugin must be open (external prerequisite).

### EPIC-03 — Design Browser (P0, Sprint 1)

- **F-03.1 US-006 Browse Current Design Page** (P0, Sprint 1)
  - Tasks: page navigation model, hierarchy retrieval via `get_current_page` (maxDepth/maxNodes), lazy child loading, refresh, empty states.
  - AC: browse current-page hierarchy; large hierarchies load lazily; refresh support.
  - Deps: F-02.3. Blocked by: Figma plugin.

- **F-03.2 US-007 Select Design Node** (P0, Sprint 1)
  - Tasks: node selection, selected node state, sync across views, node identity/source reference, selection refresh.
  - AC: selecting a node updates Inspector; identity preserved.
  - Deps: F-02.3, F-03.1. Blocked by: Figma plugin.

### EPIC-04 — Design Inspector (P0, Sprint 1)

- **F-04.1 US-008 Inspect Layout Properties** (P0, Sprint 1) — extract width/height, layout direction, padding, spacing, alignment, positioning, constraints; normalize.
- **F-04.2 US-009 Inspect Visual Properties** (P0, Sprint 1) — colors, typography, borders, radii, effects, opacity, fills, strokes.
- **F-04.3 US-010 Copy Design Properties** (P0, Sprint 1) — property copy commands, CSS formatting, structured output, unsupported values disclosed.
- Deps: F-03.2 (selected node). Blocked by: Figma plugin.

### EPIC-05 — Asset Manager (P0, Sprint 1)

- **F-05.1 US-011 Export Design Assets** (P0, Sprint 1) — investigate provider export capability (`export_image`), export adapter, formats PNG/JPG/SVG/PDF, scale config, destination selection, filename normalization, duplicate handling, progress/results.
  - AC: selected assets exported; no silent overwrite; invalid paths rejected; per-asset error reporting; paths displayed.
  - Deps: F-03.2 (node ids). Blocked by: Figma plugin (design data) for node geometry; export itself only needs nodeId.
- **F-05.2 US-012 Organize Exported Assets** (P0, Sprint 1) — category selection, configurable destination, export history, copy file path.
  - Deps: F-05.1. Blocked by: none.

### EPIC-06 — Code Suggestion Engine (P1, conditional)

- **F-06.1 US-013 Generate CSS Suggestions** (P1, conditional) — layout→CSS, typography→CSS, color→CSS, spacing→CSS mappers; unsupported disclosed.
- **F-06.2 US-014 Generate Tailwind Suggestions** (P1, conditional) — CSS→Tailwind mapping, arbitrary-value detection, unsupported utilities disclosed, version detect where possible.
- Deps: design metadata (domain). Blocked by: none (works once design data available).

### EPIC-07 — Deterministic Slicing Engine (P1, conditional)

- **F-07.1 US-015 Normalize Design Hierarchy** (P1, conditional) — normalized node model, node type classification, parent-child preservation, source id preservation, missing metadata handling.
- **F-07.2 US-016 Analyze Layout Groups** (P1, conditional) — layout groups, repeated structures, nested layout relationships, probable component boundaries, image/text candidates.
- **F-07.3 US-017 Generate Slicing Breakdown** (P1, conditional) — implementation tree, component candidates, asset requirements, checklist, warnings for ambiguous structures.
- **F-07.4 US-018 Export Slicing Documentation** (P1, conditional) — Markdown serializer, section hierarchy, checklist, source references; regenerable; no silent overwrite.
- Deps: domain model (F-07.1). Blocked by: none (deterministic, built on design context).

### EPIC-08 — AI-Assisted Slicing (P2, optional)

- **F-08.1 US-019 Enrich Slicing Breakdown with AI** (P2, optional)
  - Tasks: AI provider interface, structured AI input (deterministic slicing output), structured AI output, recommendation validation, review interface, user approval workflow.
  - AC: AI consumes deterministic results; AI output distinguishable from extracted facts; recommendations retain source references; AI failure does not affect deterministic slicing; no automatic code changes.
  - Deps: F-07.3. Blocked by: OQ-004 (AI provider decision).

### EPIC-09 — Quality & Release (P0, Sprint 1)

- **F-09.1 US-020 Testing and Quality Assurance** (P0, Sprint 1) — unit tests for domain models, slicing engine, provider adapter, MCP process lifecycle, extension integration, asset export, error handling.
- **F-09.2 US-021 Package Extension** (P0, Sprint 1) — packaging config, runtime dependency validation, prerequisites documentation, example project, clean-install verification.
- Deps: all Sprint 1 stories.

## 3. Technical tasks (per story, condensed)

- US-001: scaffold extension project, package.json, activate, register commands/views.
- US-002: create TreeViewProvider classes, empty state handling, refresh commands.
- US-003: settings `figcraft.serverPath`; ProviderProcessManager; stdio MCP client; kill on deactivate; prerequisite diagnostics.
- US-004: health check (ping), tool listing (tools/list), status bar/commands, reconnect with backoff.
- US-005: tool registry inspection, adapter for get_current_page/get_selection/nodes.get/get_design_context; response normalization to domain models.
- US-006: page model, tree from get_current_page with maxDepth/maxNodes, lazy expand.
- US-007: selection state, set_selection sync, node identity.
- US-008/09: node detail adapters (nodes.get), property extraction from normalized node model.
- US-010: copy commands (clipboard), CSS formatting, unsupported disclosure.
- US-011: export_image adapter, base64 decode, destination choice (workspace), filename normalization, conflict prompt, per-asset error reporting.
- US-012: export history, category filter, copy path.
- US-013/14: suggestion mappers (pure functions) + unit tests.
- US-015: node normalization/classification functions.
- US-016: layout group/repeated/component-boundary analysis functions.
- US-017: slicing engine pure function; schema version constant.
- US-018: Markdown serializer; save with conflict handling.
- US-019: AI provider interface (post-MVP), input = slicing output JSON, validation of AI output.
- US-020: test suites per layer; contract test on provider tool registry.
- US-021: packaging (vsix), docs, prerequisites.

## 4. Dependencies

| Story | Depends on |
|---|---|
| US-002 | US-001 |
| US-004 | US-003 |
| US-005 | US-003, US-004 |
| US-006 | US-005 |
| US-007 | US-005, US-006 |
| US-008, US-009, US-010 | US-007 |
| US-011 | US-007 |
| US-012 | US-011 |
| US-013, US-014 | US-008..US-010 (metadata) |
| US-015 | US-005 (domain input) |
| US-016 | US-015 |
| US-017 | US-015, US-016 |
| US-018 | US-017 |
| US-019 | US-017 |
| US-020 | all above |
| US-021 | all above |

## 5. Blocked-by-provider-feasibility list

Blocked (require Figma Desktop + plugin open, external prerequisite; verified in discovery §7):
- US-005 (partially: tool discovery works; retrieval needs plugin), US-006, US-007, US-008, US-009, US-010, US-011 (node geometry needed for export dimensions; export needs nodeId only), US-013, US-014, US-015, US-016, US-017, US-018.

Blocked (require provider availability not yet possible):
- US-003 beyond spawn: needs local Figcraft checkout (`figcraft.serverPath`); until configured, provider integration cannot start (prerequisite error, not a code block).

Not blocked (pure internal): US-001, US-002, US-012, US-020, US-021 (partially — docs mention prerequisites).

Story points: **not assigned** (per task instruction). Priority and sprint membership are the only prioritization signals.

## 6. Risks

| ID | Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|---|
| R-01 | Provider not published → extension cannot auto-provision server | High | High | `figcraft.serverPath` setting + clear prerequisite diagnostics; document clone/build steps |
| R-02 | Figma Desktop/plugin not open → design features unavailable | High | High | distinguish from connection errors; graceful degradation with clear message |
| R-03 | Provider tool schema changes break assumptions | Medium | Medium | tool registry snapshot/contract tests; adapter isolates tool names |
| R-04 | export_image base64 handling / size limits (response-size guard) | Medium | Medium | structural truncation guard in adapter; handle per-asset errors |
| R-05 | Silent overwrite of exported files | Low | Medium | explicit conflict prompt; path confinement |
| R-06 | Domain logic accidentally importing vscode | Medium | Medium | lint/arch rule (no vscode imports in domain/slicing); tests |
| R-07 | Relay port conflicts / plugin eviction | Low | Medium | relay auto-start/probe; extension does not manage relay |
| R-08 | Story points inflation pressure → scope creep | Medium | Process | MVP cut rules: P0 only for Sprint 1 MVP; challenge scope without measurable value |
| R-09 | Mislabelled input doc (techincal-architecture.md) | Low | Low | corrected during this phase; source of truth is mvp-scope.md |

## 7. Priority summary

| Epic | Priority | Sprint 1 MVP |
|---|---|---|
| EPIC-01, EPIC-02, EPIC-03, EPIC-04, EPIC-05, EPIC-09 | P0 | Yes |
| EPIC-06, EPIC-07 | P1 | If capacity allows |
| EPIC-08 | P2 | Optional |

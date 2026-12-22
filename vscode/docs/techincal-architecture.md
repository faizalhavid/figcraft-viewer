# Figcraft IDE Extensions — Initial Product Backlog

**Target:** Sprint 1 / VS Code  
**Backlog Status:** Proposed  
**Methodology:** Agile / Scrum

## EPIC-01 — Extension Foundation

### US-001: Initialize Figcraft Extension

As a developer, I want to install and activate Figcraft in VS Code so that I can access its features inside my development environment.

Tasks:
- Initialize VS Code extension project.
- Configure extension manifest.
- Register activation events.
- Register Figcraft Activity Bar container.
- Configure extension commands.
- Configure development and debugging scripts.
- Configure extension packaging.

Acceptance criteria:
- Extension activates successfully.
- Figcraft appears in the Activity Bar.
- Commands are accessible through Command Palette.
- No unnecessary activation overhead.

### US-002: Create Native Navigation

As a developer, I want a native Figcraft navigation panel so that I can access different design-to-code capabilities.

Tasks:
- Implement Tree View providers.
- Create Connection view.
- Create Design Browser view.
- Create Inspector view.
- Create Asset Manager view.
- Create Slicing view.
- Implement refresh commands.

Acceptance criteria:
- All views render correctly.
- Empty states are informative.
- Views can refresh independently.

---

## EPIC-02 — FigCraft Provider Integration

### US-003: Manage MCP Process

As a developer, I want Figcraft to manage the provider connection automatically so that I do not have to configure MCP manually.

Tasks:
- Investigate FigCraft installation requirements.
- Implement process discovery.
- Implement MCP process spawning.
- Implement STDIO transport.
- Implement MCP initialization.
- Implement process termination.
- Handle startup failures.
- Handle unexpected termination.

Acceptance criteria:
- Extension can launch or connect to the configured FigCraft MCP server.
- Process status is observable.
- Errors are actionable.
- No orphaned child process remains after normal shutdown.

### US-004: Check Provider Connection

As a developer, I want to see whether FigCraft is connected so that I know when design operations are available.

Tasks:
- Implement health-check adapter.
- Map provider status to internal connection states.
- Add status indicators.
- Add reconnect action.
- Add prerequisite diagnostics.

Connection states:

```ts
type ConnectionState =
  | "disconnected"
  | "starting"
  | "connecting"
  | "connected"
  | "error";
```

Acceptance criteria:
- Connection status is displayed.
- Missing Figma plugin connection is distinguishable from missing MCP process.
- Developer can retry failed connections.

### US-005: Retrieve Design Context

As a developer, I want to retrieve design context from FigCraft so that I can inspect the selected design.

Tasks:
- Inspect provider MCP tool registry.
- Identify required tool names and parameters.
- Implement current-page retrieval.
- Implement selection retrieval.
- Implement node detail retrieval.
- Normalize provider responses.
- Implement error mapping.

Acceptance criteria:
- Current page can be retrieved.
- Current selection can be retrieved.
- Selected node metadata is accessible.
- Provider-specific types do not leak into the domain layer.

---

## EPIC-03 — Design Browser

### US-006: Browse Current Design Page

Tasks:
- Build page navigation model.
- Display available page context.
- Retrieve frame hierarchy.
- Implement lazy child loading.
- Add refresh support.
- Add empty states.

Acceptance criteria:
- Developer can browse the available current-page hierarchy.
- Large hierarchies do not require loading every property immediately.

### US-007: Select Design Node

Tasks:
- Implement node selection.
- Maintain selected node state.
- Synchronize selection across views.
- Provide node identity and source reference.
- Support selection refresh.

Acceptance criteria:
- Selecting a node updates the Inspector.
- Node identity is preserved across operations.

---

## EPIC-04 — Design Inspector

### US-008: Inspect Layout Properties

Tasks:
- Extract width and height.
- Extract layout direction.
- Extract padding and spacing.
- Extract alignment.
- Extract positioning.
- Extract constraints where available.
- Normalize layout values.

### US-009: Inspect Visual Properties

Tasks:
- Extract colors.
- Extract typography.
- Extract borders.
- Extract radii.
- Extract shadows.
- Extract opacity.
- Extract fills and strokes.

### US-010: Copy Design Properties

Tasks:
- Implement property copy commands.
- Implement CSS formatting.
- Implement structured property output.
- Handle unsupported values.

Acceptance criteria for US-008 through US-010:
- Inspector shows available properties.
- Missing properties are handled gracefully.
- Values can be copied.
- Output preserves relevant units and precision.

---

## EPIC-05 — Asset Manager

### US-011: Export Design Assets

Tasks:
- Investigate provider export capabilities.
- Implement export adapter.
- Support available formats.
- Implement scale configuration.
- Implement destination selection.
- Implement filename normalization.
- Implement duplicate-file handling.
- Implement export progress and results.

Acceptance criteria:
- Selected assets can be exported.
- Existing files are not overwritten without approval.
- Invalid file paths are rejected.
- Export errors are individually reported.

### US-012: Organize Exported Assets

Tasks:
- Add asset category selection.
- Support configurable destination.
- Display export history.
- Add copy file path action.

Acceptance criteria:
- Exported assets remain inside the intended workspace.
- Developer can easily identify their destination.

---

## EPIC-06 — Code Suggestion Engine

### US-013: Generate CSS Suggestions

Tasks:
- Build layout-to-CSS mapper.
- Build typography-to-CSS mapper.
- Build color-to-CSS mapper.
- Build spacing-to-CSS mapper.
- Handle unsupported properties.

### US-014: Generate Tailwind Suggestions

Tasks:
- Build CSS-to-Tailwind mapping.
- Detect arbitrary-value requirements.
- Identify unsupported utilities.
- Support configured Tailwind version where detectable.

Acceptance criteria:
- Suggestions derive from actual design properties.
- Unmapped properties are disclosed.
- Snippets can be copied.
- No project files are modified.

---

## EPIC-07 — Deterministic Slicing Engine

### US-015: Normalize Design Hierarchy

Tasks:
- Create normalized node model.
- Classify node types.
- Preserve parent-child relationships.
- Preserve source node identifiers.
- Handle missing metadata.

### US-016: Analyze Layout Groups

Tasks:
- Identify major layout groups.
- Identify repeated structures.
- Analyze nested layout relationships.
- Identify likely component boundaries.
- Identify image and text elements.

### US-017: Generate Slicing Breakdown

Tasks:
- Generate implementation tree.
- Generate component candidates.
- Generate asset requirements.
- Generate implementation checklist.
- Generate warnings for ambiguous structures.

### US-018: Export Slicing Documentation

Tasks:
- Implement Markdown serializer.
- Generate section hierarchy.
- Generate implementation checklist.
- Include source node references.
- Save output into workspace.

Acceptance criteria:
- Same input and algorithm version produce consistent output.
- Every generated section retains source traceability.
- Ambiguous recommendations are marked.
- Markdown can be regenerated without overwriting existing files silently.

---

## EPIC-08 — AI-Assisted Slicing

### US-019: Enrich Slicing Breakdown with AI

Tasks:
- Define AI provider interface.
- Define structured AI input.
- Define structured AI output.
- Add recommendation validation.
- Add review interface.
- Add user approval workflow.

Acceptance criteria:
- AI consumes deterministic slicing results.
- AI output is distinguishable from extracted design facts.
- AI recommendations retain source references where possible.
- AI failure does not affect deterministic slicing.

This epic is optional for the first usable release.

---

## EPIC-09 — Quality & Release

### US-020: Testing and Quality Assurance

Tasks:
- Unit tests for domain models.
- Unit tests for slicing engine.
- Provider adapter tests.
- MCP process lifecycle tests.
- Extension integration tests.
- Asset export tests.
- Error-handling tests.

### US-021: Package Extension

Tasks:
- Configure extension packaging.
- Validate runtime dependencies.
- Prepare installation instructions.
- Document FigCraft prerequisites.
- Prepare example project.
- Verify clean installation.

Acceptance criteria:
- Extension can be installed into a clean VS Code environment.
- Required prerequisites are documented.
- Core workflows pass end-to-end tests.

---

# Backlog Prioritization

| Epic | Priority | Sprint 1 |
|---|---|---|
| Extension Foundation | P0 | Yes |
| Provider Integration | P0 | Yes |
| Design Browser | P0 | Yes |
| Design Inspector | P0 | Yes |
| Asset Manager | P0 | Yes |
| Code Suggestions | P1 | If capacity allows |
| Deterministic Slicing | P1 | If capacity allows |
| AI-Assisted Slicing | P2 | Optional |
| Quality & Release | P0 | Yes |

## Recommended Implementation Sequence

```mermaid
flowchart TD
    A["Extension Foundation"] --> B["MCP Integration Spike"]
    B --> C["Provider Adapter"]
    C --> D["Design Browser"]
    D --> E["Design Inspector"]
    E --> F["Asset Manager"]
    F --> G["Code Suggestion Engine"]
    G --> H["Deterministic Slicing"]
    H --> I["AI-Assisted Slicing"]
    I --> J["Release Validation"]
```

## Definition of Ready

A story can enter development when:
- User value is understood.
- Dependencies are identified.
- Acceptance criteria are testable.
- Technical assumptions are documented.
- Provider capabilities are verified when relevant.

## Definition of Done

A story is complete when:
- Implementation is finished.
- Tests pass.
- Errors are handled.
- Documentation is updated.
- No unresolved critical security issues remain.
- Acceptance criteria are verified.

---

# End of Product Backlog

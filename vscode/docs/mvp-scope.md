# Figcraft IDE Extensions — MVP Scope

## 1. Product Objective

Build a usable VS Code extension that connects to FigCraft and provides a developer-oriented design-to-code workflow.

## 2. Target User Journey

1. Developer opens a frontend repository in VS Code.
2. Developer opens Figcraft from the Activity Bar.
3. Figcraft checks the provider connection.
4. Developer selects the current Figma design context.
5. Developer inspects frames and their child nodes.
6. Developer exports required assets.
7. Developer obtains CSS / Tailwind implementation suggestions.
8. Developer creates a slicing breakdown.
9. Developer optionally uses AI to enrich the breakdown.
10. Developer reviews the output and begins implementation.

## 3. MVP Modules

### MVP-01 — Extension Foundation

Priority: P0

Capabilities:
- Extension activation.
- Figcraft Activity Bar container.
- Native Tree View.
- Command registration.
- Workspace detection.
- Configuration management.
- Connection status.
- Error and notification handling.

Acceptance criteria:
- Extension activates without blocking VS Code.
- Figcraft view is available in the Activity Bar.
- Commands can be executed from the Command Palette.
- Extension correctly detects an open workspace.

### MVP-02 — FigCraft Provider Connection

Priority: P0

Capabilities:
- Detect FigCraft MCP prerequisites.
- Start or connect to the FigCraft MCP process.
- Establish MCP communication.
- Check provider health.
- Retrieve available capabilities.
- Display connection status.
- Handle disconnection and reconnection.
- Provide actionable error messages.

Acceptance criteria:
- Extension can successfully communicate with FigCraft.
- Connection status is visible.
- Missing prerequisites are explained.
- Provider failures do not crash the extension.

### MVP-03 — Design Browser

Priority: P0

Capabilities:
- Retrieve current Figma page context.
- Retrieve current selection.
- Display frame and node hierarchy.
- Navigate selected nodes.
- Retrieve node metadata.
- Refresh design context.
- Display selected node information.

Initial constraint:
Use the currently connected Figma document and selection. Cross-file browsing is not assumed until verified as supported by the provider.

Acceptance criteria:
- Developer can retrieve the current page.
- Developer can inspect selected nodes.
- Node hierarchy is represented in a native Tree View.
- Selection can be refreshed without restarting VS Code.

### MVP-04 — Design Inspector

Priority: P0

Capabilities:
- Node identity and type.
- Dimensions.
- Layout information.
- Positioning.
- Spacing.
- Colors.
- Typography.
- Borders and radii.
- Effects.
- Component information.
- Variable and style references where available.

Output:
- Readable property panel.
- Copy property values.
- Copy CSS suggestions.
- Copy design context.

Acceptance criteria:
- Selected node properties are displayed in a structured manner.
- Unsupported properties are clearly identified.
- Developer can copy relevant values.

### MVP-05 — Asset Manager

Priority: P0

Capabilities:
- Export supported design assets.
- Export selected assets.
- Choose destination folder.
- Configure supported export formats.
- Configure scale.
- Preview asset metadata.
- Handle filename conflicts.
- Display export results.

Acceptance criteria:
- Exported files are stored inside the selected workspace.
- Existing files are not overwritten silently.
- Export failures are reported individually.
- File paths are displayed after export.

### MVP-06 — Code Suggestion Engine

Priority: P1

Capabilities:
- CSS suggestions.
- Tailwind CSS suggestions.
- Flexbox layout suggestions.
- Grid layout suggestions.
- Typography suggestions.
- Color and spacing values.
- Copy generated snippets.

Acceptance criteria:
- Code suggestions derive from retrieved design metadata.
- Suggestions do not claim to reproduce unspecified responsive behavior.
- Unsupported layout cases are identified.
- Output can be copied without modifying project files.

### MVP-07 — Deterministic Slicing Engine

Priority: P1

Capabilities:
- Convert selected frame hierarchy into a structured representation.
- Identify major layout groups.
- Identify repeated nodes.
- Identify probable component boundaries.
- Identify text, image, and interactive element candidates.
- Produce an implementation tree.
- Generate a slicing checklist.
- Export the result as Markdown.

Acceptance criteria:
- Input is a structured design context.
- Output follows a predictable schema.
- Every generated item retains its source node reference.
- Uncertain component boundaries are marked as suggestions.
- The result can be regenerated after design changes.

### MVP-08 — AI-Assisted Slicing

Priority: P2

Capabilities:
- Interpret ambiguous design hierarchy.
- Recommend component boundaries.
- Explain layout implementation.
- Recommend existing reusable components.
- Enrich deterministic slicing output.
- Suggest implementation order.
- Explain potential responsive considerations.

Acceptance criteria:
- AI consumes the structured slicing representation.
- AI does not replace deterministic extraction.
- Recommendations retain source references.
- AI output is presented for review.
- No code changes are applied automatically.

### MVP-09 — Workspace Awareness

Priority: P1

Capabilities:
- Detect project framework.
- Detect styling approach.
- Identify component directories.
- Identify asset directories.
- Identify existing design tokens.
- Identify candidate reusable components.

Initial framework targets:
- React.
- Next.js.

Other frameworks remain extensibility targets.

Acceptance criteria:
- Detection is performed locally.
- Missing configuration does not crash the extension.
- Results include confidence or evidence.
- Repository files are not modified.

## 4. Explicitly Out of Scope

- Zed extension.
- IntelliJ plugin.
- Cloud-hosted backend.
- Team collaboration workspace.
- Real-time design notifications.
- Autonomous coding agent.
- Automatic project-wide refactoring.
- Automatic visual discrepancy correction.
- Full visual regression system.
- Multi-provider design integration.
- Full framework-agnostic code generation.
- Publishing to a commercial extension marketplace.

## 5. MVP Success Criteria

The MVP is considered useful when a developer can:

1. Establish a working FigCraft connection.
2. Retrieve a design selection.
3. Inspect its implementation-relevant properties.
4. Export a design asset.
5. Generate a CSS or Tailwind suggestion.
6. Produce a structured slicing breakdown.
7. Export the breakdown into a Markdown document.

The most important success metric is reduced manual effort in design inspection and UI implementation preparation.

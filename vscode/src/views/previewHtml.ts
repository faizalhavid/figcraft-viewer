import type { DesignNode } from "../domain/design/models";
import { generateCssSuggestion } from "../domain/suggestion/cssMapper";
import { generateMobileSnippet, type MobileTarget } from "../domain/suggestion/mobileMapper";
import { generateFrameworkSnippet } from "../domain/suggestion/reactMapper";
import { generateTailwindSuggestion } from "../domain/suggestion/tailwindMapper";
import type { TokenMatch } from "../domain/suggestion/tokenMatcher";
import type { DetectedFramework } from "../workspace/awareness";

export interface PreviewRenderOptions {
  node: DesignNode;
  canvasRoot?: DesignNode;
  imageBase64?: string;
  imageFormat?: "PNG" | "JPG" | "SVG";
  framework?: DetectedFramework;
  styling?: "tailwind" | "css";
  mobileTarget?: MobileTarget;
  prototypeMode?: boolean;
  canGoBack?: boolean;
  tokenMatches?: TokenMatch[];
  nonce: string;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildDataUri(base64: string, format: "PNG" | "JPG" | "SVG" = "PNG"): string {
  const mime =
    format === "SVG"
      ? "image/svg+xml"
      : format === "JPG"
        ? "image/jpeg"
        : "image/png";
  const trimmed = base64.trim();
  if (trimmed.startsWith("data:")) {
    return trimmed;
  }
  return `data:${mime};base64,${trimmed}`;
}

interface OverlayBox {
  id: string;
  name: string;
  type: string;
  x: number;
  y: number;
  width: number;
  height: number;
  destinationId?: string;
}

function collectOverlayBoxes(root: DesignNode): OverlayBox[] {
  const rootX = root.geometry?.x ?? 0;
  const rootY = root.geometry?.y ?? 0;
  const boxes: OverlayBox[] = [];

  const walk = (n: DesignNode, isRoot: boolean): void => {
    const g = n.geometry;
    if (!isRoot && g && g.width !== undefined && g.height !== undefined && g.width > 0 && g.height > 0) {
      boxes.push({
        id: n.id,
        name: n.name,
        type: n.type,
        x: (g.x ?? rootX) - rootX,
        y: (g.y ?? rootY) - rootY,
        width: g.width,
        height: g.height,
        destinationId: n.reactions?.[0]?.destinationId,
      });
    }
    for (const child of n.children) {
      walk(child, false);
    }
  };
  walk(root, true);
  return boxes;
}

/**
 * Builds the HTML document for the Figcraft Interactive Canvas & Code Preview (OQ-006).
 * Pure function (no `vscode` imports).
 */
export function buildPreviewHtml(options: PreviewRenderOptions): string {
  const {
    node,
    canvasRoot = node,
    imageBase64,
    imageFormat = "PNG",
    framework,
    styling = "tailwind",
    mobileTarget = "jetpack-compose",
    prototypeMode = false,
    canGoBack = false,
    tokenMatches = [],
    nonce,
  } = options;
  const css = generateCssSuggestion(node, { tokenMatches, includeChildren: true });
  const tw = generateTailwindSuggestion(node);
  const react = generateFrameworkSnippet(node, { framework, styling });
  const mobile = generateMobileSnippet(node, {
    target: mobileTarget,
    nativewind: styling === "tailwind",
  });
  const frameworkLabel =
    framework === "vue"
      ? "Vue"
      : framework === "svelte"
        ? "Svelte"
        : framework === "react-native"
          ? "React Native"
          : framework === "flutter"
            ? "Flutter"
            : framework === "swiftui"
              ? "SwiftUI"
              : framework === "jetpack-compose"
                ? "Jetpack Compose"
                : "React / Next.js";

  const tokenHtml =
    tokenMatches.length > 0
      ? `<div style="margin-top:8px;font-size:12px"><strong>Matched Workspace Tokens:</strong> ${tokenMatches
          .map((t) => `<code>${escapeHtml(t.cssVar)}</code> (${escapeHtml(t.value)})`)
          .join(", ")}</div>`
      : "";

  const width = node.geometry?.width !== undefined ? `${node.geometry.width}px` : "auto";
  const height = node.geometry?.height !== undefined ? `${node.geometry.height}px` : "auto";
  const rootW = canvasRoot.geometry?.width ?? 390;
  const rootH = canvasRoot.geometry?.height ?? 600;
  const overlayBoxes = collectOverlayBoxes(canvasRoot);

  const hotspotCount = overlayBoxes.filter((b) => Boolean(b.destinationId)).length;
  const overlayRects = overlayBoxes
    .map((b) => {
      const classes = ["layer-box"];
      if (b.id === node.id) classes.push("selected");
      if (prototypeMode && b.destinationId) classes.push("hotspot");
      const label =
        prototypeMode && b.destinationId
          ? `Prototype → ${b.destinationId} (${b.name})`
          : `${b.name} (${b.type}) • ${Math.round(b.width)}×${Math.round(b.height)}`;
      const destAttr = b.destinationId ? ` data-dest-id="${escapeHtml(b.destinationId)}"` : "";
      return `<rect class="${classes.join(" ")}" data-node-id="${escapeHtml(b.id)}" data-node-label="${escapeHtml(label)}"${destAttr} x="${b.x}" y="${b.y}" width="${b.width}" height="${b.height}" />`;
    })
    .join("");

  const swatches = (node.fills ?? [])
    .filter((f) => f.visible !== false && f.color?.hex)
    .map((f) => {
      const hex = escapeHtml(f.color!.hex!);
      return `<span class="swatch"><span class="swatch-box" style="background:${hex}"></span><code>${hex}</code></span>`;
    })
    .join(" ");

  const canvasInner = imageBase64
    ? `<div id="canvasStage" class="canvas-stage" style="width:${rootW}px;height:${rootH}px">
        <img class="preview-img" src="${escapeHtml(buildDataUri(imageBase64, imageFormat))}" alt="${escapeHtml(canvasRoot.name)}" width="${rootW}" height="${rootH}" draggable="false" />
        <svg class="canvas-overlay" viewBox="0 0 ${rootW} ${rootH}" width="${rootW}" height="${rootH}">
          ${overlayRects}
        </svg>
      </div>`
    : `<div class="empty-preview">Rendering canvas... Click <strong>Refresh Canvas</strong> if it does not appear.</div>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'nonce-${escapeHtml(nonce)}'; script-src 'nonce-${escapeHtml(nonce)}';" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Figcraft Preview — ${escapeHtml(node.name)}</title>
  <style nonce="${escapeHtml(nonce)}">
    body {
      font-family: var(--vscode-font-family, sans-serif);
      color: var(--vscode-editor-foreground);
      background: var(--vscode-editor-background);
      padding: 16px;
      line-height: 1.5;
    }
    .header { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 16px; flex-wrap: wrap; }
    .meta { opacity: 0.8; font-size: 12px; }
    button {
      background: var(--vscode-button-background);
      color: var(--vscode-button-foreground);
      border: none;
      padding: 5px 10px;
      cursor: pointer;
      border-radius: 3px;
      font-size: 12px;
    }
    button:hover { background: var(--vscode-button-hoverBackground); }
    select {
      background: var(--vscode-dropdown-background, #252526);
      color: var(--vscode-dropdown-foreground, #cccccc);
      border: 1px solid var(--vscode-dropdown-border, #3c3c3c);
      padding: 4px 6px;
      border-radius: 3px;
      font-size: 12px;
    }
    .card {
      border: 1px solid var(--vscode-panel-border, #333);
      border-radius: 6px;
      padding: 12px;
      margin-bottom: 14px;
    }
    .canvas-viewport {
      position: relative;
      height: 440px;
      overflow: hidden;
      background: repeating-conic-gradient(rgba(128,128,128,0.08) 0% 25%, transparent 0% 50%) 50% / 16px 16px;
      border: 1px solid var(--vscode-panel-border, #333);
      border-radius: 4px;
      cursor: grab;
      user-select: none;
    }
    .canvas-viewport:active { cursor: grabbing; }
    .canvas-stage {
      position: absolute;
      top: 0;
      left: 0;
      transform-origin: 0 0;
    }
    .preview-img { display: block; pointer-events: none; }
    .canvas-overlay {
      position: absolute;
      top: 0;
      left: 0;
    }
    .layer-box {
      fill: transparent;
      stroke: transparent;
      stroke-width: 1.5;
      cursor: pointer;
    }
    .layer-box:hover {
      fill: rgba(59, 130, 246, 0.12);
      stroke: #3b82f6;
    }
    .layer-box.selected {
      fill: rgba(16, 185, 129, 0.14);
      stroke: #10b981;
      stroke-width: 2;
    }
    .layer-box.hotspot {
      fill: rgba(168, 85, 247, 0.16);
      stroke: #a855f7;
      stroke-width: 2;
      stroke-dasharray: 4 2;
    }
    .canvas-tooltip {
      position: absolute;
      bottom: 8px;
      left: 8px;
      background: rgba(15, 23, 42, 0.88);
      color: #f8fafc;
      padding: 3px 8px;
      border-radius: 4px;
      font-size: 11px;
      pointer-events: none;
    }
    .empty-preview { opacity: 0.75; font-size: 13px; padding: 24px; text-align: center; }
    .swatch { display: inline-flex; align-items: center; gap: 6px; margin-right: 12px; }
    .swatch-box { width: 14px; height: 14px; border-radius: 3px; border: 1px solid #888; display: inline-block; }
    pre {
      background: var(--vscode-textCodeBlock-background, rgba(128,128,128,0.12));
      padding: 10px;
      border-radius: 4px;
      overflow-x: auto;
      font-size: 12px;
    }
    .row { display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; gap: 8px; flex-wrap: wrap; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h2 style="margin:0">${escapeHtml(node.name)}</h2>
      <div class="meta">${escapeHtml(node.type)} &bull; ID: <code>${escapeHtml(node.id)}</code> &bull; ${escapeHtml(width)} &times; ${escapeHtml(height)}</div>
    </div>
    <div style="display:flex;gap:8px;align-items:center">
      <button id="copyPromptPackBtn">Copy AI Prompt Pack</button>
      <button id="compareScreenshotBtn">Compare Screenshot</button>
      <button id="toggleStylingBtn" data-next-styling="${styling === "tailwind" ? "css" : "tailwind"}">
        Mode: ${styling === "tailwind" ? "Tailwind" : "CSS"}
      </button>
      <button id="loadPreviewBtn">Refresh Canvas</button>
    </div>
  </div>

  <div class="card">
    <div class="row">
      <strong>Interactive Canvas (${escapeHtml(canvasRoot.name)} &bull; ${overlayBoxes.length} layers)</strong>
      <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
        ${canGoBack ? `<button id="protoBackBtn">← Back</button>` : ""}
        <button id="togglePrototypeBtn">${prototypeMode ? `Prototype: ON (${hotspotCount})` : `Prototype: OFF (${hotspotCount})`}</button>
        <button id="zoomOutBtn">-</button>
        <button id="zoomResetBtn">100%</button>
        <button id="zoomInBtn">+</button>
        <button id="zoomFitBtn">Fit</button>
        <select id="exportFormatSelect" aria-label="Export format">
          <option value="PNG">PNG</option>
          <option value="SVG">SVG</option>
          <option value="JPG">JPG</option>
          <option value="PDF">PDF</option>
        </select>
        <button id="exportAssetBtn">Export Asset</button>
        ${node.id !== canvasRoot.id ? `<button id="selectRootBtn" data-root-id="${escapeHtml(canvasRoot.id)}">Select Frame</button>` : ""}
      </div>
    </div>
    <div id="canvasViewport" class="canvas-viewport" data-root-w="${rootW}" data-root-h="${rootH}">
      ${canvasInner}
      <div id="canvasTooltip" class="canvas-tooltip">Hover a layer &bull; Click to inspect &bull; Drag to pan &bull; Scroll to zoom</div>
    </div>
    ${swatches ? `<div style="margin-top:10px">${swatches}</div>` : ""}
    ${tokenHtml}
  </div>

  <div class="card">
    <div class="row"><strong>CSS</strong><button data-copy="css">Copy CSS</button></div>
    <pre id="code-css">${escapeHtml(css.css)}</pre>
  </div>

  <div class="card">
    <div class="row"><strong>Tailwind</strong><button data-copy="tw">Copy Tailwind</button></div>
    <pre id="code-tw">${escapeHtml(tw.classString || "(no mapped classes)")}</pre>
  </div>

  <div class="card">
    <div class="row">
      <strong>${frameworkLabel}</strong>
      <div style="display:flex;gap:8px">
        <button id="saveComponentBtn">Save Component</button>
        <button data-copy="react">Copy ${frameworkLabel}</button>
      </div>
    </div>
    <pre id="code-react">${escapeHtml(react.code)}</pre>
  </div>

  <div class="card">
    <div class="row">
      <strong>Mobile (${escapeHtml(mobile.target)})</strong>
      <div style="display:flex;gap:6px;flex-wrap:wrap">
        <button class="mobile-tab" data-mobile-target="jetpack-compose">${mobileTarget === "jetpack-compose" ? "• Android (Compose)" : "Android (Compose)"}</button>
        <button class="mobile-tab" data-mobile-target="flutter">${mobileTarget === "flutter" ? "• Flutter" : "Flutter"}</button>
        <button class="mobile-tab" data-mobile-target="swiftui">${mobileTarget === "swiftui" ? "• SwiftUI" : "SwiftUI"}</button>
        <button class="mobile-tab" data-mobile-target="react-native">${mobileTarget === "react-native" ? "• React Native" : "React Native"}</button>
        <button id="saveMobileBtn" data-ext="${mobile.fileExtension}">Save .${mobile.fileExtension}</button>
        <button data-copy="mobile">Copy Mobile</button>
      </div>
    </div>
    <pre id="code-mobile">${escapeHtml(mobile.code)}</pre>
  </div>

  <script nonce="${escapeHtml(nonce)}">
    const vscode = acquireVsCodeApi();
    document.getElementById("loadPreviewBtn").addEventListener("click", () => {
      vscode.postMessage({ type: "loadPreview" });
    });
    document.getElementById("copyPromptPackBtn").addEventListener("click", () => {
      vscode.postMessage({ type: "copyPromptPack" });
    });
    document.getElementById("compareScreenshotBtn").addEventListener("click", () => {
      vscode.postMessage({ type: "compareScreenshot" });
    });
    document.getElementById("togglePrototypeBtn").addEventListener("click", () => {
      vscode.postMessage({ type: "togglePrototype" });
    });
    const protoBackBtn = document.getElementById("protoBackBtn");
    if (protoBackBtn) {
      protoBackBtn.addEventListener("click", () => {
        vscode.postMessage({ type: "navigateBack" });
      });
    }
    document.getElementById("toggleStylingBtn").addEventListener("click", (e) => {
      const next = e.currentTarget.getAttribute("data-next-styling");
      vscode.postMessage({ type: "setStyling", styling: next });
    });
    document.getElementById("saveComponentBtn").addEventListener("click", () => {
      const el = document.getElementById("code-react");
      if (el) {
        vscode.postMessage({ type: "saveComponent", text: el.textContent || "" });
      }
    });
    document.getElementById("saveMobileBtn").addEventListener("click", (e) => {
      const ext = e.currentTarget.getAttribute("data-ext") || "kt";
      const el = document.getElementById("code-mobile");
      if (el) {
        vscode.postMessage({ type: "saveMobile", text: el.textContent || "", ext });
      }
    });
    document.querySelectorAll("button[data-mobile-target]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.getAttribute("data-mobile-target");
        if (target) {
          vscode.postMessage({ type: "setMobileTarget", target });
        }
      });
    });
    document.getElementById("exportAssetBtn").addEventListener("click", () => {
      const select = document.getElementById("exportFormatSelect");
      const format = select ? select.value : "PNG";
      vscode.postMessage({ type: "exportAsset", format });
    });
    const selectRootBtn = document.getElementById("selectRootBtn");
    if (selectRootBtn) {
      selectRootBtn.addEventListener("click", () => {
        const id = selectRootBtn.getAttribute("data-root-id");
        if (id) vscode.postMessage({ type: "selectNode", nodeId: id });
      });
    }
    document.querySelectorAll("button[data-copy]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.getAttribute("data-copy");
        const el = document.getElementById("code-" + key);
        if (el) {
          vscode.postMessage({ type: "copy", text: el.textContent || "" });
        }
      });
    });

    // Interactive Canvas: pan, zoom, and layer click-to-inspect
    const viewport = document.getElementById("canvasViewport");
    const stage = document.getElementById("canvasStage");
    const tooltip = document.getElementById("canvasTooltip");
    if (viewport && stage) {
      const rw = Number(viewport.getAttribute("data-root-w")) || 390;
      const rh = Number(viewport.getAttribute("data-root-h")) || 600;
      let scale = 1;
      let panX = 16;
      let panY = 16;
      const applyTransform = () => {
        stage.style.transform = "translate(" + panX + "px, " + panY + "px) scale(" + scale + ")";
      };
      const fitCanvas = () => {
        const vw = Math.max(200, viewport.clientWidth - 24);
        const vh = Math.max(200, viewport.clientHeight - 36);
        scale = Math.min(1, vw / rw, vh / rh);
        panX = Math.max(8, (viewport.clientWidth - rw * scale) / 2);
        panY = Math.max(8, (viewport.clientHeight - rh * scale) / 2);
        applyTransform();
      };
      fitCanvas();

      document.getElementById("zoomInBtn").addEventListener("click", () => {
        scale = Math.min(4, scale * 1.25);
        applyTransform();
      });
      document.getElementById("zoomOutBtn").addEventListener("click", () => {
        scale = Math.max(0.15, scale / 1.25);
        applyTransform();
      });
      document.getElementById("zoomResetBtn").addEventListener("click", () => {
        scale = 1;
        panX = 16;
        panY = 16;
        applyTransform();
      });
      document.getElementById("zoomFitBtn").addEventListener("click", fitCanvas);

      viewport.addEventListener("wheel", (e) => {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.12 : 0.89;
        scale = Math.max(0.15, Math.min(4, scale * factor));
        applyTransform();
      }, { passive: false });

      let dragging = false;
      let moved = false;
      let startX = 0;
      let startY = 0;
      viewport.addEventListener("mousedown", (e) => {
        dragging = true;
        moved = false;
        startX = e.clientX - panX;
        startY = e.clientY - panY;
      });
      window.addEventListener("mousemove", (e) => {
        if (!dragging) return;
        moved = true;
        panX = e.clientX - startX;
        panY = e.clientY - startY;
        applyTransform();
      });
      window.addEventListener("mouseup", () => {
        dragging = false;
      });

      document.querySelectorAll(".layer-box").forEach((rect) => {
        rect.addEventListener("mouseenter", () => {
          if (tooltip) {
            tooltip.textContent = rect.getAttribute("data-node-label") || "";
          }
        });
        rect.addEventListener("click", (e) => {
          if (moved) return;
          e.stopPropagation();
          const destId = rect.getAttribute("data-dest-id");
          if (${prototypeMode ? "true" : "false"} && destId) {
            vscode.postMessage({ type: "navigateFrame", destinationId: destId });
            return;
          }
          const nodeId = rect.getAttribute("data-node-id");
          if (nodeId) {
            vscode.postMessage({ type: "selectNode", nodeId });
          }
        });
      });
    }
  </script>
</body>
</html>`;
}

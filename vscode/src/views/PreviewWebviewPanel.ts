import * as crypto from "node:crypto";
import * as vscode from "vscode";
import type { AssetFormat } from "../domain/asset/exporter";
import type { DesignNode } from "../domain/design/models";
import type { MobileTarget } from "../domain/suggestion/mobileMapper";
import type { TokenMatch } from "../domain/suggestion/tokenMatcher";
import type { DetectedFramework } from "../workspace/awareness";
import { buildPreviewHtml } from "./previewHtml";

export interface PreviewPanelOptions {
  framework?: DetectedFramework;
  styling?: "tailwind" | "css";
  mobileTarget?: MobileTarget;
  tokenMatches?: TokenMatch[];
  onRequestImage?: (nodeId: string) => Promise<string | undefined>;
  onLoadNode?: (nodeId: string) => Promise<DesignNode | undefined>;
  onSelectNode?: (node: DesignNode) => void;
  onCopyPromptPack?: (node: DesignNode) => Promise<void>;
  onCompareScreenshot?: (node: DesignNode) => Promise<void>;
  onExportAsset?: (node: DesignNode, format: AssetFormat) => Promise<void>;
  onSaveComponent?: (code: string, node: DesignNode, extOverride?: string) => Promise<void>;
}

function findNodeInTree(root: DesignNode, nodeId: string): DesignNode | undefined {
  if (root.id === nodeId) {
    return root;
  }
  for (const child of root.children) {
    const found = findNodeInTree(child, nodeId);
    if (found) {
      return found;
    }
  }
  return undefined;
}

/**
 * Interactive Canvas & Code Preview Webview panel (OQ-006).
 */
export class PreviewWebviewPanel {
  private static currentPanel: PreviewWebviewPanel | undefined;
  private readonly panel: vscode.WebviewPanel;
  private canvasRoot: DesignNode;
  private node: DesignNode;
  private imageBase64: string | undefined;
  private framework: DetectedFramework | undefined;
  private styling: "tailwind" | "css";
  private mobileTarget: MobileTarget;
  private prototypeMode = false;
  private disposed = false;
  private frameHistory: DesignNode[] = [];
  private tokenMatches: TokenMatch[];
  private readonly onRequestImage?: (nodeId: string) => Promise<string | undefined>;
  private readonly onLoadNode?: (nodeId: string) => Promise<DesignNode | undefined>;
  private readonly onSelectNode?: (node: DesignNode) => void;
  private readonly onCopyPromptPack?: (node: DesignNode) => Promise<void>;
  private readonly onCompareScreenshot?: (node: DesignNode) => Promise<void>;
  private readonly onExportAsset?: (node: DesignNode, format: AssetFormat) => Promise<void>;
  private readonly onSaveComponent?: (
    code: string,
    node: DesignNode,
    extOverride?: string,
  ) => Promise<void>;

  private constructor(
    panel: vscode.WebviewPanel,
    node: DesignNode,
    options: PreviewPanelOptions,
  ) {
    this.panel = panel;
    this.canvasRoot = node;
    this.node = node;
    this.framework = options.framework;
    this.styling = options.styling ?? "tailwind";
    this.mobileTarget = options.mobileTarget ?? "jetpack-compose";
    this.tokenMatches = options.tokenMatches ?? [];
    this.onRequestImage = options.onRequestImage;
    this.onLoadNode = options.onLoadNode;
    this.onSelectNode = options.onSelectNode;
    this.onCopyPromptPack = options.onCopyPromptPack;
    this.onCompareScreenshot = options.onCompareScreenshot;
    this.onExportAsset = options.onExportAsset;
    this.onSaveComponent = options.onSaveComponent;

    this.panel.onDidDispose(() => {
      this.disposed = true;
      PreviewWebviewPanel.currentPanel = undefined;
    });

    this.panel.webview.onDidReceiveMessage(
      async (msg: {
        type?: string;
        text?: string;
        styling?: "tailwind" | "css";
        target?: MobileTarget;
        nodeId?: string;
        destinationId?: string;
        format?: AssetFormat;
        ext?: string;
      }) => {
        if (msg.type === "copy" && typeof msg.text === "string") {
          await vscode.env.clipboard.writeText(msg.text);
          vscode.window.showInformationMessage("Copied snippet to clipboard.");
        } else if (
          msg.type === "setStyling" &&
          (msg.styling === "tailwind" || msg.styling === "css")
        ) {
          this.styling = msg.styling;
          this.render();
        } else if (
          msg.type === "setMobileTarget" &&
          (msg.target === "react-native" ||
            msg.target === "flutter" ||
            msg.target === "swiftui" ||
            msg.target === "jetpack-compose")
        ) {
          this.mobileTarget = msg.target;
          this.render();
        } else if (msg.type === "selectNode" && typeof msg.nodeId === "string") {
          const picked = findNodeInTree(this.canvasRoot, msg.nodeId);
          if (picked) {
            this.node = picked;
            this.panel.title = `Figcraft Canvas: ${picked.name}`;
            this.onSelectNode?.(picked);
            this.render();
          }
        } else if (
          msg.type === "saveComponent" &&
          typeof msg.text === "string" &&
          this.onSaveComponent
        ) {
          await this.onSaveComponent(msg.text, this.node);
        } else if (
          msg.type === "saveMobile" &&
          typeof msg.text === "string" &&
          this.onSaveComponent
        ) {
          await this.onSaveComponent(msg.text, this.node, msg.ext);
        } else if (msg.type === "exportAsset" && this.onExportAsset) {
          const fmt =
            msg.format === "SVG" || msg.format === "JPG" || msg.format === "PDF"
              ? msg.format
              : "PNG";
          await this.onExportAsset(this.node, fmt);
        } else if (msg.type === "copyPromptPack" && this.onCopyPromptPack) {
          await this.onCopyPromptPack(this.node);
        } else if (msg.type === "compareScreenshot" && this.onCompareScreenshot) {
          await this.onCompareScreenshot(this.node);
        } else if (msg.type === "togglePrototype") {
          this.prototypeMode = !this.prototypeMode;
          this.render();
        } else if (msg.type === "navigateFrame" && typeof msg.destinationId === "string") {
          const destNode = this.onLoadNode
            ? await this.onLoadNode(msg.destinationId)
            : findNodeInTree(this.canvasRoot, msg.destinationId);
          if (destNode) {
            this.frameHistory.push(this.canvasRoot);
            this.canvasRoot = destNode;
            this.node = destNode;
            this.imageBase64 = undefined;
            this.panel.title = `Figcraft Canvas: ${destNode.name}`;
            this.onSelectNode?.(destNode);
            this.render();
            void this.loadCanvasImage();
          }
        } else if (msg.type === "navigateBack" && this.frameHistory.length > 0) {
          const prev = this.frameHistory.pop()!;
          this.canvasRoot = prev;
          this.node = prev;
          this.imageBase64 = undefined;
          this.panel.title = `Figcraft Canvas: ${prev.name}`;
          this.onSelectNode?.(prev);
          this.render();
          void this.loadCanvasImage();
        } else if (msg.type === "loadPreview") {
          await this.loadCanvasImage();
        }
      },
    );

    this.render();
    void this.loadCanvasImage();
  }

  private async loadCanvasImage(): Promise<void> {
    if (!this.onRequestImage || this.disposed) {
      return;
    }
    try {
      const base64 = await this.onRequestImage(this.canvasRoot.id);
      if (base64 && !this.disposed) {
        this.imageBase64 = base64;
        this.render();
      }
    } catch (err) {
      if (this.disposed) {
        return;
      }
      const message = err instanceof Error ? err.message : String(err);
      vscode.window.showErrorMessage(`Failed to load visual preview: ${message}`);
    }
  }

  public static show(
    node: DesignNode,
    options: PreviewPanelOptions = {},
  ): PreviewWebviewPanel {
    if (PreviewWebviewPanel.currentPanel) {
      PreviewWebviewPanel.currentPanel.panel.reveal(vscode.ViewColumn.Beside);
      PreviewWebviewPanel.currentPanel.update(node, options);
      return PreviewWebviewPanel.currentPanel;
    }

    const panel = vscode.window.createWebviewPanel(
      "figcraftPreview",
      `Figcraft Canvas: ${node.name}`,
      vscode.ViewColumn.Beside,
      { enableScripts: true },
    );

    PreviewWebviewPanel.currentPanel = new PreviewWebviewPanel(panel, node, options);
    return PreviewWebviewPanel.currentPanel;
  }

  public update(
    node: DesignNode,
    options: {
      framework?: DetectedFramework;
      styling?: "tailwind" | "css";
      tokenMatches?: TokenMatch[];
    } = {},
  ): void {
    this.canvasRoot = node;
    this.node = node;
    this.imageBase64 = undefined;
    this.framework = options.framework ?? this.framework;
    this.styling = options.styling ?? this.styling;
    this.tokenMatches = options.tokenMatches ?? this.tokenMatches;
    this.panel.title = `Figcraft Canvas: ${node.name}`;
    this.render();
    void this.loadCanvasImage();
  }

  private render(): void {
    if (this.disposed) {
      return;
    }
    const nonce = crypto.randomBytes(16).toString("hex");
    this.panel.webview.html = buildPreviewHtml({
      node: this.node,
      canvasRoot: this.canvasRoot,
      imageBase64: this.imageBase64,
      framework: this.framework,
      styling: this.styling,
      mobileTarget: this.mobileTarget,
      prototypeMode: this.prototypeMode,
      canGoBack: this.frameHistory.length > 0,
      tokenMatches: this.tokenMatches,
      nonce,
    });
  }
}

import * as vscode from "vscode";
import type { DesignComment, DesignCommentReply } from "../domain/design/models";
import { FigcraftState } from "../figcraftState";
import { BaseFigcraftTreeViewProvider, createMessageTreeItem } from "./base";

type CommentElement =
  | { kind: "message"; label: string }
  | { kind: "thread"; comment: DesignComment }
  | { kind: "reply"; reply: DesignCommentReply };

/**
 * Comments view provider for Designer <-> Developer communication.
 */
export class CommentsViewProvider extends BaseFigcraftTreeViewProvider {
  constructor(private readonly state: FigcraftState) {
    super();
  }

  public getTreeItem(element: unknown): vscode.TreeItem {
    const el = element as CommentElement;
    if (el.kind === "message") {
      return createMessageTreeItem(el.label);
    }
    if (el.kind === "reply") {
      const who = el.reply.author ? `${el.reply.author}: ` : "";
      const item = new vscode.TreeItem(`${who}${el.reply.text}`, vscode.TreeItemCollapsibleState.None);
      item.iconPath = new vscode.ThemeIcon("reply");
      item.contextValue = "figcraftCommentReply";
      return item;
    }

    const { comment } = el;
    const who = comment.author ? `${comment.author}: ` : "";
    const collapsible =
      comment.replies.length > 0
        ? vscode.TreeItemCollapsibleState.Expanded
        : vscode.TreeItemCollapsibleState.None;
    const item = new vscode.TreeItem(`${who}${comment.text}`, collapsible);
    const target = comment.frameName ?? comment.pageName ?? "";
    const status = comment.resolved ? "resolved" : "open";
    item.description = target ? `[${status}] ${target}` : `[${status}]`;
    item.iconPath = new vscode.ThemeIcon(comment.resolved ? "check" : "comment-discussion");
    item.contextValue = "figcraftCommentThread";
    return item;
  }

  public getChildren(element?: unknown): vscode.TreeItem[] {
    const el = element as CommentElement | undefined;
    if (!el) {
      if (this.state.comments.length === 0) {
        return [
          {
            kind: "message",
            label:
              this.state.connection.state === "connected"
                ? "No open comments (click + to add comment on selected node)"
                : "Connect to FigCraft MCP to view comments",
          },
        ] as unknown as vscode.TreeItem[];
      }
      return this.state.comments.map((comment) => ({
        kind: "thread" as const,
        comment,
      })) as unknown as vscode.TreeItem[];
    }

    if (el.kind === "thread") {
      return el.comment.replies.map((reply) => ({
        kind: "reply" as const,
        reply,
      })) as unknown as vscode.TreeItem[];
    }

    return [];
  }
}

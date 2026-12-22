import * as vscode from "vscode";
import { detectWorkspaceProfile, type WorkspaceProfile } from "./workspace/awareness";

export { detectWorkspaceProfile, type WorkspaceProfile };

/**
 * Returns the first workspace folder, if any.
 */
export function getWorkspaceFolder(): vscode.WorkspaceFolder | undefined {
  const folders = vscode.workspace.workspaceFolders;
  if (!folders || folders.length === 0) {
    return undefined;
  }
  return folders[0];
}

/**
 * Detects the active workspace profile (read-only), or undefined if no folder is open.
 */
export function getActiveWorkspaceProfile(): WorkspaceProfile | undefined {
  const folder = getWorkspaceFolder();
  if (!folder) {
    return undefined;
  }
  return detectWorkspaceProfile(folder.uri.fsPath);
}

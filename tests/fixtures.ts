import type { WorkspaceFile } from "../src/domain/scan";

export function workspaceFile(relativePath: string, content: string, modifiedAt?: number): WorkspaceFile {
  const parts = relativePath.split("/");
  return {
    id: relativePath,
    relativePath,
    name: parts.at(-1) ?? relativePath,
    directory: parts.slice(0, -1).join("/"),
    sizeBytes: content.length,
    modifiedAt,
    content
  };
}

export function workspaceFileWithoutModifiedAt(relativePath: string, content: string): WorkspaceFile {
  const { modifiedAt: _modifiedAt, ...file } = workspaceFile(relativePath, content);
  return file;
}

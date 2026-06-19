export type ScanDiagnosticCode =
  | "WorkspaceSelectionCanceled"
  | "WorkspaceAccessDenied"
  | "FileReadDenied"
  | "InvalidMarkdownEncoding"
  | "MarkdownFileTooLarge"
  | "SymlinkSkipped"
  | "ScanBudgetExceeded"
  | "EmptyWorkspace";

export type ScanDiagnosticSeverity = "info" | "warning" | "error";

export interface ScanDiagnostic {
  code: ScanDiagnosticCode;
  severity: ScanDiagnosticSeverity;
  message: string;
  path?: string;
}

export interface WorkspaceFile {
  id: string;
  relativePath: string;
  name: string;
  directory: string;
  sizeBytes: number;
  modifiedAt?: number;
  content: string;
}

export interface ScanSummary {
  workspaceName?: string;
  workspacePath?: string;
  filesRead: number;
  skippedFiles: number;
  totalBytes: number;
  scannedAt: string;
}

export interface WorkspaceInventory {
  workspacePath?: string;
  files: WorkspaceFile[];
  diagnostics: ScanDiagnostic[];
  summary: ScanSummary;
}

export interface AppState {
  workspacePath?: string;
  lastThesisId?: string;
  lastStage?: string;
  ciceroProvider?: string;
  ciceroModel?: string;
  ciceroApiKey?: string;
}

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, Default, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    pub workspace_path: Option<String>,
    pub last_thesis_id: Option<String>,
    pub last_stage: Option<String>,
    pub cicero_provider: Option<String>,
    pub cicero_model: Option<String>,
    // Never serialized: keeps the key out of settings.json on disk and out of
    // every IPC payload to the webview. Deserialize stays enabled so keys in
    // pre-existing settings files load (and are dropped on next save).
    #[serde(skip_serializing)]
    pub cicero_api_key: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct CiceroProviderOutput {
    pub text: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct CommandError {
    pub code: String,
    pub message: String,
}

impl CommandError {
    pub fn new(code: impl Into<String>, message: impl Into<String>) -> Self {
        Self {
            code: code.into(),
            message: message.into(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ScanDiagnostic {
    pub code: String,
    pub severity: String,
    pub message: String,
    pub path: Option<String>,
}

impl ScanDiagnostic {
    pub fn warning(
        code: impl Into<String>,
        message: impl Into<String>,
        path: Option<String>,
    ) -> Self {
        Self {
            code: code.into(),
            severity: "warning".to_string(),
            message: message.into(),
            path,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceFile {
    pub id: String,
    pub relative_path: String,
    pub name: String,
    pub directory: String,
    pub size_bytes: u64,
    pub modified_at: Option<u64>,
    pub content: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ScanSummary {
    pub workspace_name: Option<String>,
    pub workspace_path: Option<String>,
    pub files_read: usize,
    pub skipped_files: usize,
    pub total_bytes: u64,
    pub scanned_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceInventory {
    pub workspace_path: Option<String>,
    pub files: Vec<WorkspaceFile>,
    pub diagnostics: Vec<ScanDiagnostic>,
    pub summary: ScanSummary,
}

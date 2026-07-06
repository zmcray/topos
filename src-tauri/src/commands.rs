use std::{
    env, fs,
    path::{Path, PathBuf},
    process::Command,
    sync::Mutex,
};

use tauri::State;
use tauri_plugin_dialog::DialogExt;

use serde::Deserialize;

use crate::{
    decision_log::{append_decision_to_workspace, write_decision_to_workspace},
    draft_writer::{save_draft_to_workspace, write_draft_to_workspace},
    paper_scaffold::create_paper_in_workspace,
    scanner::{canonical_workspace_root, scan_workspace_root},
    settings::save_settings,
    types::{AppSettings, CiceroProviderOutput, CommandError, WorkspaceInventory},
};

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StageArtifactWrite {
    pub relative_path: String,
    pub expected_modified_at: Option<u64>,
    pub content: String,
}

const CLAUDE_CODE_PROVIDER: &str = "claude-code";
const MAX_CICERO_PROMPT_CHARS: usize = 80_000;

#[tauri::command]
pub async fn choose_workspace(
    app: tauri::AppHandle,
    state: State<'_, Mutex<AppSettings>>,
) -> Result<WorkspaceInventory, CommandError> {
    let Some(folder) = app.dialog().file().blocking_pick_folder() else {
        return Err(CommandError::new(
            "WorkspaceSelectionCanceled",
            "Workspace selection was canceled.",
        ));
    };

    let path = folder.into_path().map_err(|_| {
        CommandError::new(
            "WorkspaceAccessDenied",
            "Selected folder could not be converted to a local filesystem path.",
        )
    })?;
    let canonical = canonical_workspace_root(&path)?;

    {
        let mut settings = state.lock().map_err(|_| {
            CommandError::new("WorkspaceAccessDenied", "Could not lock app settings.")
        })?;
        settings.workspace_path = Some(canonical.to_string_lossy().to_string());
        save_settings(&settings).map_err(|error| {
            CommandError::new(
                "WorkspaceAccessDenied",
                format!("Could not persist selected workspace: {error}"),
            )
        })?;
    }

    scan_workspace_root(&canonical)
}

#[tauri::command]
pub async fn scan_workspace(
    state: State<'_, Mutex<AppSettings>>,
) -> Result<WorkspaceInventory, CommandError> {
    let workspace = {
        let settings = state.lock().map_err(|_| {
            CommandError::new("WorkspaceAccessDenied", "Could not lock app settings.")
        })?;
        settings.workspace_path.clone()
    };

    let Some(workspace) = workspace else {
        return Err(CommandError::new(
            "WorkspaceAccessDenied",
            "No workspace has been selected.",
        ));
    };

    let canonical = canonical_workspace_root(&PathBuf::from(workspace))?;
    scan_workspace_root(&canonical)
}

#[tauri::command]
pub async fn create_paper(
    working_title: String,
    state: State<'_, Mutex<AppSettings>>,
) -> Result<WorkspaceInventory, CommandError> {
    let workspace = {
        let settings = state.lock().map_err(|_| {
            CommandError::new("WorkspaceAccessDenied", "Could not lock app settings.")
        })?;
        settings.workspace_path.clone()
    };

    let Some(workspace) = workspace else {
        return Err(CommandError::new(
            "WorkspaceAccessDenied",
            "Select a workspace before creating a paper.",
        ));
    };

    create_paper_in_workspace(&PathBuf::from(workspace), &working_title)
}

#[tauri::command]
pub async fn save_draft(
    thesis_folder: String,
    relative_path: Option<String>,
    expected_modified_at: Option<u64>,
    content: String,
    state: State<'_, Mutex<AppSettings>>,
) -> Result<WorkspaceInventory, CommandError> {
    let workspace = {
        let settings = state.lock().map_err(|_| {
            CommandError::new("WorkspaceAccessDenied", "Could not lock app settings.")
        })?;
        settings.workspace_path.clone()
    };

    let Some(workspace) = workspace else {
        return Err(CommandError::new(
            "WorkspaceAccessDenied",
            "No workspace has been selected.",
        ));
    };

    save_draft_to_workspace(
        &PathBuf::from(workspace),
        &thesis_folder,
        relative_path.as_deref(),
        expected_modified_at,
        &content,
    )
}

#[tauri::command]
pub async fn save_stage_artifact(
    thesis_folder: String,
    relative_path: String,
    expected_modified_at: Option<u64>,
    content: String,
    state: State<'_, Mutex<AppSettings>>,
) -> Result<WorkspaceInventory, CommandError> {
    let workspace = {
        let settings = state.lock().map_err(|_| {
            CommandError::new("WorkspaceAccessDenied", "Could not lock app settings.")
        })?;
        settings.workspace_path.clone()
    };

    let Some(workspace) = workspace else {
        return Err(CommandError::new(
            "WorkspaceAccessDenied",
            "No workspace has been selected.",
        ));
    };

    save_draft_to_workspace(
        &PathBuf::from(workspace),
        &thesis_folder,
        Some(relative_path.as_str()),
        expected_modified_at,
        &content,
    )
}

/// Writes several stage artifacts plus one decision entry, then scans the
/// workspace once — a block save used to trigger a full rescan per file.
#[tauri::command]
pub async fn save_stage_artifacts(
    thesis_folder: String,
    writes: Vec<StageArtifactWrite>,
    stage: String,
    decision: String,
    why: String,
    original: Option<String>,
    replacement: Option<String>,
    state: State<'_, Mutex<AppSettings>>,
) -> Result<WorkspaceInventory, CommandError> {
    let workspace = {
        let settings = state.lock().map_err(|_| {
            CommandError::new("WorkspaceAccessDenied", "Could not lock app settings.")
        })?;
        settings.workspace_path.clone()
    };

    let Some(workspace) = workspace else {
        return Err(CommandError::new(
            "WorkspaceAccessDenied",
            "No workspace has been selected.",
        ));
    };

    let workspace = PathBuf::from(workspace);
    for write in &writes {
        write_draft_to_workspace(
            &workspace,
            &thesis_folder,
            Some(write.relative_path.as_str()),
            write.expected_modified_at,
            &write.content,
        )?;
    }

    let root = write_decision_to_workspace(
        &workspace,
        &thesis_folder,
        &stage,
        &decision,
        &why,
        original.as_deref(),
        replacement.as_deref(),
    )?;
    scan_workspace_root(&root)
}

#[tauri::command]
pub async fn append_decision(
    thesis_folder: String,
    stage: String,
    decision: String,
    why: String,
    original: Option<String>,
    replacement: Option<String>,
    state: State<'_, Mutex<AppSettings>>,
) -> Result<WorkspaceInventory, CommandError> {
    let workspace = {
        let settings = state.lock().map_err(|_| {
            CommandError::new("WorkspaceAccessDenied", "Could not lock app settings.")
        })?;
        settings.workspace_path.clone()
    };

    let Some(workspace) = workspace else {
        return Err(CommandError::new(
            "WorkspaceAccessDenied",
            "No workspace has been selected.",
        ));
    };

    append_decision_to_workspace(
        &PathBuf::from(workspace),
        &thesis_folder,
        &stage,
        &decision,
        &why,
        original.as_deref(),
        replacement.as_deref(),
    )
}

#[tauri::command]
pub async fn load_review_state() -> Result<String, CommandError> {
    Ok(crate::settings::load_review_state())
}

#[tauri::command]
pub async fn save_review_state(raw: String) -> Result<(), CommandError> {
    crate::settings::save_review_state(&raw).map_err(|error| {
        CommandError::new(
            "ReviewStateInvalid",
            format!("Could not persist review state: {error}"),
        )
    })
}

#[tauri::command]
pub async fn load_session_state() -> Result<String, CommandError> {
    Ok(crate::settings::load_session_state())
}

#[tauri::command]
pub async fn save_session_state(raw: String) -> Result<(), CommandError> {
    crate::settings::save_session_state(&raw).map_err(|error| {
        CommandError::new(
            "SessionStateInvalid",
            format!("Could not persist session state: {error}"),
        )
    })
}

#[tauri::command]
pub async fn load_app_state(
    state: State<'_, Mutex<AppSettings>>,
) -> Result<AppSettings, CommandError> {
    let settings = state
        .lock()
        .map_err(|_| CommandError::new("WorkspaceAccessDenied", "Could not lock app settings."))?;
    Ok(settings.clone())
}

#[tauri::command]
pub async fn save_selection(
    thesis_id: Option<String>,
    stage: Option<String>,
    state: State<'_, Mutex<AppSettings>>,
) -> Result<AppSettings, CommandError> {
    let mut settings = state
        .lock()
        .map_err(|_| CommandError::new("WorkspaceAccessDenied", "Could not lock app settings."))?;
    settings.last_thesis_id = thesis_id;
    settings.last_stage = stage;
    save_settings(&settings).map_err(|error| {
        CommandError::new(
            "WorkspaceAccessDenied",
            format!("Could not persist app selection: {error}"),
        )
    })?;
    Ok(settings.clone())
}

#[tauri::command]
pub async fn save_agent_settings(
    provider: String,
    model: String,
    api_key: String,
    state: State<'_, Mutex<AppSettings>>,
) -> Result<AppSettings, CommandError> {
    let mut settings = state
        .lock()
        .map_err(|_| CommandError::new("WorkspaceAccessDenied", "Could not lock app settings."))?;
    settings.cicero_provider = non_empty(provider);
    settings.cicero_model = non_empty(model);
    settings.cicero_api_key = non_empty(api_key);
    save_settings(&settings).map_err(|error| {
        CommandError::new(
            "WorkspaceAccessDenied",
            format!("Could not persist Cicero provider settings: {error}"),
        )
    })?;
    Ok(settings.clone())
}

#[tauri::command]
pub async fn run_cicero_provider(
    provider: String,
    model: String,
    prompt: String,
    state: State<'_, Mutex<AppSettings>>,
) -> Result<CiceroProviderOutput, CommandError> {
    if provider.trim().to_lowercase() != CLAUDE_CODE_PROVIDER {
        return Err(CommandError::new(
            "CiceroProviderUnsupported",
            "Only the claude-code provider can run without direct API credits.",
        ));
    }

    let trimmed_prompt = prompt.trim();
    if trimmed_prompt.is_empty() {
        return Err(CommandError::new(
            "CiceroPromptMissing",
            "Cicero needs a prompt before Claude Code can run.",
        ));
    }

    let workspace = {
        let settings = state.lock().map_err(|_| {
            CommandError::new("WorkspaceAccessDenied", "Could not lock app settings.")
        })?;
        settings.workspace_path.clone()
    };
    let working_directory = workspace.as_deref().map(PathBuf::from);
    let prompt = truncate_chars(trimmed_prompt, MAX_CICERO_PROMPT_CHARS);
    let model = non_empty(model).unwrap_or_else(|| "sonnet".to_string());

    let mut not_found = Vec::new();
    let mut last_failure: Option<String> = None;

    for executable in claude_code_candidates() {
        let mut command = Command::new(&executable);
        command
            .arg("-p")
            .arg("--output-format")
            .arg("text")
            .arg("--model")
            .arg(&model)
            .arg("--max-turns")
            .arg("1")
            .arg("--no-session-persistence")
            .arg("--disallowedTools")
            .arg("*")
            .arg("--")
            .arg(&prompt)
            .env_remove("ANTHROPIC_API_KEY")
            .env_remove("ANTHROPIC_AUTH_TOKEN")
            .env_remove("ANTHROPIC_BASE_URL")
            .env_remove("CLAUDE_CODE_USE_BEDROCK")
            .env_remove("CLAUDE_CODE_USE_VERTEX")
            .env_remove("CLAUDE_CODE_USE_FOUNDRY");

        if let Some(directory) = working_directory.as_deref() {
            command.current_dir(directory);
        }

        let output = match command.output() {
            Ok(output) => output,
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
                not_found.push(display_path(&executable));
                continue;
            }
            Err(error) => {
                last_failure = Some(format!("{}: {error}", display_path(&executable)));
                continue;
            }
        };

        if output.status.success() {
            let text = String::from_utf8_lossy(&output.stdout).trim().to_string();
            if text.is_empty() {
                return Err(CommandError::new(
                    "CiceroProviderEmpty",
                    "Claude Code returned an empty response.",
                ));
            }
            return Ok(CiceroProviderOutput { text });
        }

        let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
        let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
        let failure = if stderr.is_empty() { stdout } else { stderr };
        last_failure = Some(truncate_chars(&failure, 400));
    }

    if not_found.len() == claude_code_candidates().len() {
        return Err(CommandError::new(
            "ClaudeCodeNotFound",
            "Could not find the Claude Code CLI. Install it, run `claude` once in Terminal, and log in with your Claude Pro or Max account.",
        ));
    }

    Err(CommandError::new(
        "ClaudeCodeFailed",
        last_failure
            .unwrap_or_else(|| "Claude Code failed before returning a response.".to_string()),
    ))
}

#[tauri::command]
pub async fn import_documents(
    thesis_folder: String,
    app: tauri::AppHandle,
    state: State<'_, Mutex<AppSettings>>,
) -> Result<WorkspaceInventory, CommandError> {
    let workspace = {
        let settings = state.lock().map_err(|_| {
            CommandError::new("WorkspaceAccessDenied", "Could not lock app settings.")
        })?;
        settings.workspace_path.clone()
    };

    let Some(workspace) = workspace else {
        return Err(CommandError::new(
            "WorkspaceAccessDenied",
            "No workspace has been selected.",
        ));
    };

    let Some(files) = app
        .dialog()
        .file()
        .add_filter("Markdown and text", &["md", "markdown", "txt"])
        .blocking_pick_files()
    else {
        return Err(CommandError::new(
            "DocumentImportCanceled",
            "Document import was canceled.",
        ));
    };

    let root = canonical_workspace_root(&PathBuf::from(workspace))?;
    let thesis_dir = root.join(&thesis_folder);
    let canonical_thesis = fs::canonicalize(&thesis_dir).map_err(|error| {
        CommandError::new(
            "DocumentImportFailed",
            format!("Could not access thesis folder: {error}"),
        )
    })?;
    if !canonical_thesis.starts_with(&root) {
        return Err(CommandError::new(
            "DocumentImportFailed",
            "Thesis folder is outside the selected workspace.",
        ));
    }

    let target_dir = canonical_thesis.join("capture_sources");
    fs::create_dir_all(&target_dir).map_err(|error| {
        CommandError::new(
            "DocumentImportFailed",
            format!("Could not create capture_sources folder: {error}"),
        )
    })?;

    for file in files {
        let source = file.into_path().map_err(|_| {
            CommandError::new(
                "DocumentImportFailed",
                "Selected document could not be converted to a local filesystem path.",
            )
        })?;
        import_one_document(&source, &target_dir)?;
    }

    scan_workspace_root(&root)
}

#[tauri::command]
pub async fn clear_workspace(
    state: State<'_, Mutex<AppSettings>>,
) -> Result<AppSettings, CommandError> {
    let mut settings = state
        .lock()
        .map_err(|_| CommandError::new("WorkspaceAccessDenied", "Could not lock app settings."))?;
    settings.workspace_path = None;
    settings.last_thesis_id = None;
    settings.last_stage = None;
    save_settings(&settings).map_err(|error| {
        CommandError::new(
            "WorkspaceAccessDenied",
            format!("Could not clear app settings: {error}"),
        )
    })?;
    Ok(settings.clone())
}

fn non_empty(value: String) -> Option<String> {
    let trimmed = value.trim();
    if trimmed.is_empty() {
        None
    } else {
        Some(trimmed.to_string())
    }
}

fn claude_code_candidates() -> Vec<PathBuf> {
    // Known absolute locations first; the bare PATH lookup is last so a
    // writable directory early on PATH cannot shadow the real binary.
    let mut candidates = vec![
        PathBuf::from("/opt/homebrew/bin/claude"),
        PathBuf::from("/usr/local/bin/claude"),
    ];

    if let Some(home) = env::var_os("HOME") {
        let home = PathBuf::from(home);
        candidates.push(home.join(".local/bin/claude"));
        candidates.push(home.join(".claude/local/claude"));
    }

    candidates.push(PathBuf::from("claude"));
    candidates
}

fn display_path(path: &Path) -> String {
    path.to_string_lossy().to_string()
}

fn truncate_chars(value: &str, max_chars: usize) -> String {
    value.chars().take(max_chars).collect()
}

fn import_one_document(source: &Path, target_dir: &Path) -> Result<(), CommandError> {
    let extension = source
        .extension()
        .and_then(|extension| extension.to_str())
        .unwrap_or("")
        .to_lowercase();
    if !matches!(extension.as_str(), "md" | "markdown" | "txt") {
        return Err(CommandError::new(
            "DocumentImportUnsupported",
            "Only Markdown and plain text documents can be imported into Capture.",
        ));
    }

    let stem = source
        .file_stem()
        .and_then(|stem| stem.to_str())
        .map(sanitize_file_stem)
        .filter(|stem| !stem.is_empty())
        .unwrap_or_else(|| "capture-source".to_string());
    let target = next_available_path(target_dir, &stem, "md");

    if extension == "txt" {
        let text = fs::read_to_string(source).map_err(|error| {
            CommandError::new(
                "DocumentImportFailed",
                format!("Could not read text document: {error}"),
            )
        })?;
        let title = stem.replace('-', " ");
        fs::write(&target, format!("# {title}\n\n{text}")).map_err(|error| {
            CommandError::new(
                "DocumentImportFailed",
                format!("Could not write imported document: {error}"),
            )
        })?;
        return Ok(());
    }

    fs::copy(source, &target).map_err(|error| {
        CommandError::new(
            "DocumentImportFailed",
            format!("Could not copy document into capture_sources: {error}"),
        )
    })?;
    Ok(())
}

fn sanitize_file_stem(input: &str) -> String {
    let mut output = String::new();
    let mut last_was_dash = false;

    for character in input.chars() {
        let next = if character.is_ascii_alphanumeric() {
            last_was_dash = false;
            Some(character.to_ascii_lowercase())
        } else if character == '-' || character == '_' || character.is_whitespace() {
            if last_was_dash {
                None
            } else {
                last_was_dash = true;
                Some('-')
            }
        } else {
            None
        };

        if let Some(character) = next {
            output.push(character);
        }
    }

    output.trim_matches('-').to_string()
}

fn next_available_path(target_dir: &Path, stem: &str, extension: &str) -> PathBuf {
    let mut candidate = target_dir.join(format!("{stem}.{extension}"));
    let mut suffix = 2;
    while candidate.exists() {
        candidate = target_dir.join(format!("{stem}-{suffix}.{extension}"));
        suffix += 1;
    }
    candidate
}

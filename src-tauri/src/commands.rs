use std::{path::PathBuf, sync::Mutex};

use tauri::State;
use tauri_plugin_dialog::DialogExt;

use crate::{
    decision_log::append_decision_to_workspace,
    draft_writer::save_draft_to_workspace,
    paper_scaffold::create_paper_in_workspace,
    scanner::{canonical_workspace_root, scan_workspace_root},
    settings::save_settings,
    types::{AppSettings, CommandError, WorkspaceInventory},
};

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

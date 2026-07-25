use std::sync::Mutex;

pub mod commands;
pub mod decision_log;
pub mod draft_writer;
pub mod paper_scaffold;
mod path_utils;
pub mod scanner;
pub mod settings;
pub mod types;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let settings = settings::load_settings().unwrap_or_default();

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(Mutex::new(settings))
        .invoke_handler(tauri::generate_handler![
            commands::choose_workspace,
            commands::scan_workspace,
            commands::create_paper,
            commands::save_draft,
            commands::save_stage_artifact,
            commands::save_stage_artifacts,
            commands::append_decision,
            commands::load_app_state,
            commands::load_review_state,
            commands::save_review_state,
            commands::load_session_state,
            commands::save_session_state,
            commands::save_selection,
            commands::save_agent_settings,
            commands::run_cicero_provider,
            commands::import_documents,
            commands::clear_workspace
        ])
        .run(tauri::generate_context!())
        .expect("error while running Topos");
}

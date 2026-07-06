use std::{
    env, fs, io,
    path::{Path, PathBuf},
};

use crate::types::AppSettings;

pub fn load_settings() -> io::Result<AppSettings> {
    let path = settings_path();
    if !path.exists() {
        return Ok(AppSettings::default());
    }

    let raw = fs::read_to_string(path)?;
    Ok(serde_json::from_str(&raw).unwrap_or_default())
}

pub fn save_settings(settings: &AppSettings) -> io::Result<()> {
    let path = settings_path();
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }

    let raw = serde_json::to_string_pretty(settings)?;
    fs::write(path, raw)
}

const MAX_JSON_STATE_BYTES: usize = 2 * 1024 * 1024;

pub fn load_review_state() -> String {
    load_json_state(&review_state_path())
}

pub fn save_review_state(raw: &str) -> io::Result<()> {
    save_json_state(&review_state_path(), raw)
}

pub fn load_session_state() -> String {
    load_json_state(&session_state_path())
}

pub fn save_session_state(raw: &str) -> io::Result<()> {
    save_json_state(&session_state_path(), raw)
}

fn load_json_state(path: &Path) -> String {
    fs::read_to_string(path).unwrap_or_else(|_| "{}".to_string())
}

fn save_json_state(path: &Path, raw: &str) -> io::Result<()> {
    if raw.len() > MAX_JSON_STATE_BYTES {
        return Err(io::Error::new(
            io::ErrorKind::InvalidInput,
            "State payload exceeds the 2 MB limit.",
        ));
    }
    // Opaque JSON only — parse to reject arbitrary payloads without owning the schema.
    serde_json::from_str::<serde_json::Value>(raw)
        .map_err(|error| io::Error::new(io::ErrorKind::InvalidInput, error))?;

    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    fs::write(path, raw)
}

pub fn review_state_path() -> PathBuf {
    if let Ok(path) = env::var("TOPOS_REVIEW_STATE_PATH") {
        return PathBuf::from(path);
    }

    app_config_dir().join("review-state.json")
}

pub fn session_state_path() -> PathBuf {
    if let Ok(path) = env::var("TOPOS_SESSION_STATE_PATH") {
        return PathBuf::from(path);
    }

    app_config_dir().join("session-state.json")
}

pub fn settings_path() -> PathBuf {
    if let Ok(path) = env::var("TOPOS_SETTINGS_PATH") {
        return PathBuf::from(path);
    }

    app_config_dir().join("settings.json")
}

fn app_config_dir() -> PathBuf {
    if cfg!(target_os = "windows") {
        env::var_os("APPDATA")
            .map(PathBuf::from)
            .unwrap_or_else(|| home_dir().join("AppData").join("Roaming"))
            .join("Topos")
    } else if cfg!(target_os = "macos") {
        home_dir()
            .join("Library")
            .join("Application Support")
            .join("Topos")
    } else {
        env::var_os("XDG_CONFIG_HOME")
            .map(PathBuf::from)
            .unwrap_or_else(|| home_dir().join(".config"))
            .join("topos")
    }
}

fn home_dir() -> PathBuf {
    env::var_os("HOME")
        .map(PathBuf::from)
        .unwrap_or_else(|| Path::new(".").to_path_buf())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn round_trips_settings_to_app_local_json() {
        let temp = tempfile::tempdir().expect("tempdir");
        let settings_file = temp.path().join("settings.json");
        env::set_var("TOPOS_SETTINGS_PATH", &settings_file);

        let settings = AppSettings {
            workspace_path: Some("/tmp/workspace".to_string()),
            last_thesis_id: Some("thesis".to_string()),
            last_stage: Some("proof".to_string()),
            cicero_provider: Some("openai".to_string()),
            cicero_model: Some("gpt-4.1-mini".to_string()),
            cicero_api_key: Some("sk-local-test".to_string()),
        };

        save_settings(&settings).expect("save settings");
        let loaded = load_settings().expect("load settings");

        assert_eq!(
            loaded,
            AppSettings {
                cicero_api_key: None,
                ..settings
            }
        );

        let raw = fs::read_to_string(settings_path()).expect("read settings file");
        assert!(
            !raw.contains("sk-local-test"),
            "API key must never be persisted to disk"
        );
        env::remove_var("TOPOS_SETTINGS_PATH");
    }
}

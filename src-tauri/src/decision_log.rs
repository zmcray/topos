use std::{
    fs::{self, OpenOptions},
    io::{ErrorKind, Write},
    path::{Component, Path, PathBuf},
};

use crate::{
    scanner::{canonical_workspace_root, scan_workspace_root, DEFAULT_LIMITS},
    types::{CommandError, WorkspaceInventory},
};

pub fn append_decision_to_workspace(
    workspace_root: &Path,
    thesis_folder: &str,
    stage: &str,
    decision: &str,
    why: &str,
    original: Option<&str>,
    replacement: Option<&str>,
) -> Result<WorkspaceInventory, CommandError> {
    let root = write_decision_to_workspace(
        workspace_root,
        thesis_folder,
        stage,
        decision,
        why,
        original,
        replacement,
    )?;
    scan_workspace_root(&root)
}

// Appends the decision entry and returns the canonical root without scanning,
// so batched write commands can scan once at the end.
pub fn write_decision_to_workspace(
    workspace_root: &Path,
    thesis_folder: &str,
    stage: &str,
    decision: &str,
    why: &str,
    original: Option<&str>,
    replacement: Option<&str>,
) -> Result<PathBuf, CommandError> {
    let decision = single_line(decision);
    let why = single_line(why);
    if decision.is_empty() || why.is_empty() {
        return Err(CommandError::new(
            "DecisionInvalid",
            "Decision and rationale are required.",
        ));
    }

    let root = canonical_workspace_root(workspace_root)?;
    let thesis_folder = normalize_relative_path(thesis_folder)?;
    let target = root.join(thesis_folder).join("DECISIONS.md");

    ensure_target_under_root(&root, &target)?;
    validate_existing_target(&root, &target)?;

    if let Some(parent) = target.parent() {
        fs::create_dir_all(parent).map_err(|error| {
            CommandError::new(
                "DecisionTargetInvalid",
                format!("Could not create decision log folder: {error}"),
            )
        })?;
    }

    let payload = build_decision_payload(&target, stage, &decision, &why, original, replacement);
    let existing_len = fs::metadata(&target)
        .map(|metadata| metadata.len())
        .unwrap_or(0);
    if existing_len.saturating_add(payload.len() as u64) > DEFAULT_LIMITS.max_file_bytes {
        return Err(CommandError::new(
            "DecisionTooLarge",
            "Decision log exceeds the 1 MB markdown write limit.",
        ));
    }

    let mut file = OpenOptions::new()
        .create(true)
        .append(true)
        .open(&target)
        .map_err(|error| {
            CommandError::new(
                "DecisionAppendFailed",
                format!("Could not open decision log: {error}"),
            )
        })?;

    file.write_all(payload.as_bytes()).map_err(|error| {
        CommandError::new(
            "DecisionAppendFailed",
            format!("Could not append decision log: {error}"),
        )
    })?;

    Ok(root)
}

fn build_decision_payload(
    target: &Path,
    stage: &str,
    decision: &str,
    why: &str,
    original: Option<&str>,
    replacement: Option<&str>,
) -> String {
    let mut payload = String::new();
    if !target.exists() {
        payload.push_str("# Decisions\n\n");
    } else {
        payload.push('\n');
    }

    payload.push_str(&format!(
        "## {} - {}\n\n- Decision: {}\n- Why: {}\n",
        chrono::Utc::now().to_rfc3339(),
        readable_stage(stage),
        decision,
        why
    ));

    if let Some(original) = original.map(single_line).filter(|value| !value.is_empty()) {
        payload.push_str(&format!("- Original: {original}\n"));
    }

    if let Some(replacement) = replacement
        .map(single_line)
        .filter(|value| !value.is_empty())
    {
        payload.push_str(&format!("- Replacement: {replacement}\n"));
    }

    payload
}

fn normalize_relative_path(path: &str) -> Result<PathBuf, CommandError> {
    if path.trim().is_empty() {
        return Err(CommandError::new(
            "DecisionPathInvalid",
            "Decision path cannot be empty.",
        ));
    }

    let candidate = Path::new(path);
    if candidate.is_absolute() {
        return Err(CommandError::new(
            "DecisionPathInvalid",
            "Decision path must be relative to the workspace.",
        ));
    }

    let mut normalized = PathBuf::new();
    for component in candidate.components() {
        match component {
            Component::Normal(part) => normalized.push(part),
            _ => {
                return Err(CommandError::new(
                    "DecisionPathInvalid",
                    "Decision path may not contain traversal or special components.",
                ))
            }
        }
    }

    if normalized.as_os_str().is_empty() {
        return Err(CommandError::new(
            "DecisionPathInvalid",
            "Decision path cannot be empty.",
        ));
    }

    Ok(normalized)
}

fn ensure_target_under_root(root: &Path, target: &Path) -> Result<(), CommandError> {
    let parent = target.parent().ok_or_else(|| {
        CommandError::new(
            "DecisionTargetInvalid",
            "Decision log target must have a containing folder.",
        )
    })?;

    let existing_parent = nearest_existing_parent(parent);
    let canonical_parent = fs::canonicalize(&existing_parent).map_err(|error| {
        CommandError::new(
            "DecisionTargetInvalid",
            format!("Could not inspect decision log folder: {error}"),
        )
    })?;

    if !canonical_parent.starts_with(root) {
        return Err(CommandError::new(
            "DecisionTargetInvalid",
            "Decision log target resolves outside the selected workspace.",
        ));
    }

    Ok(())
}

fn validate_existing_target(root: &Path, target: &Path) -> Result<(), CommandError> {
    let metadata = match fs::symlink_metadata(target) {
        Ok(metadata) => metadata,
        Err(error) if error.kind() == ErrorKind::NotFound => return Ok(()),
        Err(error) => {
            return Err(CommandError::new(
                "DecisionTargetInvalid",
                format!("Could not inspect decision log target: {error}"),
            ))
        }
    };

    if metadata.file_type().is_symlink() || !metadata.is_file() {
        return Err(CommandError::new(
            "DecisionTargetInvalid",
            "Decision log target must be a regular markdown file.",
        ));
    }

    let canonical = fs::canonicalize(target).map_err(|error| {
        CommandError::new(
            "DecisionTargetInvalid",
            format!("Could not canonicalize decision log target: {error}"),
        )
    })?;

    if !canonical.starts_with(root) {
        return Err(CommandError::new(
            "DecisionTargetInvalid",
            "Decision log target resolves outside the selected workspace.",
        ));
    }

    Ok(())
}

fn nearest_existing_parent(path: &Path) -> PathBuf {
    let mut current = path;
    while !current.exists() {
        let Some(parent) = current.parent() else {
            break;
        };
        current = parent;
    }
    current.to_path_buf()
}

fn readable_stage(stage: &str) -> String {
    let mut result = String::new();
    let mut capitalize_next = true;

    for character in stage.trim().chars() {
        if character == '-' || character == '_' {
            result.push(' ');
            capitalize_next = true;
            continue;
        }

        if capitalize_next {
            for uppercase in character.to_uppercase() {
                result.push(uppercase);
            }
            capitalize_next = false;
        } else {
            result.push(character);
        }
    }

    let result = result.trim().to_string();
    if result.is_empty() {
        "Decision".to_string()
    } else {
        result
    }
}

fn single_line(value: &str) -> String {
    value.split_whitespace().collect::<Vec<_>>().join(" ")
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    #[test]
    fn creates_and_appends_decision_log() {
        let temp = tempfile::tempdir().expect("tempdir");
        fs::create_dir_all(temp.path().join("alpha")).expect("mkdir");

        append_decision_to_workspace(
            temp.path(),
            "alpha",
            "draft",
            "Accepted draft edit.",
            "Local draft proposal accepted in Topos.",
            Some("Original text."),
            Some("Replacement text."),
        )
        .expect("append");

        let content =
            fs::read_to_string(temp.path().join("alpha").join("DECISIONS.md")).expect("read");
        assert!(content.contains("Accepted draft edit."));
        assert!(content.contains("Original: Original text."));
        assert!(content.contains("Replacement: Replacement text."));
    }

    #[test]
    fn appends_to_existing_decision_log() {
        let temp = tempfile::tempdir().expect("tempdir");
        fs::create_dir_all(temp.path().join("alpha")).expect("mkdir");
        let log = temp.path().join("alpha").join("DECISIONS.md");
        fs::write(&log, "# Decisions\n\n- Decision: Existing.\n").expect("write");

        append_decision_to_workspace(
            temp.path(),
            "alpha",
            "draft",
            "Accepted draft edit.",
            "Local draft proposal accepted in Topos.",
            None,
            None,
        )
        .expect("append");

        let content = fs::read_to_string(log).expect("read");
        assert!(content.contains("Existing."));
        assert!(content.contains("Accepted draft edit."));
    }

    #[cfg(unix)]
    #[test]
    fn rejects_traversal_and_symlink_targets() {
        use std::os::unix::fs::symlink;

        let temp = tempfile::tempdir().expect("tempdir");
        fs::create_dir_all(temp.path().join("alpha")).expect("mkdir");
        let outside = tempfile::NamedTempFile::new().expect("outside");
        symlink(
            outside.path(),
            temp.path().join("alpha").join("DECISIONS.md"),
        )
        .expect("symlink");

        let symlink_error = append_decision_to_workspace(
            temp.path(),
            "alpha",
            "draft",
            "Decision",
            "Why",
            None,
            None,
        )
        .expect_err("reject symlink");
        assert_eq!(symlink_error.code, "DecisionTargetInvalid");

        let broken = temp.path().join("alpha").join("BROKEN_DECISIONS.md");
        symlink(temp.path().join("missing.md"), &broken).expect("broken symlink");
        fs::rename(&broken, temp.path().join("alpha").join("DECISIONS.md")).expect("rename");

        let broken_symlink_error = append_decision_to_workspace(
            temp.path(),
            "alpha",
            "draft",
            "Decision",
            "Why",
            None,
            None,
        )
        .expect_err("reject broken symlink");
        assert_eq!(broken_symlink_error.code, "DecisionTargetInvalid");

        let traversal_error = append_decision_to_workspace(
            temp.path(),
            "../outside",
            "draft",
            "Decision",
            "Why",
            None,
            None,
        )
        .expect_err("reject traversal");
        assert_eq!(traversal_error.code, "DecisionPathInvalid");
    }
}

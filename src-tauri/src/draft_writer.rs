use std::{
    fs,
    path::{Component, Path, PathBuf},
    time::UNIX_EPOCH,
};

use crate::{
    scanner::{canonical_workspace_root, scan_workspace_root, DEFAULT_LIMITS},
    types::{CommandError, WorkspaceInventory},
};

pub fn save_draft_to_workspace(
    workspace_root: &Path,
    thesis_folder: &str,
    relative_path: Option<&str>,
    expected_modified_at: Option<u64>,
    content: &str,
) -> Result<WorkspaceInventory, CommandError> {
    let root = write_draft_to_workspace(
        workspace_root,
        thesis_folder,
        relative_path,
        expected_modified_at,
        content,
    )?;
    scan_workspace_root(&root)
}

// Validates and writes one markdown file, returning the canonical root so a
// caller batching several writes can defer the (expensive) workspace scan.
pub fn write_draft_to_workspace(
    workspace_root: &Path,
    thesis_folder: &str,
    relative_path: Option<&str>,
    expected_modified_at: Option<u64>,
    content: &str,
) -> Result<PathBuf, CommandError> {
    if content.len() as u64 > DEFAULT_LIMITS.max_file_bytes {
        return Err(CommandError::new(
            "DraftTooLarge",
            "Draft exceeds the 1 MB markdown write limit.",
        ));
    }

    let root = canonical_workspace_root(workspace_root)?;
    let thesis_folder = normalize_relative_path(thesis_folder, "DraftPathInvalid")?;
    let target_relative = match relative_path {
        Some(path) => normalize_relative_path(path, "DraftPathInvalid")?,
        None => thesis_folder.join("draft.md"),
    };

    if !target_relative.starts_with(&thesis_folder) {
        return Err(CommandError::new(
            "DraftPathInvalid",
            "Draft target must stay inside the thesis folder.",
        ));
    }

    if !is_markdown_path(&target_relative) {
        return Err(CommandError::new(
            "DraftTargetInvalid",
            "Draft target must be a markdown file.",
        ));
    }

    let target = root.join(&target_relative);
    ensure_target_under_root(&root, &target)?;
    validate_existing_target(&root, &target, expected_modified_at)?;

    if let Some(parent) = target.parent() {
        fs::create_dir_all(parent).map_err(|error| {
            CommandError::new(
                "DraftTargetInvalid",
                format!("Could not create draft folder: {error}"),
            )
        })?;
    }

    fs::write(&target, content).map_err(|error| {
        CommandError::new(
            "DraftWriteFailed",
            format!("Could not write draft markdown: {error}"),
        )
    })?;

    Ok(root)
}

pub fn modified_at_seconds(path: &Path) -> Result<u64, CommandError> {
    fs::metadata(path)
        .and_then(|metadata| metadata.modified())
        .ok()
        .and_then(|modified| modified.duration_since(UNIX_EPOCH).ok())
        .map(|duration| duration.as_secs())
        .ok_or_else(|| {
            CommandError::new("DraftTargetInvalid", "Could not read draft modified time.")
        })
}

fn normalize_relative_path(path: &str, code: &str) -> Result<PathBuf, CommandError> {
    if path.trim().is_empty() {
        return Err(CommandError::new(code, "Draft path cannot be empty."));
    }

    let candidate = Path::new(path);
    if candidate.is_absolute() {
        return Err(CommandError::new(
            code,
            "Draft path must be relative to the workspace.",
        ));
    }

    let mut normalized = PathBuf::new();
    for component in candidate.components() {
        match component {
            Component::Normal(part) => normalized.push(part),
            _ => {
                return Err(CommandError::new(
                    code,
                    "Draft path may not contain traversal or special components.",
                ))
            }
        }
    }

    if normalized.as_os_str().is_empty() {
        return Err(CommandError::new(code, "Draft path cannot be empty."));
    }

    Ok(normalized)
}

fn is_markdown_path(path: &Path) -> bool {
    path.extension()
        .map(|extension| {
            let extension = extension.to_string_lossy().to_lowercase();
            extension == "md" || extension == "markdown"
        })
        .unwrap_or(false)
}

fn ensure_target_under_root(root: &Path, target: &Path) -> Result<(), CommandError> {
    let parent = target.parent().ok_or_else(|| {
        CommandError::new(
            "DraftTargetInvalid",
            "Draft target must have a containing folder.",
        )
    })?;

    let existing_parent = nearest_existing_parent(parent);
    let canonical_parent = fs::canonicalize(&existing_parent).map_err(|error| {
        CommandError::new(
            "DraftTargetInvalid",
            format!("Could not inspect draft target folder: {error}"),
        )
    })?;

    if !canonical_parent.starts_with(root) {
        return Err(CommandError::new(
            "DraftTargetInvalid",
            "Draft target resolves outside the selected workspace.",
        ));
    }

    Ok(())
}

fn validate_existing_target(
    root: &Path,
    target: &Path,
    expected_modified_at: Option<u64>,
) -> Result<(), CommandError> {
    if !target.exists() {
        return Ok(());
    }

    let metadata = fs::symlink_metadata(target).map_err(|error| {
        CommandError::new(
            "DraftTargetInvalid",
            format!("Could not inspect draft target: {error}"),
        )
    })?;

    if metadata.file_type().is_symlink() || !metadata.is_file() {
        return Err(CommandError::new(
            "DraftTargetInvalid",
            "Draft target must be a regular markdown file.",
        ));
    }

    let canonical = fs::canonicalize(target).map_err(|error| {
        CommandError::new(
            "DraftTargetInvalid",
            format!("Could not canonicalize draft target: {error}"),
        )
    })?;

    if !canonical.starts_with(root) {
        return Err(CommandError::new(
            "DraftTargetInvalid",
            "Draft target resolves outside the selected workspace.",
        ));
    }

    let Some(expected) = expected_modified_at else {
        return Err(CommandError::new(
            "DraftWriteConflict",
            "Draft changed on disk. Refresh before saving.",
        ));
    };

    let actual = modified_at_seconds(target)?;
    if actual != expected {
        return Err(CommandError::new(
            "DraftWriteConflict",
            "Draft changed on disk. Refresh before saving.",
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

#[cfg(test)]
mod tests {
    use super::*;
    use std::{fs, io::Write};

    #[test]
    fn saves_existing_draft_under_workspace_root() {
        let temp = tempfile::tempdir().expect("tempdir");
        fs::create_dir_all(temp.path().join("alpha")).expect("mkdir");
        let draft = temp.path().join("alpha").join("draft.md");
        fs::write(&draft, "# Draft\n\nOriginal.").expect("write");
        let modified = modified_at_seconds(&draft).expect("modified");

        let inventory = save_draft_to_workspace(
            temp.path(),
            "alpha",
            Some("alpha/draft.md"),
            Some(modified),
            "# Draft\n\nUpdated.",
        )
        .expect("save");

        assert_eq!(
            fs::read_to_string(&draft).expect("read"),
            "# Draft\n\nUpdated."
        );
        assert!(inventory
            .files
            .iter()
            .any(|file| file.relative_path == "alpha/draft.md"));
    }

    #[test]
    fn creates_missing_draft_from_thesis_folder() {
        let temp = tempfile::tempdir().expect("tempdir");

        save_draft_to_workspace(temp.path(), "alpha", None, None, "# Draft\n\nNew.").expect("save");

        assert_eq!(
            fs::read_to_string(temp.path().join("alpha").join("draft.md")).expect("read"),
            "# Draft\n\nNew."
        );
    }

    #[test]
    fn rejects_traversal_absolute_non_markdown_and_stale_writes() {
        let temp = tempfile::tempdir().expect("tempdir");
        fs::create_dir_all(temp.path().join("alpha")).expect("mkdir");
        fs::write(temp.path().join("alpha").join("draft.md"), "# Draft").expect("write");

        let cases = [
            ("../outside", None, None),
            ("alpha", Some("../outside.md"), None),
            ("alpha", Some("/tmp/outside.md"), None),
            ("alpha", Some("beta/draft.md"), None),
            ("alpha", Some("alpha/draft.txt"), None),
            ("alpha", Some("alpha/draft.md"), None),
            ("alpha", Some("alpha/draft.md"), Some(0)),
        ];

        for (folder, relative_path, modified_at) in cases {
            let error = save_draft_to_workspace(
                temp.path(),
                folder,
                relative_path,
                modified_at,
                "# Updated",
            )
            .expect_err("reject");
            assert!(matches!(
                error.code.as_str(),
                "DraftPathInvalid" | "DraftTargetInvalid" | "DraftWriteConflict"
            ));
        }
    }

    #[cfg(unix)]
    #[test]
    fn rejects_symlink_targets() {
        use std::os::unix::fs::symlink;

        let temp = tempfile::tempdir().expect("tempdir");
        fs::create_dir_all(temp.path().join("alpha")).expect("mkdir");
        let mut outside = tempfile::NamedTempFile::new().expect("outside");
        writeln!(outside, "# Outside").expect("write");
        symlink(outside.path(), temp.path().join("alpha").join("draft.md")).expect("symlink");

        let error = save_draft_to_workspace(
            temp.path(),
            "alpha",
            Some("alpha/draft.md"),
            None,
            "# Updated",
        )
        .expect_err("reject");

        assert_eq!(error.code, "DraftTargetInvalid");
    }

    #[test]
    fn rejects_oversized_drafts() {
        let temp = tempfile::tempdir().expect("tempdir");

        let error = save_draft_to_workspace(
            temp.path(),
            "alpha",
            None,
            None,
            &"x".repeat(1024 * 1024 + 1),
        )
        .expect_err("reject");

        assert_eq!(error.code, "DraftTooLarge");
    }
}

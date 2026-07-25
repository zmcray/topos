use std::{
    fs,
    path::{Path, PathBuf},
    time::UNIX_EPOCH,
};

use crate::types::{CommandError, ScanDiagnostic, ScanSummary, WorkspaceFile, WorkspaceInventory};

pub const DEFAULT_LIMITS: ScanLimits = ScanLimits {
    max_markdown_files: 2_000,
    max_total_bytes: 50 * 1024 * 1024,
    max_depth: 8,
    max_file_bytes: 1024 * 1024,
};

#[derive(Debug, Clone, Copy)]
pub struct ScanLimits {
    pub max_markdown_files: usize,
    pub max_total_bytes: u64,
    pub max_depth: usize,
    pub max_file_bytes: u64,
}

#[derive(Debug, Default)]
struct ScanState {
    files: Vec<WorkspaceFile>,
    diagnostics: Vec<ScanDiagnostic>,
    skipped_files: usize,
    total_bytes: u64,
    budget_reported: bool,
}

pub fn canonical_workspace_root(path: &Path) -> Result<PathBuf, CommandError> {
    let canonical = fs::canonicalize(path).map_err(|error| {
        CommandError::new(
            "WorkspaceAccessDenied",
            format!("Could not access workspace: {error}"),
        )
    })?;

    if !canonical.is_dir() {
        return Err(CommandError::new(
            "WorkspaceAccessDenied",
            "Selected workspace is not a directory.",
        ));
    }

    Ok(canonical)
}

pub fn scan_workspace_root(root: &Path) -> Result<WorkspaceInventory, CommandError> {
    scan_workspace_root_with_limits(root, DEFAULT_LIMITS)
}

pub fn scan_workspace_root_with_limits(
    root: &Path,
    limits: ScanLimits,
) -> Result<WorkspaceInventory, CommandError> {
    let root = canonical_workspace_root(root)?;
    let mut state = ScanState::default();

    visit_dir(&root, &root, 0, limits, &mut state);

    if state.files.is_empty() {
        state.diagnostics.push(ScanDiagnostic::warning(
            "EmptyWorkspace",
            "No markdown files were found in this workspace.",
            None,
        ));
    }

    Ok(WorkspaceInventory {
        workspace_path: Some(root.to_string_lossy().to_string()),
        summary: ScanSummary {
            workspace_name: root
                .file_name()
                .map(|name| name.to_string_lossy().to_string()),
            workspace_path: Some(root.to_string_lossy().to_string()),
            files_read: state.files.len(),
            skipped_files: state.skipped_files,
            total_bytes: state.total_bytes,
            scanned_at: chrono::Utc::now().to_rfc3339(),
        },
        files: state.files,
        diagnostics: state.diagnostics,
    })
}

fn visit_dir(root: &Path, dir: &Path, depth: usize, limits: ScanLimits, state: &mut ScanState) {
    if depth > limits.max_depth {
        report_budget(state, "Scan depth budget exceeded.", path_for(root, dir));
        return;
    }

    let entries = match fs::read_dir(dir) {
        Ok(entries) => entries,
        Err(error) => {
            state.skipped_files += 1;
            state.diagnostics.push(ScanDiagnostic::warning(
                "FileReadDenied",
                format!("Could not read directory: {error}"),
                path_for(root, dir),
            ));
            return;
        }
    };

    for entry in entries.flatten() {
        if state.files.len() >= limits.max_markdown_files {
            report_budget(
                state,
                "Markdown file count budget exceeded.",
                path_for(root, &entry.path()),
            );
            break;
        }

        let path = entry.path();
        let relative = path_for(root, &path);
        let metadata = match fs::symlink_metadata(&path) {
            Ok(metadata) => metadata,
            Err(error) => {
                state.skipped_files += 1;
                state.diagnostics.push(ScanDiagnostic::warning(
                    "FileReadDenied",
                    format!("Could not inspect file: {error}"),
                    relative,
                ));
                continue;
            }
        };

        if metadata.file_type().is_symlink() {
            state.skipped_files += 1;
            state.diagnostics.push(ScanDiagnostic::warning(
                "SymlinkSkipped",
                "Symlink skipped; M1 never follows symlinks.",
                relative,
            ));
            continue;
        }

        if metadata.is_dir() {
            if should_ignore_dir(&path) {
                continue;
            }
            visit_dir(root, &path, depth + 1, limits, state);
            continue;
        }

        if !metadata.is_file() || !is_markdown(&path) {
            continue;
        }

        if metadata.len() > limits.max_file_bytes {
            state.skipped_files += 1;
            state.diagnostics.push(ScanDiagnostic::warning(
                "MarkdownFileTooLarge",
                "Markdown file exceeded the 1 MB M1 limit.",
                relative,
            ));
            continue;
        }

        if state.total_bytes.saturating_add(metadata.len()) > limits.max_total_bytes {
            report_budget(state, "Total markdown byte budget exceeded.", relative);
            break;
        }

        read_markdown_file(root, &path, metadata.len(), state);
    }
}

fn read_markdown_file(root: &Path, path: &Path, size_bytes: u64, state: &mut ScanState) {
    let canonical = match fs::canonicalize(path) {
        Ok(canonical) => canonical,
        Err(error) => {
            state.skipped_files += 1;
            state.diagnostics.push(ScanDiagnostic::warning(
                "FileReadDenied",
                format!("Could not canonicalize file: {error}"),
                path_for(root, path),
            ));
            return;
        }
    };

    if !canonical.starts_with(root) {
        state.skipped_files += 1;
        state.diagnostics.push(ScanDiagnostic::warning(
            "WorkspaceAccessDenied",
            "File resolved outside the selected workspace.",
            path_for(root, path),
        ));
        return;
    }

    let bytes = match fs::read(&canonical) {
        Ok(bytes) => bytes,
        Err(error) => {
            state.skipped_files += 1;
            state.diagnostics.push(ScanDiagnostic::warning(
                "FileReadDenied",
                format!("Could not read file: {error}"),
                path_for(root, path),
            ));
            return;
        }
    };

    let content = match String::from_utf8(bytes) {
        Ok(content) => content,
        Err(_) => {
            state.skipped_files += 1;
            state.diagnostics.push(ScanDiagnostic::warning(
                "InvalidMarkdownEncoding",
                "Markdown file is not valid UTF-8.",
                path_for(root, path),
            ));
            return;
        }
    };

    let relative_path = path_for(root, &canonical).unwrap_or_else(|| {
        canonical
            .file_name()
            .map(|name| name.to_string_lossy().to_string())
            .unwrap_or_else(|| "unknown.md".to_string())
    });
    let name = canonical
        .file_name()
        .map(|name| name.to_string_lossy().to_string())
        .unwrap_or_else(|| relative_path.clone());
    let directory = Path::new(&relative_path)
        .parent()
        .map(|parent| parent.to_string_lossy().to_string())
        .unwrap_or_default();
    let modified_at = fs::metadata(&canonical)
        .and_then(|metadata| metadata.modified())
        .ok()
        .and_then(|modified| modified.duration_since(UNIX_EPOCH).ok())
        .map(|duration| duration.as_secs());

    state.total_bytes += size_bytes;
    state.files.push(WorkspaceFile {
        id: relative_path.clone(),
        relative_path,
        name,
        directory,
        size_bytes,
        modified_at,
        content,
    });
}

fn report_budget(state: &mut ScanState, message: &str, path: Option<String>) {
    if state.budget_reported {
        return;
    }

    state.budget_reported = true;
    state.skipped_files += 1;
    state
        .diagnostics
        .push(ScanDiagnostic::warning("ScanBudgetExceeded", message, path));
}

pub(crate) fn is_markdown(path: &Path) -> bool {
    path.extension()
        .map(|extension| {
            let extension = extension.to_string_lossy().to_lowercase();
            extension == "md" || extension == "markdown"
        })
        .unwrap_or(false)
}

fn should_ignore_dir(path: &Path) -> bool {
    let Some(name) = path
        .file_name()
        .map(|name| name.to_string_lossy().to_lowercase())
    else {
        return false;
    };

    name.starts_with('.')
        || matches!(
            name.as_str(),
            "node_modules"
                | ".next"
                | "dist"
                | "build"
                | "target"
                | "_corpus"
                | "paper_template"
                | "templates"
        )
}

fn path_for(root: &Path, path: &Path) -> Option<String> {
    path.strip_prefix(root)
        .ok()
        .map(|relative| relative.to_string_lossy().replace('\\', "/"))
        .filter(|relative| !relative.is_empty())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    #[test]
    fn scans_markdown_files_and_ignores_dependency_dirs() {
        let temp = tempfile::tempdir().expect("tempdir");
        fs::create_dir_all(temp.path().join("thesis")).expect("mkdir");
        fs::create_dir_all(temp.path().join("node_modules")).expect("mkdir");
        fs::write(temp.path().join("thesis").join("spine.md"), "# Spine").expect("write");
        fs::write(
            temp.path().join("node_modules").join("ignored.md"),
            "# Ignored",
        )
        .expect("write");

        let inventory = scan_workspace_root(temp.path()).expect("scan");

        assert_eq!(inventory.files.len(), 1);
        assert_eq!(inventory.files[0].relative_path, "thesis/spine.md");
    }

    #[test]
    fn reports_invalid_utf8_and_large_markdown() {
        let temp = tempfile::tempdir().expect("tempdir");
        fs::write(temp.path().join("bad.md"), [0xff, 0xfe, 0xfd]).expect("write");
        fs::write(temp.path().join("huge.md"), "x".repeat(12)).expect("write");

        let inventory = scan_workspace_root_with_limits(
            temp.path(),
            ScanLimits {
                max_file_bytes: 8,
                ..DEFAULT_LIMITS
            },
        )
        .expect("scan");

        let codes: Vec<_> = inventory
            .diagnostics
            .iter()
            .map(|diagnostic| diagnostic.code.as_str())
            .collect();
        assert!(codes.contains(&"InvalidMarkdownEncoding"));
        assert!(codes.contains(&"MarkdownFileTooLarge"));
    }

    #[test]
    fn reports_scan_budget_exceeded() {
        let temp = tempfile::tempdir().expect("tempdir");
        fs::write(temp.path().join("a.md"), "# A").expect("write");
        fs::write(temp.path().join("b.md"), "# B").expect("write");

        let inventory = scan_workspace_root_with_limits(
            temp.path(),
            ScanLimits {
                max_markdown_files: 1,
                ..DEFAULT_LIMITS
            },
        )
        .expect("scan");

        assert_eq!(inventory.files.len(), 1);
        assert!(inventory
            .diagnostics
            .iter()
            .any(|diagnostic| diagnostic.code == "ScanBudgetExceeded"));
    }

    #[cfg(unix)]
    #[test]
    fn skips_symlinks_without_following_them() {
        use std::os::unix::fs::symlink;

        let temp = tempfile::tempdir().expect("tempdir");
        let outside = tempfile::NamedTempFile::new().expect("outside");
        symlink(outside.path(), temp.path().join("outside.md")).expect("symlink");

        let inventory = scan_workspace_root(temp.path()).expect("scan");

        assert!(inventory.files.is_empty());
        assert!(inventory
            .diagnostics
            .iter()
            .any(|diagnostic| diagnostic.code == "SymlinkSkipped"));
    }

    #[test]
    fn rejects_non_directory_workspace_roots() {
        let mut file = tempfile::NamedTempFile::new().expect("file");
        writeln!(file, "# not a directory").expect("write");

        let error = canonical_workspace_root(file.path()).expect_err("not directory");

        assert_eq!(error.code, "WorkspaceAccessDenied");
    }
}

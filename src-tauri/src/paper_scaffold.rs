use std::{fs, path::Path};

use crate::{
    scanner::{canonical_workspace_root, scan_workspace_root},
    types::{CommandError, WorkspaceInventory},
};

const SOURCE_DIRS: &[&str] = &["capture_sources", "proof_sources", "research_sources"];

pub fn create_paper_in_workspace(
    workspace_root: &Path,
    working_title: &str,
) -> Result<WorkspaceInventory, CommandError> {
    let root = canonical_workspace_root(workspace_root)?;
    let folder_name = sanitize_folder_name(working_title)?;
    let target = root.join(&folder_name);

    if target.exists() {
        return Err(CommandError::new(
            "PaperAlreadyExists",
            format!("A paper folder named \"{folder_name}\" already exists."),
        ));
    }

    fs::create_dir(&target).map_err(|error| {
        CommandError::new(
            "PaperCreateFailed",
            format!("Could not create paper folder: {error}"),
        )
    })?;

    for source_dir in SOURCE_DIRS {
        fs::create_dir(target.join(source_dir)).map_err(|error| {
            CommandError::new(
                "PaperCreateFailed",
                format!("Could not create source folder {source_dir}: {error}"),
            )
        })?;
    }

    for (file_name, content) in stage_files(&folder_name) {
        fs::write(target.join(file_name), content).map_err(|error| {
            CommandError::new(
                "PaperCreateFailed",
                format!("Could not write {file_name}: {error}"),
            )
        })?;
    }

    scan_workspace_root(&root)
}

fn stage_files(title: &str) -> Vec<(&'static str, String)> {
    vec![
        (
            "capture.md",
            scaffold(
                title,
                "Capture",
                "Use this stage for raw thoughts, hacked draft, pasted source notes, and links to material you are not ready to structure. Drop local resources into capture_sources/ or paste references below.",
                "Add raw notes, source links, fragments, or a hacked draft here.",
            ),
        ),
        (
            "premise.md",
            scaffold(
                title,
                "Premise",
                "Create a one-paragraph premise for the argument, then distill it to one thesis line. Do not build the full spine here.",
                "Add the premise paragraph and one-sentence thesis line here.",
            ),
        ),
        (
            "spine.md",
            scaffold(
                title,
                "Spine",
                "Create the spine of the argument. Name the live question, thesis, because chain, proof burden, strongest objection, answer, boundaries, and so-what.",
                "Add the argument spine here.",
            ),
        ),
        ("proof.md", proof_scaffold(title)),
        (
            "beats.md",
            scaffold(
                title,
                "Beats",
                "Flesh out each section of the spine with two to four necessary beats. Each beat should be a drafting obligation, not a loose note.",
                "Add the necessary beats here.",
            ),
        ),
        ("research.md", research_scaffold(title)),
        (
            "draft.md",
            scaffold(
                title,
                "Draft",
                "Work through the actual prose from the premise, spine, proof, beats, and research. Keep the argument fixed unless you deliberately go back upstream.",
                "Add draft prose here.",
            ),
        ),
        (
            "eval.md",
            scaffold(
                title,
                "Eval",
                "Evaluate the draft against the premise, spine, beats, proof, sourcing, voice rules, and sign-off bar. Capture concrete repairs.",
                "Add eval notes and repair decisions here.",
            ),
        ),
        (
            "sign-off.md",
            scaffold(
                title,
                "Sign-off",
                "Record the final argument, known caveats, and what future edits must preserve.",
                "Add sign-off notes here.",
            ),
        ),
    ]
}

fn proof_scaffold(title: &str) -> String {
    scaffold(
        title,
        "Proof",
        "Point this stage at proof_sources/ or another research folder. Use the prompt below with an external LLM or research workflow, then paste the sourced output into the working area.\n\nStandard external prompt:\nYou are building a proof dossier for this paper. For each spine point, find the strongest available evidence, separate primary sources from commentary, and flag claims that still lack receipts. Return only sourced notes.\n\nRequired output template:\n## Evidence Map\n- Spine point:\n- Claim supported:\n- Source title:\n- Source URL or citation:\n- Source type: primary / reported / analysis / anecdote\n- Relevant excerpt or paraphrase:\n- Confidence: high / medium / low\n- Notes on limits:\n\n## Unsupported Claims\n- Claim:\n- What evidence is missing:\n- Suggested search query:",
        "Add proof notes, evidence maps, and unsupported claims here.",
    )
}

fn research_scaffold(title: &str) -> String {
    scaffold(
        title,
        "Research",
        "Use this stage after beats are drafted. Drop external results into research_sources/ or paste them below. The goal is additional content and red-team pressure against each beat.\n\nStandard external prompt:\nYou are red-teaming and extending a paper from its drafted beats. For each beat, identify stronger evidence, missing context, objections, and counterexamples. Preserve citations and distinguish fact from interpretation.\n\nRequired output template:\n## Beat Research\n- Beat:\n- Additional support:\n- Source title:\n- Source URL or citation:\n- Source type: primary / reported / analysis / anecdote\n- How it changes the draft:\n\n## Red Team\n- Beat or claim challenged:\n- Strongest objection:\n- Best source or example:\n- Draft implication:\n- Recommended answer or concession:",
        "Add beat research, red-team objections, and sourced additions here.",
    )
}

fn scaffold(title: &str, stage: &str, instructions: &str, placeholder: &str) -> String {
    format!(
        "# {title}\n\n<!-- topos: scaffold -->\n<!-- topos: instructions:start -->\n## {stage} Instructions\n\n{instructions}\n<!-- topos: instructions:end -->\n\n## Working Area\n\n<!-- {placeholder} -->\n"
    )
}

fn sanitize_folder_name(value: &str) -> Result<String, CommandError> {
    let collapsed = value.split_whitespace().collect::<Vec<_>>().join(" ");
    let sanitized = collapsed
        .chars()
        .map(|character| match character {
            '/' | '\\' | ':' | '*' | '?' | '"' | '<' | '>' | '|' => '-',
            character if character.is_control() => ' ',
            character => character,
        })
        .collect::<String>()
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ");
    let trimmed = sanitized.trim_matches(['.', ' ']).to_string();

    if trimmed.is_empty() {
        return Err(CommandError::new(
            "PaperTitleInvalid",
            "A working title is required.",
        ));
    }

    Ok(trimmed.chars().take(90).collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn creates_scaffolded_paper_folder() {
        let temp = tempfile::tempdir().expect("tempdir");

        let inventory = create_paper_in_workspace(temp.path(), "AI Optimist").expect("create");
        let paths: Vec<_> = inventory
            .files
            .iter()
            .map(|file| file.relative_path.as_str())
            .collect();

        assert!(paths.contains(&"AI Optimist/capture.md"));
        assert!(paths.contains(&"AI Optimist/spine.md"));
        assert!(paths.contains(&"AI Optimist/research.md"));
        assert!(temp
            .path()
            .join("AI Optimist")
            .join("proof_sources")
            .is_dir());
        assert!(inventory
            .files
            .iter()
            .all(|file| file.content.contains("topos: scaffold")));
    }

    #[test]
    fn rejects_empty_titles_and_duplicate_folders() {
        let temp = tempfile::tempdir().expect("tempdir");
        fs::create_dir(temp.path().join("Existing")).expect("mkdir");

        assert_eq!(
            create_paper_in_workspace(temp.path(), "   ")
                .expect_err("empty")
                .code,
            "PaperTitleInvalid"
        );
        assert_eq!(
            create_paper_in_workspace(temp.path(), "Existing")
                .expect_err("duplicate")
                .code,
            "PaperAlreadyExists"
        );
    }
}

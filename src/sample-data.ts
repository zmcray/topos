import type { WorkspaceInventory } from "./domain/scan";

export const sampleInventory: WorkspaceInventory = {
  workspacePath: "sample://topos",
  summary: {
    workspaceName: "Sample Thesis Factory",
    workspacePath: "sample://topos",
    filesRead: 11,
    skippedFiles: 0,
    totalBytes: 11240,
    scannedAt: new Date("2026-06-17T12:00:00-04:00").toISOString()
  },
  diagnostics: [],
  files: [
    {
      id: "context-ai-tells",
      relativePath: "00_Context/ai-tells.md",
      name: "ai-tells.md",
      directory: "00_Context",
      sizeBytes: 260,
      content:
        "# AI Tells\n\n- Avoid \"seamless\" unless the mechanism is named.\n- Avoid \"unlock value\" without evidence.\n- Never use `as an AI`."
    },
    {
      id: "context-voice-style",
      relativePath: "00_Context/voice-and-style.md",
      name: "voice-and-style.md",
      directory: "00_Context",
      sizeBytes: 290,
      content:
        "# Voice and Style\n\n- Watch for \"operating system of the company\" unless it is made concrete.\n- Ban \"game changer\"."
    },
    {
      id: "operator-capture",
      relativePath: "operator-moment/capture.md",
      name: "capture.md",
      directory: "operator-moment",
      sizeBytes: 800,
      content: "# Operator's Moment\n\nThe market is over-indexing on software abstraction and underpricing operators who can buy, build, and hold real cash-flowing assets."
    },
    {
      id: "operator-premise",
      relativePath: "operator-moment/premise.md",
      name: "premise.md",
      directory: "operator-moment",
      sizeBytes: 950,
      content:
        "# Operator's Moment\n\n## Premise\n\nThe market is mispricing operator-led holdcos because it still treats AI as a software substitution story instead of an execution leverage story.\n\n## Thesis Line\n\nThe next durable edge belongs to operators who can combine acquisition discipline with AI-speed execution without becoming software tourists."
    },
    {
      id: "operator-spine",
      relativePath: "operator-moment/spine.md",
      name: "spine.md",
      directory: "operator-moment",
      sizeBytes: 900,
      content:
        "# Spine\n\n## Argument Spine\n\nCapital is cheap only when the operator can prove judgment, cadence, and compounding systems.\n\n## Strongest Objection\n\nTool leverage can be copied.\n\n## Answer\n\nThe tools copy; the operating cadence does not."
    },
    {
      id: "operator-beats",
      relativePath: "operator-moment/beats.md",
      name: "beats.md",
      directory: "operator-moment",
      sizeBytes: 920,
      content:
        "# Locked Beats\n\n- The SaaS arbitrage window compressed.\n- Holdco execution still rewards taste, speed, and discipline.\n- AI changes the operating leverage, not the underwriting obligation.\n\n## Decisions\n\n- Decided to center the paper on operating cadence, not tool novelty."
    },
    {
      id: "operator-proof",
      relativePath: "operator-moment/proof.md",
      name: "proof.md",
      directory: "operator-moment",
      sizeBytes: 1600,
      content:
        "# Proof Dossier\n\n## Evidence\n\nSmall acquisition targets still fail for basic operating reasons: weak handoff, unclear pricing power, and no system for repeated decision quality."
    },
    {
      id: "operator-research",
      relativePath: "operator-moment/research.md",
      name: "research.md",
      directory: "operator-moment",
      sizeBytes: 900,
      content:
        "# Research\n\n## Red Team\n\nThe strongest objection is that AI-speed execution decays into generic automation unless the operator can show a repeatable decision loop."
    },
    {
      id: "absorption-premise",
      relativePath: "absorption-gap/premise.md",
      name: "premise.md",
      directory: "absorption-gap",
      sizeBytes: 780,
      content:
        "# Absorption Gap\n\n## Premise\n\nThe bottleneck in AI adoption is not model power; it is organizational absorption capacity.\n\n## Thesis Line\n\nTeams get leverage only when they can convert model output into trusted workflow changes."
    },
    {
      id: "absorption-spine",
      relativePath: "absorption-gap/spine.md",
      name: "spine.md",
      directory: "absorption-gap",
      sizeBytes: 720,
      content:
        "# Spine\n\n## Argument Spine\n\nModel output only matters when it becomes trusted workflow change."
    },
    {
      id: "absorption-draft",
      relativePath: "absorption-gap/draft.md",
      name: "draft.md",
      directory: "absorption-gap",
      sizeBytes: 2700,
      content:
        "# Draft\n\nThe absorption gap shows up after the demo, when the work has to survive inside the operating system of the company.\n\n## Decisions\n\n- Locked the audience as operators, not AI vendors."
    }
  ]
};

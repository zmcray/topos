import {
  ARGUMENT_ROLE_LABELS,
  SPINE_SLOT_LABELS,
  defaultRoleForStage,
  updateStageBlockAssignment,
  type ArgumentRole,
  type BlockEditStage,
  type BlockWorkspace,
  type SpineSlotKey,
  type StageBlock
} from "./blocks";
import type { CiceroStageContext } from "./cicero";
import type { CorpusFewShotContext } from "./corpus";
import type { Thesis } from "./topos";

export interface CiceroLocalSettings {
  ciceroProvider?: string;
  ciceroModel?: string;
  ciceroApiKey?: string;
}

export interface CiceroProviderState {
  status: "blocked" | "configured";
  provider?: string;
  model?: string;
  message: string;
}

export type CiceroProposalKind = "set-role" | "move-stage" | "link-spine" | "rewrite";

export interface CiceroActionProposal {
  id: string;
  kind: CiceroProposalKind;
  title: string;
  rationale: string;
  reviewRequired: true;
  sourceBlockId: string;
  stage?: BlockEditStage;
  argumentRole?: ArgumentRole;
  spineSlot?: SpineSlotKey;
  content?: string;
}

export interface CiceroTurnInput {
  thesis: Thesis;
  workspace: BlockWorkspace;
  context: CiceroStageContext;
  corpusFewShots?: CorpusFewShotContext;
  selectedBlockId?: string;
  message: string;
}

export interface CiceroChatTurn {
  text: string;
  proposals: CiceroActionProposal[];
}

export function buildCiceroProviderState(settings: CiceroLocalSettings): CiceroProviderState {
  const provider = settings.ciceroProvider?.trim();
  const apiKey = settings.ciceroApiKey?.trim();
  const model = settings.ciceroModel?.trim() || "gpt-4.1-mini";

  if (!provider || !apiKey) {
    return {
      status: "blocked",
      provider: provider || undefined,
      model,
      message: "Configure a local provider and API key before using live Cicero."
    };
  }

  return {
    status: "configured",
    provider,
    model,
    message: `${readableProvider(provider)} ready for local Cicero.`
  };
}

export function buildCiceroChatTurn(input: CiceroTurnInput): CiceroChatTurn {
  const selected = selectBlock(input.workspace, input.selectedBlockId);
  const completeness = input.workspace.spine.completeness;
  const roleSummary = summarizeRoles(input.workspace.blocks);
  const nextSlot = completeness.nextMissingSlot ? SPINE_SLOT_LABELS[completeness.nextMissingSlot] : "none";
  const sourceLine = selected
    ? `Selected block: ${ARGUMENT_ROLE_LABELS[selected.argumentRole]} in ${selected.stage} - ${selected.content}`
    : "No block selected; Cicero is reading the stage context only.";

  return {
    text: [
      `Cicero is working the ${input.context.stageLabel} stage for ${input.thesis.title}.`,
      `Current roles: ${roleSummary || "none yet"}.`,
      `Next missing spine slot: ${nextSlot}.`,
      sourceLine,
      corpusLine(input.corpusFewShots),
      `Recommended next move: ${input.context.nextMoves[0] ?? "Name the next concrete block change."}`,
      `User prompt: ${input.message.trim() || "No prompt supplied."}`
    ].join("\n"),
    proposals: buildStructuredActionProposals(input)
  };
}

function corpusLine(corpusFewShots: CorpusFewShotContext | undefined): string {
  if (!corpusFewShots?.available) return "Few-shot corpus: no approved examples available yet.";
  return `Few-shot corpus:\n${corpusFewShots.promptBullets.join("\n")}`;
}

export function buildStructuredActionProposals(input: CiceroTurnInput): CiceroActionProposal[] {
  const selected = selectBlock(input.workspace, input.selectedBlockId);
  if (!selected) return [];

  const nextMissingSlot = input.workspace.spine.completeness.nextMissingSlot;
  const moveStage = inferMoveStage(input.message, selected);
  const moveRole = defaultRoleForStage(moveStage);
  const role = inferRole(input.message, selected);

  return [
    {
      id: proposalId("set-role", selected.id),
      kind: "set-role",
      title: `Set role to ${ARGUMENT_ROLE_LABELS[role]}`,
      rationale: "Role-only proposal for classifying the selected block before persistence.",
      reviewRequired: true,
      sourceBlockId: selected.id,
      argumentRole: role
    },
    {
      id: proposalId("move-stage", selected.id),
      kind: "move-stage",
      title: `Move to ${moveStage} as ${ARGUMENT_ROLE_LABELS[moveRole]}`,
      rationale: "Pull the selected block into the target stage as editable working material while preserving source provenance.",
      reviewRequired: true,
      sourceBlockId: selected.id,
      stage: moveStage,
      argumentRole: moveRole
    },
    {
      id: proposalId("link-spine", selected.id),
      kind: "link-spine",
      title: `Link to ${nextMissingSlot ? SPINE_SLOT_LABELS[nextMissingSlot] : "thesis"}`,
      rationale: "Attach the block to the structured spine so later eval and drafting can see the argument gap.",
      reviewRequired: true,
      sourceBlockId: selected.id,
      spineSlot: nextMissingSlot ?? "thesis"
    }
  ];
}

export function applyCiceroActionProposal(blocks: StageBlock[], proposal: CiceroActionProposal): StageBlock[] {
  return blocks.map((block) => {
    if (block.id !== proposal.sourceBlockId) return block;
    return updateStageBlockAssignment(block, {
      stage: proposal.stage,
      argumentRole: proposal.argumentRole,
      spineSlot: proposal.spineSlot,
      content: proposal.content
    });
  });
}

function selectBlock(workspace: BlockWorkspace, selectedBlockId: string | undefined): StageBlock | undefined {
  return workspace.blocks.find((block) => block.id === selectedBlockId) ?? workspace.blocks[0];
}

function summarizeRoles(blocks: StageBlock[]): string {
  const counts = blocks.reduce<Map<ArgumentRole, number>>((next, block) => {
    next.set(block.argumentRole, (next.get(block.argumentRole) ?? 0) + 1);
    return next;
  }, new Map());

  return Array.from(counts.entries())
    .map(([role, count]) => `${count} ${ARGUMENT_ROLE_LABELS[role]}`)
    .join(", ");
}

function inferMoveStage(message: string, block: StageBlock): BlockEditStage {
  const normalized = message.toLowerCase();
  if (/research|red.team|red-team/.test(normalized)) return "research";
  if (/proof|evidence|receipt|source/.test(normalized)) return "proof";
  if (/beat|outline|sequence/.test(normalized)) return "beats";
  if (/spine|argument/.test(normalized)) return "spine";
  if (/premise|thesis/.test(normalized)) return "premise";
  if (/draft|prose/.test(normalized)) return "draft";
  if (block.stage === "capture") return "spine";
  return "proof";
}

function inferRole(message: string, block: StageBlock): ArgumentRole {
  const normalized = message.toLowerCase();
  if (/objection|counter/.test(normalized)) return "counterargument";
  if (/rebut|answer|refut/.test(normalized)) return "rebuttal";
  if (/proof|evidence|receipt|source/.test(normalized)) return "evidence";
  if (/warrant|assumption/.test(normalized)) return "warrant";
  if (/thesis|premise/.test(normalized)) return "thesis";
  if (/stake|so what/.test(normalized)) return "stakes";
  return block.argumentRole === "context" ? "reason" : block.argumentRole;
}

function proposalId(kind: CiceroProposalKind, blockId: string): string {
  return `proposal-${kind}-${blockId}`;
}

function readableProvider(provider: string): string {
  return provider
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((part) => `${part[0]?.toUpperCase() ?? ""}${part.slice(1)}`)
    .join(" ");
}

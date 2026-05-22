import { printJson, printLine } from "../../lib/cli-output";
import { type PlanningSession, type PlanningSessionGate } from "../vault/planning-session-store";
import { buildPhaseSkillPacket, renderPhaseSkillPacket, type PhaseSkillPacket } from "./phase-skill-packet";

type PlanningSessionRequiredPacket = {
  readonly status: "blocked";
  readonly project: string;
  readonly featureName: string;
  readonly gate: "planning-session-required";
  readonly canCreatePrd: false;
  readonly canCreateSlices: false;
  readonly requiredSequence: readonly ["grill-context", "prd-candidate", "slice-breakdown"];
  readonly requiredSkills: readonly ["forge", "grill-with-docs", "write-a-prd", "prd-to-slices"];
  readonly supportsMultiplePrds: true;
  readonly phasePacket: PhaseSkillPacket;
  readonly missing: readonly string[];
  readonly session: PlanningSession | null;
  readonly nextQuestion: {
    readonly id: "plan-scope-boundary";
    readonly skill: "grill-with-docs";
    readonly question: string;
    readonly recommendation: string;
  };
  readonly recovery: readonly {
    readonly command: string;
    readonly description: string;
  }[];
};

export function renderPlanBlocked(project: string, featureName: string, session: PlanningSession | null, gate: PlanningSessionGate, json: boolean): void {
  const packet = buildPlanningSessionRequiredPacket(project, featureName, session, gate);
  if (json) printJson(packet);
  else renderPlanningSessionRequiredPacket(packet);
}

export function renderPlanMutation(payload: { readonly status: "recorded" | "ready-for-artifacts" | "artifacts-created"; readonly session: PlanningSession }, json: boolean): void {
  if (json) printJson(payload);
  else printLine(`planning session ${payload.status}: ${payload.session.featureName}`);
}

function buildPlanningSessionRequiredPacket(project: string, featureName: string, session: PlanningSession | null, gate: PlanningSessionGate): PlanningSessionRequiredPacket {
  return {
    status: "blocked",
    project,
    featureName,
    gate: "planning-session-required",
    canCreatePrd: false,
    canCreateSlices: false,
    requiredSequence: ["grill-context", "prd-candidate", "slice-breakdown"],
    requiredSkills: ["forge", "grill-with-docs", "write-a-prd", "prd-to-slices"],
    supportsMultiplePrds: true,
    phasePacket: buildPhaseSkillPacket("plan", { project, featureName }),
    missing: gate.missing,
    session,
    nextQuestion: {
      id: "plan-scope-boundary",
      skill: "grill-with-docs",
      question: "What precise user-visible outcome should the first PRD under this feature deliver, and what is explicitly out of scope?",
      recommendation: "Answer once with the user-visible outcome, non-goals, context/decisions, PRD acceptance criteria, and initial slice breakdown; Forge will fan that plan into wiki/Forge artifacts.",
    },
    recovery: [
      {
        command: `wiki forge plan ${project} ${JSON.stringify(featureName)} --plan-answer-file <path>`,
        description: "Record one plan packet covering outcome, non-goals, context/decisions, PRD criteria, and slice breakdown.",
      },
      {
        command: `wiki forge plan ${project} ${JSON.stringify(featureName)} --prd <name> --slice <title>`,
        description: "Add PRD and slice candidates from the same plan packet; repeat --slice for thin tracer bullets.",
      },
      {
        command: `wiki forge plan ${project} ${JSON.stringify(featureName)} --complete-session && wiki forge plan ${project} ${JSON.stringify(featureName)} --create-artifacts`,
        description: "Complete and create artifacts after the one Plan packet has PRD and slice candidates.",
      },
    ],
  };
}

function renderPlanningSessionRequiredPacket(packet: PlanningSessionRequiredPacket): void {
  printLine(`forge plan for ${packet.project}: blocked`);
  printLine("gate: planning-session-required");
  printLine(`feature: ${packet.featureName}`);
  printLine(`missing: ${packet.missing.join(", ") || "none"}`);
  printLine(`next question: ${packet.nextQuestion.question}`);
  printLine(`recommendation: ${packet.nextQuestion.recommendation}`);
  printLine(`required sequence: ${packet.requiredSequence.join(" -> ")}`);
  printLine("");
  printLine(renderPhaseSkillPacket(packet.phasePacket));
}

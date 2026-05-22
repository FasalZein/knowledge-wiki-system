import { readFileSync } from "node:fs";
import { readOneShotPlan, type OneShotPrd } from "./one-shot-plan";
import { requireValue } from "../../cli-shared";
import { printJson, printLine } from "../../lib/cli-output";
import { renderPlanBlocked, renderPlanMutation } from "./plan-rendering";
import { scaffoldPlanningArtifacts } from "../vault/scaffold-planning-artifacts";
import { validatePlanningArtifacts } from "../vault/validate-planning-artifacts";
import {
  addPlanningPrd,
  addPlanningSlice,
  completePlanningSession,
  createPlanningArtifacts,
  evaluatePlanningSessionGate,
  readPlanningSession,
  recordPlanningAnswer,
  type PlanningSkill,
} from "../vault/planning-session-store";

export async function forgePlanCommand(args: string[]): Promise<void> {
  const json = args.includes("--json");
  const parsed = parsePlanArgs(args);
  if (parsed.action === "one-shot") {
    const existingSession = await readPlanningSession(parsed.project, parsed.featureName);
    if (existingSession?.status === "artifacts-created" && existingSession.artifacts) {
      if (json) printJson({ status: "created", session: existingSession, artifacts: existingSession.artifacts });
      else printLine(`created ${existingSession.artifacts.featureId} with ${existingSession.artifacts.prds.length} PRD(s)`);
      return;
    }
    const session = await recordPlanningAnswer({
      project: parsed.project,
      featureName: parsed.featureName,
      skill: "grill-with-docs",
      answerId: "context-and-decisions",
      response: parsed.response,
    });
    for (const prd of parsed.prds) {
      await addPlanningPrd({ project: parsed.project, featureName: parsed.featureName, prdName: prd.name });
      for (const sliceTitle of prd.slices) await addPlanningSlice({ project: parsed.project, featureName: parsed.featureName, prdName: prd.name, sliceTitle });
    }
    const completed = await completePlanningSession({ project: parsed.project, featureName: parsed.featureName });
    if (completed.gate.status === "blocked") {
      renderPlanBlocked(parsed.project, parsed.featureName, session, completed.gate, json);
      throw Object.assign(new Error(`planning session incomplete: ${completed.gate.missing.join(", ")}`), { exitCode: 1 });
    }
    const result = await createPlanningArtifacts({ project: parsed.project, featureName: parsed.featureName });
    if (json) printJson({ status: "created", session: result.session, artifacts: result.artifacts });
    else printLine(`created ${result.artifacts.featureId} with ${result.artifacts.prds.length} PRD(s)`);
    return;
  }
  if (parsed.action === "scaffold") {
    const result = await scaffoldPlanningArtifacts({ project: parsed.project, featureName: parsed.featureName });
    if (json) printJson(result);
    else printLine(`scaffolded ${result.paths.length} files for ${parsed.featureName}`);
    return;
  }
  if (parsed.action === "validate") {
    const result = await validatePlanningArtifacts({ project: parsed.project, featureName: parsed.featureName });
    if (json) printJson(result);
    else printLine(`validation: ${result.status} (${result.files.filter((f) => !f.valid).length} file(s) incomplete)`);
    if (result.status === "incomplete") {
      throw Object.assign(new Error("scaffolded files have empty required sections"), { exitCode: 1 });
    }
    return;
  }
  if (parsed.action === "answer") {
    requireValue(parsed.skill, "--skill");
    requireValue(parsed.answerId, "--answer");
    requireValue(parsed.response, "--response or --response-file");
    const session = await recordPlanningAnswer({
      project: parsed.project,
      featureName: parsed.featureName,
      skill: parsed.skill,
      answerId: parsed.answerId,
      response: parsed.response,
      ...(parsed.recommendation ? { recommendation: parsed.recommendation } : {}),
      ...(parsed.prdName ? { prdName: parsed.prdName } : {}),
    });
    renderPlanMutation({ status: "recorded", session }, json);
    return;
  }
  if (parsed.action === "add-prd") {
    const session = await addPlanningPrd(parsed);
    renderPlanMutation({ status: "recorded", session }, json);
    return;
  }
  if (parsed.action === "add-slice") {
    const session = await addPlanningSlice(parsed);
    renderPlanMutation({ status: "recorded", session }, json);
    return;
  }
  if (parsed.action === "complete-session") {
    const result = await completePlanningSession(parsed);
    if (result.gate.status === "blocked") {
      renderPlanBlocked(parsed.project, parsed.featureName, result.session, result.gate, json);
      throw Object.assign(new Error(`planning session incomplete: ${result.gate.missing.join(", ")}`), { exitCode: 1 });
    }
    renderPlanMutation({ status: "ready-for-artifacts", session: result.session }, json);
    return;
  }
  if (parsed.action === "create-artifacts") {
    const result = await createPlanningArtifacts(parsed);
    if (json) printJson({ status: "created", session: result.session, artifacts: result.artifacts });
    else printLine(`created ${result.artifacts.featureId} with ${result.artifacts.prds.length} PRD(s)`);
    return;
  }

  const session = await readPlanningSession(parsed.project, parsed.featureName);
  const gate = evaluatePlanningSessionGate(session);
  if (session?.status === "ready-for-artifacts" && gate.status === "ready") {
    renderPlanMutation({ status: "ready-for-artifacts", session }, json);
    return;
  }
  if (session?.status === "artifacts-created") {
    renderPlanMutation({ status: "artifacts-created", session }, json);
    return;
  }
  renderPlanBlocked(parsed.project, parsed.featureName, session, gate, json);
  throw Object.assign(new Error("planning session required before PRD and slice creation"), { exitCode: 1 });
}

type PlanAction = "status" | "answer" | "add-prd" | "add-slice" | "complete-session" | "create-artifacts" | "one-shot" | "scaffold" | "validate";

type ParsedPlanArgs =
  | { readonly project: string; readonly featureName: string; readonly action: "one-shot"; readonly response: string; readonly prds: readonly OneShotPrd[] }
  | { readonly project: string; readonly featureName: string; readonly action: "answer"; readonly skill?: PlanningSkill; readonly answerId?: string; readonly response?: string; readonly recommendation?: string; readonly prdName?: string }
  | { readonly project: string; readonly featureName: string; readonly action: "add-prd"; readonly prdName?: string }
  | { readonly project: string; readonly featureName: string; readonly action: "add-slice"; readonly prdName?: string; readonly sliceTitle?: string }
  | { readonly project: string; readonly featureName: string; readonly action: "scaffold" }
  | { readonly project: string; readonly featureName: string; readonly action: "validate" }
  | { readonly project: string; readonly featureName: string; readonly action: "complete-session" | "create-artifacts" | "status" };

const PLAN_VALUE_FLAGS = [
  "--agent",
  "--repo",
  "--feature",
  "--prd-name",
  "--title",
  "--slices",
  "--answer",
  "--plan-answer",
  "--plan-answer-file",
  "--file",
  "--response",
  "--response-file",
  "--skill",
  "--recommendation",
  "--prd",
  "--slice",
  "--torpathy-answer",
  "--torpathy-answer-file",
  "--grill-with-docs-answer",
  "--grill-with-docs-answer-file",
  "--domain-model-answer",
  "--domain-model-answer-file",
  "--prd-grill-answer",
  "--prd-grill-answer-file",
] as const;

const PLAN_BOOLEAN_FLAGS = ["--json", "--create-artifacts", "--complete-session", "--scaffold", "--validate"] as const;

const PLAN_KNOWN_FLAGS = new Set<string>([...PLAN_VALUE_FLAGS, ...PLAN_BOOLEAN_FLAGS]);

function parsePlanArgs(args: readonly string[]): ParsedPlanArgs {
  validateKnownPlanFlags(args);
  const positional = readPositionalArgs(args, PLAN_VALUE_FLAGS);
  const project = positional[0];
  requireValue(project, "project");
  const featureName = positional.slice(1).join(" ").trim() || readFlagValue(args, "--feature") || readFlagValue(args, "--title") || "unnamed feature";
  if (args.includes("--validate")) return { project, featureName, action: "validate" };
  if (args.includes("--scaffold")) return { project, featureName, action: "scaffold" };
  if (args.includes("--create-artifacts")) return { project, featureName, action: "create-artifacts" };
  if (args.includes("--complete-session")) return { project, featureName, action: "complete-session" };
  const oneShotPlan = readOneShotPlan(args);
  if (oneShotPlan) return { project, featureName, action: "one-shot", response: oneShotPlan.response, prds: oneShotPlan.prds };
  const convenienceAnswer = readConvenienceAnswer(args);
  if (convenienceAnswer) {
    return {
      project,
      featureName,
      action: "answer",
      answerId: convenienceAnswer.answerId,
      response: convenienceAnswer.response,
      skill: convenienceAnswer.skill,
      recommendation: readFlagValue(args, "--recommendation"),
      prdName: readFlagValue(args, "--prd"),
    };
  }
  const answerId = readFlagValue(args, "--answer");
  if (answerId) {
    const response = readResponseValue(args);
    requireValue(response, "--response or --response-file");
    return {
      project,
      featureName,
      action: "answer",
      answerId,
      response,
      skill: parsePlanningSkill(readFlagValue(args, "--skill") ?? "grill-with-docs"),
      recommendation: readFlagValue(args, "--recommendation"),
      prdName: readFlagValue(args, "--prd"),
    };
  }
  const sliceTitle = readFlagValue(args, "--slice");
  if (sliceTitle) return { project, featureName, action: "add-slice", prdName: readFlagValue(args, "--prd"), sliceTitle };
  const prdName = readFlagValue(args, "--prd");
  if (prdName) return { project, featureName, action: "add-prd", prdName };
  return { project, featureName, action: "status" };
}

function parsePlanningSkill(value: string): PlanningSkill {
  if (value === "torpathy" || value === "grill-with-docs" || value === "grill-me") return value;
  if (value === "plan" || value === "domain-model") return "grill-with-docs";
  throw new Error(`invalid planning skill: ${value}`);
}

function validateKnownPlanFlags(args: readonly string[]): void {
  for (const arg of args) {
    if (!arg.startsWith("--")) continue;
    if (PLAN_KNOWN_FLAGS.has(arg)) continue;
    throw new Error(`unknown forge plan option: ${arg}`);
  }
}

type ConvenienceAnswer = {
  readonly answerId: string;
  readonly skill: PlanningSkill;
  readonly response: string;
};

function readConvenienceAnswer(args: readonly string[]): ConvenienceAnswer | null {
  const plan = readFlagOrFile(args, "--plan-answer", "--plan-answer-file");
  if (plan !== undefined) return { answerId: "context-and-decisions", skill: "grill-with-docs", response: plan };

  const torpathy = readFlagOrFile(args, "--torpathy-answer", "--torpathy-answer-file");
  if (torpathy !== undefined) return { answerId: "torpathy-boundary", skill: "torpathy", response: torpathy };

  const grillWithDocs = readFlagOrFile(args, "--grill-with-docs-answer", "--grill-with-docs-answer-file")
    ?? readFlagOrFile(args, "--domain-model-answer", "--domain-model-answer-file");
  if (grillWithDocs !== undefined) return { answerId: "context-and-decisions", skill: "grill-with-docs", response: grillWithDocs };

  const prdGrill = readFlagOrFile(args, "--prd-grill-answer", "--prd-grill-answer-file");
  if (prdGrill !== undefined) return { answerId: "prd-grill", skill: "grill-me", response: prdGrill };

  return null;
}

function readResponseValue(args: readonly string[]): string | undefined {
  return readFlagOrFile(args, "--response", "--response-file");
}

function readFlagOrFile(args: readonly string[], valueFlag: string, fileFlag: string): string | undefined {
  const inline = readFlagValue(args, valueFlag);
  const filePath = readFlagValue(args, fileFlag);
  if (inline !== undefined && filePath !== undefined) {
    throw new Error(`use either ${valueFlag} or ${fileFlag}, not both`);
  }
  if (filePath !== undefined) return readFileSync(filePath, "utf8");
  return inline;
}

function readPositionalArgs(args: readonly string[], valueFlags: readonly string[]): readonly string[] {
  const valueFlagSet = new Set(valueFlags);
  const positional: string[] = [];
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg.startsWith("--")) {
      if (valueFlagSet.has(arg)) index += 1;
      continue;
    }
    positional.push(arg);
  }
  return positional;
}

function readFlagValue(args: readonly string[], flag: string): string | undefined {
  const index = args.indexOf(flag);
  return index >= 0 ? args[index + 1] : undefined;
}

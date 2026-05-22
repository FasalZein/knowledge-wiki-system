import { requireValue } from "../../cli-shared";
import { resolveBaseRevision } from "../../git-utils";
import { printJson, printLine } from "../../lib/cli-output";
import { readLatestForgeHandover, writeForgeHandover } from "./handover/store";
import { detectForgeHandoverStaleness, renderHandoverRecoveryPrompt } from "./handover/freshness";
import { renderStructuredHandoverPrompt } from "./handover/render";
import { loadForgeProjectProjection, loadForgeSliceStatus } from "../../forge/vault/load-project";
import { buildPromptPacket } from "../../wiki/memory/prompt-packet";
import { tailMemoryLog, writeMemoryLogEntry, writeMemoryNote } from "../../wiki/memory/store";
import { collectCheckpoint } from "../../health/checkpoint/index";

export async function resumeCommand(args: string[]): Promise<void> {
  const json = args.includes("--json");
  const positional = readPositionalArgs(args, ["--repo", "--base"]);
  const project = positional[0];
  const repo = readFlagValue(args, "--repo") ?? ".";
  requireValue(project, "project");
  const [statusTruth, latestHandover] = await Promise.all([
    loadForgeProjectProjection(project),
    readLatestForgeHandover(project),
  ]);
  const nextAction = readProjectionNextAction(statusTruth);
  const handoverStaleness = latestHandover ? detectForgeHandoverStaleness(latestHandover, repo) : null;
  const healthSummary = await collectHealthSummary(project, repo);
  const payload = {
    kind: "forge-resume" as const,
    project,
    mutatesLifecycle: false,
    statusTruth,
    latestHandover,
    handoverStaleness,
    nextAction,
    healthSummary,
  };
  if (json) printJson(payload);
  else {
    printLine(`resume ${project}: ${nextAction}`);
    if (healthSummary) {
      printLine(`health: ${healthSummary.status} (${healthSummary.freshPages} fresh, ${healthSummary.stalePages} stale, ${healthSummary.boundPages} bound)`);
      if (healthSummary.stalePages > 0) {
        printLine(`  ! ${healthSummary.stalePages} stale page(s) detected — consider running: wiki checkpoint ${project} --repo ${repo} --json`);
      }
    }
    if (latestHandover) {
      printLine(`handover: ${latestHandover.path}`);
      if (handoverStaleness?.status === "stale") {
        printLine(`stale handover prompt: names HEAD/base ${handoverStaleness.promptHead}, current HEAD is ${handoverStaleness.currentHead}.`);
        printLine(`guidance: treat resume as context only; run wiki forge status ${project} --repo ${repo} --json or wiki checkpoint ${project} --repo ${repo} --base HEAD --json before following old prompt instructions.`);
        printLine("Copy/paste recovery prompt:");
        printLine("```text");
        printLine(renderHandoverRecoveryPrompt({ project, repo, currentHead: handoverStaleness.currentHead }));
        printLine("```");
      } else {
        printLine(`operator prompt: ${latestHandover.copyPastePrompt || "none recorded"}`);
      }
    }
  }
}

export async function exportPromptCommand(args: string[]): Promise<void> {
  const json = args.includes("--json");
  const positional = readPositionalArgs(args, ["--repo", "--base"]);
  const project = positional[0];
  const repo = readFlagValue(args, "--repo") ?? ".";
  requireValue(project, "project");
  const [statusTruth, latestHandover] = await Promise.all([
    loadForgeProjectProjection(project),
    readLatestForgeHandover(project),
  ]);
  const handoverStaleness = latestHandover ? detectForgeHandoverStaleness(latestHandover, repo) : null;
  const recoveryPrompt = handoverStaleness?.status === "stale"
    ? renderHandoverRecoveryPrompt({ project, repo, currentHead: handoverStaleness.currentHead })
    : null;
  const packet = buildPromptPacket({ project, statusTruth, latestHandover, handoverStaleness, recoveryPrompt });
  if (json) printJson(packet);
  else printLine(packet.prompt);
}

export async function noteCommand(args: string[]): Promise<void> {
  const json = args.includes("--json");
  const positional = readPositionalArgs(args, ["--agent", "--slice"]);
  const project = positional[0];
  requireValue(project, "project");
  const message = positional.slice(1).join(" ").trim();
  requireValue(message || undefined, "message");
  const record = await writeMemoryNote({
    project,
    message,
    agent: readFlagValue(args, "--agent") ?? "agent",
    ...(readFlagValue(args, "--slice") ? { sliceId: readFlagValue(args, "--slice") } : {}),
  });
  if (json) printJson(record);
  else printLine(`noted for ${project}: ${message}`);
}

export async function logCommand(args: string[]): Promise<void> {
  const json = args.includes("--json");
  const subcommand = args[0] ?? "tail";
  if (subcommand === "append") {
    const positional = readPositionalArgs(args.slice(1), ["--details"]);
    const project = positional[0];
    const entryKind = positional[1];
    const title = positional.slice(2).join(" ").trim();
    requireValue(project, "project");
    requireValue(entryKind, "kind");
    requireValue(title || undefined, "title");
    const record = await writeMemoryLogEntry({
      project,
      entryKind,
      title,
      details: readRepeatedFlagValues(args, "--details"),
    });
    if (json) printJson(record);
    else printLine(`appended log entry for ${project}: ${entryKind} | ${title}`);
    return;
  }
  if (subcommand === "tail") {
    const positional = readPositionalArgs(args.slice(1), []);
    const project = positional[0];
    requireValue(project, "project");
    const count = Number.parseInt(positional[1] ?? "10", 10);
    const tail = await tailMemoryLog(project, Number.isFinite(count) && count > 0 ? count : 10);
    if (json) printJson(tail);
    else for (const entry of tail.entries) printLine(`${entry.createdAt} ${entry.entryKind} | ${entry.title}`);
    return;
  }
  throw new Error(`unknown log subcommand: ${subcommand}`);
}

export async function handoverCommand(args: string[]): Promise<void> {
  const json = args.includes("--json");
  const positional = readPositionalArgs(args, ["--session", "--agent", "--feature", "--prd", "--slice", "--summary", "--next-action", "--prompt", "--repo", "--base", "--command"]);
  const project = positional[0];
  requireValue(project, "project");
  const sessionId = readFlagValue(args, "--session") ?? new Date().toISOString().slice(0, 10);
  const repo = readFlagValue(args, "--repo") ?? ".";
  const base = readFlagValue(args, "--base") ?? "HEAD";
  const auto = await buildHandoverDefaults(project, repo);
  const summary = readFlagValue(args, "--summary") ?? auto.summary;
  const nextAction = readFlagValue(args, "--next-action") ?? auto.nextAction;
  const operatorPrompt = readFlagValue(args, "--prompt") ?? auto.operatorPrompt;
  const relatedPrds = mergeUnique(auto.relatedPrds, readRepeatedFlagValues(args, "--prd"));
  const relatedSlices = mergeUnique(auto.relatedSlices, readRepeatedFlagValues(args, "--slice"));
  const relatedFeatures = mergeUnique(auto.relatedFeatures, readRepeatedFlagValues(args, "--feature"));
  const explicitRunbookCommands = readRepeatedFlagValues(args, "--command");
  const runbookCommands = explicitRunbookCommands.length > 0 ? explicitRunbookCommands : auto.runbookCommands;
  const resolvedBase = await resolveHandoverBase(repo, base);
  const healthSummary = await collectHealthSummary(project, repo);
  const result = await writeForgeHandover({
    project,
    sessionId,
    agent: readFlagValue(args, "--agent") ?? "agent",
    summary,
    nextAction,
    copyPastePrompt: operatorPrompt,
    baseRevision: resolvedBase,
    runbookCommands,
    relatedFeatures,
    relatedPrds,
    relatedSlices,
  });
  const nextSessionPrompt = renderStructuredHandoverPrompt({
    project,
    summary,
    nextAction,
    operatorPrompt,
    relatedPrds,
    relatedSlices,
    runbookCommands,
    repo,
    base: resolvedBase,
    handoverPath: result.path,
  });
  const handoff = {
    requiresUserCopyPaste: true,
    label: "Copy/paste prompt for the next agent session",
    prompt: nextSessionPrompt,
    instruction: "Return this prompt to the user verbatim in a fenced text block; do not only summarize the handover path.",
  };
  if (json) printJson({ ...result, nextSessionPrompt, handoff, healthSummary });
  else {
    if (healthSummary) {
      printLine(`vault health: ${healthSummary.status} (${healthSummary.freshPages} fresh, ${healthSummary.stalePages} stale, ${healthSummary.boundPages} bound)`);
    }
    printLine("ACTION REQUIRED: give the user this copy/paste prompt for the next agent session.");
    printLine("Copy/paste prompt for the next agent session:");
    printLine("```text");
    printLine(nextSessionPrompt);
    printLine("```");
    printLine(`wrote ${result.path}`);
    const preview = result.handover.summary.split("\n")[0]?.trim() ?? "";
    if (preview) printLine(`summary: ${preview}`);
    printLine("Do not stop at 'handover written'; paste the prompt above back to the user.");
    return;
  }
}

async function resolveHandoverBase(repo: string, base: string): Promise<string> {
  try {
    return await resolveBaseRevision(repo, base); // desloppify:ignore REDUNDANT_RETURN_AWAIT -- await is required so this function can recover resolution failures in the local catch block
  } catch (error) {
    if (error instanceof Error) return base;
    throw error;
  }
}

async function buildHandoverDefaults(project: string, repo: string) {
  const projection = await loadForgeProjectProjection(project);
  const relatedSlices = projection.status === "active"
    ? [projection.activeSliceId]
    : projection.status === "ready"
      ? [projection.nextSliceId]
      : [];
  const sliceStatuses = await Promise.all(relatedSlices.map((sliceId) => loadForgeSliceStatus(project, sliceId)));
  const relatedPrds = uniqueStrings(sliceStatuses.flatMap((status) => "parentPrd" in status && status.parentPrd ? [status.parentPrd] : []));
  const relatedFeatures = uniqueStrings(sliceStatuses.flatMap((status) => "parentFeature" in status && status.parentFeature ? [status.parentFeature] : []));
  const runbookCommands = projection.nextCommand ? [projection.nextCommand] : [`wiki forge next ${project} --repo ${repo} --json`];
  return {
    summary: renderAutoHandoverSummary(projection),
    nextAction: readProjectionNextAction(projection),
    operatorPrompt: renderAutoHandoverPrompt(project, projection),
    relatedFeatures,
    relatedPrds,
    relatedSlices,
    runbookCommands,
  };
}

function readProjectionNextAction(projection: Awaited<ReturnType<typeof loadForgeProjectProjection>>): string {
  if (projection.status === "conflict") return "resolve-conflict";
  if (projection.status === "needs-repair") return "repair-canonical-records";
  return projection.nextAction;
}

function renderAutoHandoverSummary(projection: Awaited<ReturnType<typeof loadForgeProjectProjection>>): string {
  if (projection.status === "active") return `Active Forge slice ${projection.activeSliceId}; continue from current Forge truth.`;
  if (projection.status === "ready") return `Ready Forge slice ${projection.nextSliceId}; start from current Forge truth.`;
  if (projection.status === "drafts") return `Draft Forge slices are ready for release decision.`;
  if (projection.status === "planning-session") return `Planning session ${projection.sessionId} is the next workflow step.`;
  if (projection.status === "empty") return "No active Forge slice; plan the next scoped outcome if work remains.";
  return "Forge project needs repair before continuing.";
}

function renderAutoHandoverPrompt(project: string, projection: Awaited<ReturnType<typeof loadForgeProjectProjection>>): string {
  if (projection.status === "active") return `Continue ${project} slice ${projection.activeSliceId} using current Forge truth.`;
  if (projection.status === "ready") return `Start ${project} slice ${projection.nextSliceId} using current Forge truth.`;
  return `Continue ${project} from current Forge truth.`;
}

function mergeUnique(first: readonly string[], second: readonly string[]): readonly string[] {
  return uniqueStrings([...first, ...second]);
}

function uniqueStrings(values: readonly string[]): readonly string[] {
  return [...new Set(values)];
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

function readRepeatedFlagValues(args: readonly string[], flag: string): readonly string[] {
  const values: string[] = [];
  for (let index = 0; index < args.length; index += 1) {
    if (args[index] === flag && args[index + 1]) values.push(args[index + 1]);
  }
  return values;
}

type HealthSummary = {
  status: "clean" | "degraded";
  boundPages: number;
  stalePages: number;
  freshPages: number;
};

async function collectHealthSummary(project: string, repo: string): Promise<HealthSummary | null> {
  try {
    const result = await collectCheckpoint(project, repo);
    const stalePages = result.stalePages.length;
    const boundPages = result.boundPages;
    const freshPages = boundPages - stalePages;
    return {
      status: result.freshnessClean ? "clean" : "degraded",
      boundPages,
      stalePages,
      freshPages,
    };
  } catch {
    return null;
  }
}

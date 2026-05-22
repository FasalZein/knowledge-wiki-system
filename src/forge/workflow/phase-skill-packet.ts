export type PhaseSkillPacketPhase = "research" | "plan" | "implement" | "verify" | "review" | "close" | "improvement-review";

export type WorkflowProfile = "feature" | "bugfix" | "research-wiki-only" | "standalone-engineering";

export type ArtifactOwner = "forge" | "wiki" | "agent-input" | "external";

export type PhaseSubagentPolicy = {
  readonly allowed: boolean;
  readonly mode: "read-only" | "review-evidence-only" | "implementation-grants-only" | "not-applicable";
  readonly guidance: string;
};

export type PhaseSkillPacketContext = {
  readonly project?: string;
  readonly featureName?: string;
  readonly sliceId?: string;
};

export type PhaseSkillPacket = {
  readonly kind: "phase-skill-packet";
  readonly phase: PhaseSkillPacketPhase;
  readonly workflowProfile: WorkflowProfile;
  readonly artifactOwner: ArtifactOwner;
  readonly allowedWrites: readonly string[];
  readonly forbiddenWrites: readonly string[];
  readonly subagentPolicy: PhaseSubagentPolicy;
  readonly requiredSkills: readonly string[];
  readonly requiredOutputs: readonly string[];
  readonly forbiddenFallbacks: readonly string[];
  readonly nextCommands: readonly string[];
  readonly contextDiscipline: string;
};

export function buildPhaseSkillPacket(phase: PhaseSkillPacketPhase, context: PhaseSkillPacketContext = {}): PhaseSkillPacket {
  switch (phase) {
    case "research":
      return buildResearchPacket(context);
    case "plan":
      return buildPlanPacket(context);
    case "implement":
      return buildImplementPacket(context);
    case "verify":
      return buildVerifyPacket(context);
    case "review":
      return buildReviewPacket(context);
    case "close":
      return buildClosePacket(context);
    case "improvement-review":
      return buildImprovementReviewPacket(context);
  }
}

export function renderPhaseSkillPacket(packet: PhaseSkillPacket): string {
  return [
    `Phase packet: ${packet.phase}`,
    `Workflow profile: ${packet.workflowProfile}`,
    `Artifact owner: ${packet.artifactOwner}`,
    `Required skills: ${packet.requiredSkills.map(renderSkillName).join(" -> ")}`,
    "Allowed writes:",
    ...packet.allowedWrites.map((write) => `- ${write}`),
    "Forbidden writes:",
    ...packet.forbiddenWrites.map((write) => `- ${write}`),
    `Subagent policy: ${packet.subagentPolicy.allowed ? packet.subagentPolicy.mode : "disabled"} — ${packet.subagentPolicy.guidance}`,
    "Required outputs:",
    ...packet.requiredOutputs.map((output) => `- ${output}`),
    "Forbidden fallbacks:",
    ...packet.forbiddenFallbacks.map((fallback) => `- ${fallback}`),
    "Next commands:",
    ...packet.nextCommands.map((command) => `- ${command}`),
    `Context discipline: ${packet.contextDiscipline}`,
  ].join("\n");
}

function buildResearchPacket(context: PhaseSkillPacketContext): PhaseSkillPacket {
  const project = context.project ?? "<project>";
  const featureName = context.featureName ?? "<topic>";
  return {
    kind: "phase-skill-packet",
    phase: "research",
    workflowProfile: "feature",
    artifactOwner: "wiki",
    allowedWrites: [
      "research notes under projects/<project>/research/",
      "source ingestion via wiki research ingest / wiki source ingest",
      "wiki research file outputs",
    ],
    forbiddenWrites: [
      "PRD or slice artifacts (those belong to plan phase)",
      "source code changes",
      "direct vault writes outside wiki CLI",
    ],
    subagentPolicy: {
      allowed: true,
      mode: "read-only",
      guidance: "research subagents search, scrape, and summarize; filing goes through wiki CLI",
    },
    requiredSkills: ["research", "wiki"],
    requiredOutputs: [
      "research findings filed in vault",
      "key decisions or constraints identified",
    ],
    forbiddenFallbacks: [
      "do not start planning without filing research findings first",
      "do not skip research when the user explicitly requested it",
    ],
    nextCommands: [
      `wiki research scaffold ${featureName}`,
      `wiki research file ${featureName} --project ${project} "<finding-title>"`,
      `wiki research ingest ${featureName} <source-url> --project ${project}`,
    ],
    contextDiscipline: "Use /research skill for autonomous web search and synthesis. File findings through wiki CLI. Keep main context clean by delegating search to subagents.",
  };
}

function buildPlanPacket(context: PhaseSkillPacketContext): PhaseSkillPacket {
  const project = context.project ?? "<project>";
  const featureName = context.featureName ?? "<feature-name>";
  return {
    kind: "phase-skill-packet",
    phase: "plan",
    workflowProfile: "feature",
    artifactOwner: "forge",
    allowedWrites: [
      "agent-authored plan-answer input files",
      "Forge-created feature, PRD, slice, and planning-session artifacts via wiki forge plan",
      "Wiki context/ADR updates via wiki forge grill record",
    ],
    forbiddenWrites: [
      "direct PRD markdown writes",
      "direct slice markdown writes",
      "repo-local project memory markdown",
    ],
    subagentPolicy: {
      allowed: true,
      mode: "read-only",
      guidance: "planning/scout subagents may gather context; Forge artifact creation remains parent/kernel-owned",
    },
    requiredSkills: ["grill-with-docs", "write-a-prd", "prd-to-slices", "forge"],
    requiredOutputs: [
      "resolved context and decisions (from /grill-with-docs)",
      "feature and PRD (from /write-a-prd)",
      "slices (from /prd-to-slices)",
    ],
    forbiddenFallbacks: [
      "do not write a PRD without first grilling — load /grill-with-docs and resolve domain language",
      "do not create slices without a PRD with acceptance criteria",
      "do not skip any planning step unless Forge reports an audited skip reason",
    ],
    nextCommands: [
      "Step 1 — GRILL: Load /grill-with-docs. Challenge terminology, resolve decisions, record with: wiki forge grill record " + project,
      "Step 2 — PRD: Load /write-a-prd. Write PRD with acceptance criteria into plan-answer file",
      "Step 3 — SLICES: Load /prd-to-slices. Break PRD into vertical slices, then run:",
      `  wiki forge plan ${project} ${quoteFeatureName(featureName)} --plan-answer-file <path>`,
      `  wiki forge plan ${project} ${quoteFeatureName(featureName)} --create-artifacts`,
    ],
    contextDiscipline: "Follow the 3-step sequence: grill → PRD → slices. Each step loads its own skill. Do not skip grill.",
  };
}

function buildImplementPacket(context: PhaseSkillPacketContext): PhaseSkillPacket {
  const project = context.project ?? "<project>";
  const sliceId = context.sliceId ?? "<slice-id>";
  return {
    kind: "phase-skill-packet",
    phase: "implement",
    workflowProfile: "feature",
    artifactOwner: "forge",
    allowedWrites: [
      "source and test files for the active slice",
      "TDD evidence through wiki forge tdd cycle",
    ],
    forbiddenWrites: [
      "mutating inactive slices",
      "direct Forge evidence frontmatter edits",
      "direct close-state edits",
      "ad-hoc lifecycle markdown outside Forge commands",
    ],
    subagentPolicy: {
      allowed: true,
      mode: "implementation-grants-only",
      guidance: "implementation subagents may write source and test files; parent records TDD evidence",
    },
    requiredSkills: ["tdd", "forge"],
    requiredOutputs: [
      "red TDD evidence",
      "green TDD evidence",
    ],
    forbiddenFallbacks: [
      "do not implement without recording red and green TDD evidence",
    ],
    nextCommands: [
      `wiki forge tdd cycle ${project} ${sliceId} --test <path> --red-command "<failing test command>" --green-command "<passing test command>"`,
    ],
    contextDiscipline: "Read the active slice, touched source files, and the narrow tests needed for the current red/green loop.",
  };
}

function buildVerifyPacket(context: PhaseSkillPacketContext): PhaseSkillPacket {
  const project = context.project ?? "<project>";
  const sliceId = context.sliceId ?? "<slice-id>";
  return {
    kind: "phase-skill-packet",
    phase: "verify",
    workflowProfile: "feature",
    artifactOwner: "forge",
    allowedWrites: [
      "verification evidence through wiki forge evidence",
    ],
    forbiddenWrites: [
      "source file edits outside verification",
      "direct Forge evidence frontmatter edits",
    ],
    subagentPolicy: {
      allowed: false,
      mode: "not-applicable",
      guidance: "verification runs in the parent agent context",
    },
    requiredSkills: ["forge"],
    requiredOutputs: [
      "targeted verification evidence",
    ],
    forbiddenFallbacks: [
      "do not skip targeted verification — passing tests alone are not enough",
    ],
    nextCommands: [
      `wiki forge evidence ${project} ${sliceId} verify --command "<targeted verification command>"`,
    ],
    contextDiscipline: "Run targeted verification against PRD acceptance criteria.",
  };
}

function buildReviewPacket(context: PhaseSkillPacketContext): PhaseSkillPacket {
  const project = context.project ?? "<project>";
  const sliceId = context.sliceId ?? "<slice-id>";
  return {
    kind: "phase-skill-packet",
    phase: "review",
    workflowProfile: "feature",
    artifactOwner: "forge",
    allowedWrites: [
      "review session/evidence through wiki forge review start/record",
    ],
    forbiddenWrites: [
      "source file edits during review",
      "direct Forge evidence frontmatter edits",
      "self-reviewing in the same context that implemented the code",
    ],
    subagentPolicy: {
      allowed: true,
      mode: "review-evidence-only",
      guidance: "MANDATORY: review MUST run in a separate context (subagent or fresh session). The implementing context is too biased to review its own work. Spawn a review subagent with isolated context.",
    },
    requiredSkills: ["forge"],
    requiredOutputs: [
      "review session with approved verdict from isolated reviewer",
    ],
    forbiddenFallbacks: [
      "do not self-review — implementation and review must never share a context window",
      "do not close without an approved review from an isolated reviewer",
    ],
    nextCommands: [
      `wiki forge review start ${project} ${sliceId} --reviewer codex --mode subagent`,
      `wiki forge review record ${project} ${sliceId} --verdict approved --reviewer codex`,
    ],
    contextDiscipline: "Spawn a review subagent with fresh context. Pass only the diff, test results, and PRD criteria. The reviewer has no memory of implementation decisions.",
  };
}

function buildClosePacket(context: PhaseSkillPacketContext): PhaseSkillPacket {
  const project = context.project ?? "<project>";
  const sliceId = context.sliceId ?? "<slice-id>";
  const repoPath = "<path>";
  return {
    kind: "phase-skill-packet",
    phase: "close",
    workflowProfile: "feature",
    artifactOwner: "forge",
    allowedWrites: [
      "slice close-state through wiki forge close",
    ],
    forbiddenWrites: [
      "source file edits during close",
      "direct close-state edits",
    ],
    subagentPolicy: {
      allowed: false,
      mode: "not-applicable",
      guidance: "close is a deterministic gate check; no subagents needed",
    },
    requiredSkills: ["forge"],
    requiredOutputs: [
      "passing forge check",
      "closed slice",
    ],
    forbiddenFallbacks: [
      "do not close with failing gates",
    ],
    nextCommands: [
      `wiki forge check ${project} ${sliceId} --repo ${repoPath}`,
      `wiki forge close ${project} ${sliceId} --repo ${repoPath}`,
    ],
    contextDiscipline: "Verify all gates pass, then close the slice.",
  };
}

function buildImprovementReviewPacket(context: PhaseSkillPacketContext): PhaseSkillPacket {
  const project = context.project ?? "<project>";
  return {
    kind: "phase-skill-packet",
    phase: "improvement-review",
    workflowProfile: "standalone-engineering",
    artifactOwner: "wiki",
    allowedWrites: [
      "Wiki architecture review notes",
      "desloppify findings summaries",
      "Forge plan-answer inputs for accepted follow-up work",
    ],
    forbiddenWrites: [
      "untracked broad cleanup edits",
      "direct feature/PRD/slice artifacts outside wiki forge plan",
      "scanner-driven source edits without accepted Forge follow-up",
    ],
    subagentPolicy: {
      allowed: true,
      mode: "read-only",
      guidance: "architecture and scanner subagents may report findings; implementation requires accepted Forge-tracked follow-up work",
    },
    requiredSkills: ["improve-codebase-architecture", "desloppify", "forge"],
    requiredOutputs: [
      "architecture findings",
      "desloppify findings",
      "accepted Forge-tracked follow-up work",
    ],
    forbiddenFallbacks: [
      "do not apply broad cleanup outside Forge-tracked slices",
      "do not turn scanner output into implementation without accepted follow-up work",
    ],
    nextCommands: [
      `wiki forge plan ${project} "<accepted-improvement>" --plan-answer-file <path>`,
    ],
    contextDiscipline: "Prefer repository-level findings summaries; open implementation files only for accepted follow-up candidates.",
  };
}

function renderSkillName(skill: string): string {
  return skill.startsWith("/") ? skill : `/${skill}`;
}

function quoteFeatureName(featureName: string): string {
  if (featureName.startsWith("<") && featureName.endsWith(">")) return featureName;
  return JSON.stringify(featureName);
}

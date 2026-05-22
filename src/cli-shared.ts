import { mkdirSync, writeFileSync } from "node:fs";
import { exists, readText } from "./lib/fs";
import { join } from "node:path";
import matter from "gray-matter";
import { PROJECT_FILES, VAULT_ROOT, VAULT_ROOT_ENV } from "./constants";
import type { FrontmatterData } from "./shared/contracts/frontmatter";
import { printError, printLine } from "./lib/cli-output";
export { readFlagValue, readFlagValues } from "./lib/cli-utils";

export const FORCE_CONFIRM_FLAG = "--yes-really-force";

const DEFAULT_HELP_TEXT = `wiki CLI — Agent workflow loop.

Start:    wiki resume <project> --repo <path> --base <rev>
Next:     wiki forge next <project> --json
Plan:     wiki forge plan <project> <feature> --scaffold --json
Run:      wiki forge run <project> [slice-id] --repo <path>
End:      wiki handover <project> --repo <path> --json
Ask:      wiki ask <project> <question...>
Search:   wiki search [--hybrid] <query...>

Everything else is automated by phase packets from 'forge next'.
Full catalog: wiki help --all | Internal: wiki help --internal
`;

const FULL_HELP_CATALOG = `Agent workflow (the only commands you should pick manually):
  wiki resume <project> [--repo <path>] [--base <rev>] [--json]
  wiki forge next <project> [--json]
  wiki forge plan <project> <feature-name> [--scaffold] [--validate] [--json]
  wiki forge run <project> [slice-id] --repo <path>
  wiki handover <project> [--repo <path>] [--json]
  wiki ask <project> [--expand] [--verbose] [-n <num>] <question...>
  wiki search [--hybrid] <query...>

Planning (use when 'forge next' says to plan):
  wiki forge plan <project> <feature-name> [--repo <path>] [--plan-answer-file <path>]
  wiki forge improve <project> [--json]
  wiki forge grill record <project> [--context-file <path>] [--decision-title <title> --decision-file <path>] [--json]
  wiki feature-status <project> [--json]
  wiki summary <project> [--repo <path>] [--json]

Research (use when gathering context):
  wiki research scaffold <topic>
  wiki research file <topic> [--project <project>] <title...>
  wiki research ingest <topic> <source-url-or-path...> [--title <title>]
  wiki source ingest <path-or-url...> [--topic <topic>] [--title <title>]

Setup (one-time):
  wiki init <project> [--repo <path>]
  wiki config --effective [--json] [--repo <path>]

Environment:
  ${VAULT_ROOT_ENV}    override vault root
  WIKI_SESSION_ID      session grouping (defaults to ppid+date)
  WIKI_AGENT_NAME      agent identity (defaults to USER)
`;

const INTERNAL_HELP_CATALOG = `Internal — automated by phase packets from 'forge next'. Do not pick manually.

Forge lifecycle:
  wiki forge start <project> [slice-id] [--agent <name>] [--repo <path>] [--json]
  wiki forge check <project> [slice-id] [--repo <path>] [--base <rev>] [--worktree] [--dry-run] [--json]
  wiki forge close <project> [slice-id] [--repo <path>] [--base <rev>] [--worktree] [--dry-run] [--json]
  wiki forge status <project> [slice-id] [--json]
  wiki forge release <project> <slice-id>
  wiki forge amend <project> <closed-slice-id> --reason <text> [--json]

TDD / Evidence:
  wiki forge tdd cycle <project> <slice-id> --test <path> --red-command <cmd> --green-command <cmd> [--json]
  wiki forge tdd red|green <project> <slice-id> --test <path> --command <cmd> [--json]
  wiki forge evidence <project> <slice-id> verify --command <cmd> [--json]
  wiki forge review record <project> <slice-id> --verdict <v> --reviewer <name> [--json]

Session helpers:
  wiki agent-handover <project> ...
  wiki next <project> [--json]
  wiki note <project> <message...> [--json]
  wiki export-prompt <project> <slice-id> [--agent codex|claude|pi]

Health / Freshness:
  wiki checkpoint <project> [--repo <path>] [--base <rev>] [--json]
  wiki maintain <project> [--repo <path>] [--base <rev>] [--json]
  wiki doctor <project> [--repo <path>] [--json]
  wiki refresh <project> [--repo <path>] [--json]
  wiki refresh-from-git <project> [--repo <path>] [--base <rev>] [--json]
  wiki drift-check <project> [--repo <path>] [--fix] [--json]
  wiki sync <project> [--repo <path>] [--write] [--json]

Vault maintenance:
  wiki lint <project> [--json]
  wiki verify <project> [--json]
  wiki verify-page <project> <module-or-page...> <level> [--dry-run]
  wiki bind <project> <module-or-page> <source-path...> [--mode replace|merge]
  wiki dependency-graph <project> [--write] [--json]
  wiki update-index <project>|--all [--write] [--json]
  wiki lint-vault [--json]
  wiki lint-repo <project> [--repo <path>] [--json]

Obsidian:
  wiki obsidian open|backlinks|unresolved|orphans|deadends|property:set

Ingestion:
  wiki discover <project> [--repo <path>] [--json]
  wiki ingest-diff <project> [--repo <path>] [--base <rev>] [--json]
  wiki commit-check <project> [--repo <path>] [--json]

Setup:
  wiki scaffold-project <project>
  wiki onboard <project> [--repo <path>]
  wiki create-module <project> <module> [--source <path...>]
  wiki setup-shell [vault-path]
  wiki install-git-hook <project> [--repo <path>]
  wiki cache-clear
  wiki schema <kind> | --list
`;

export const COMMAND_HELP: Record<string, string> = {
  resume: `wiki resume <project> --repo <path> --base <rev>

Start or rejoin a session. Loads the latest handover, runs a checkpoint, and prints orientation context.

Options:
  --repo <path>    Repository root (required)
  --base <rev>     Git base revision for diff detection (default: HEAD)
  --json           Machine-readable output

Example:
  wiki resume wiki-forge --repo . --base HEAD
`,
  "forge:next": `wiki forge next <project> [--json]

Get the next action. Returns a phase packet telling you what phase you're in, which skills to load, and what command to run.

Phases: plan → implement → verify → review → close

Example:
  wiki forge next wiki-forge --json
`,
  "forge:plan": `wiki forge plan <project> <feature-name> [options]

Plan a new feature. Creates feature, PRD, and slice artifacts.

Options:
  --scaffold       Create empty files for agent to fill
  --validate       Check scaffolded files have content
  --plan-answer-file <path>  Provide pre-written plan answers
  --json           Machine-readable output

Example:
  wiki forge plan wiki-forge "user auth" --scaffold --json
`,
  "forge:run": `wiki forge run <project> [slice-id] --repo <path>

Execute the full lifecycle for a slice: implement → verify → review → close.

Options:
  --repo <path>    Repository root (required)

Example:
  wiki forge run wiki-forge WIKI-FORGE-320 --repo .
`,
  handover: `wiki handover <project> --repo <path> [--json]

End the session with a structured handover for the next agent.

Options:
  --repo <path>    Repository root (required)
  --summary <text>      Brief summary of work done
  --next-action <text>  What to do next
  --json                Machine-readable output

Example:
  wiki handover wiki-forge --repo . --json
`,
  ask: `wiki ask <project> <question...>

Retrieve knowledge from the vault using semantic search.

Options:
  --expand         Include related context
  --verbose        Show retrieval details
  -n <num>         Number of results (default: 5)

Example:
  wiki ask wiki-forge "how does the phase packet system work?"
`,
  search: `wiki search [--hybrid] <query...>

Search the vault using keyword or hybrid search.

Options:
  --hybrid         Combine keyword and semantic search

Example:
  wiki search --hybrid "forge lifecycle phases"
`,
};

// Aliases for wiki-level shorthand commands (wiki next → wiki forge next)
COMMAND_HELP.next = COMMAND_HELP["forge:next"];
COMMAND_HELP.plan = COMMAND_HELP["forge:plan"];

export function printCommandHelp(command: string): boolean {
  const help = COMMAND_HELP[command];
  if (help) {
    printLine(help);
    return true;
  }
  return false;
}

export function printHelp(args: string[] = []) {
  if (args.includes("--internal")) {
    printLine(INTERNAL_HELP_CATALOG);
    return;
  }
  const showAll = args.includes("--all");
  printLine(showAll ? `${DEFAULT_HELP_TEXT}\nFull command catalog:\n${FULL_HELP_CATALOG}` : DEFAULT_HELP_TEXT);
}

export function projectRoot(project: string) {
  return join(VAULT_ROOT, "projects", project);
}

export function safeMatter(pathLabel: string, content: string, options?: { silent?: boolean }) {
  let parsed: { content: string; data: FrontmatterData } | null = null;
  try {
    parsed = matter(content) as { content: string; data: FrontmatterData };
  } catch (error) {
    if (!options?.silent) {
      printError(`warning: could not parse frontmatter for ${pathLabel}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  return parsed;
}

export function orderFrontmatter(data: FrontmatterData, preferredOrder: string[]) {
  const ordered: FrontmatterData = {};
  for (const key of preferredOrder) {
    if (key in data) {
      ordered[key] = data[key];
    }
  }
  for (const [key, value] of Object.entries(data)) {
    if (!(key in ordered)) {
      ordered[key] = value;
    }
  }
  return ordered;
}

export function normalizeFrontmatterFormatting(serialized: string, data: FrontmatterData) {
  let result = serialized;

  if (data.updated instanceof Date) {
    const dateStr = data.updated.toISOString().slice(0, 10);
    result = result.replace(/^updated:\s+.*$/m, `updated: ${dateStr}`);
  } else if (typeof data.updated === "string" && /^\d{4}-\d{2}-\d{2}$/u.test(data.updated)) {
    result = result.replace(/^updated:\s+.*$/m, `updated: ${data.updated}`);
  }

  if (data.stale_since instanceof Date) {
    const dateStr = data.stale_since.toISOString().slice(0, 10);
    result = result.replace(/^stale_since:\s+.*$/m, `stale_since: ${dateStr}`);
  } else if (typeof data.stale_since === "string" && /^\d{4}-\d{2}-\d{2}$/u.test(data.stale_since)) {
    result = result.replace(/^stale_since:\s+.*$/m, `stale_since: ${data.stale_since}`);
  }

  return result;
}

export function moduleTitle(moduleName: string) {
  return `${moduleName
    .split(/[-_]/g)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ")} Module`;
}

export function findTableSpacingProblems(content: string): string[] {
  const lines = content.split("\n");
  const problems: string[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (!line.trimStart().startsWith("|")) {
      continue;
    }
    const previous = lines[index - 1] ?? "";
    if (previous.trim() && !previous.trimStart().startsWith("|")) {
      problems.push(`table near line ${index + 1} should be preceded by a blank line`);
    }
  }
  return problems;
}

export function scaffoldFile(project: string, file: (typeof PROJECT_FILES)[number]) {
  switch (file) {
    case "_summary.md":
      return `---\ntitle: "${project}"\ntype: project\nproject: ${project}\nupdated: ${today()}\nstatus: scaffold\nverification_level: scaffold\n---\n\n# ${project}\n\n> [!summary]\n> Canonical project hub for \`${project}\`. Keep this note aligned with code, active Forge slices, and research.\n\n## Current Focus\n\n- \n\n## Cross Links\n\n- [[projects/${project}/context]]\n- [[projects/${project}/decisions]]\n- [[projects/${project}/learnings]]\n- [[projects/${project}/forge/features/index]]\n- [[projects/${project}/forge/prds/index]]\n- [[projects/${project}/forge/slices/index]]\n`;
    case "context.md":
      return `---\ntitle: "${project} context"\ntype: project-context\nproject: ${project}\nupdated: ${today()}\nstatus: scaffold\n---\n\n# ${project} context\n\n> [!summary]\n> Canonical project context index for \`${project}\`. Keep durable tradeoff context in ADRs and use this page as the operator entrypoint.\n\n## Current Architecture\n\n- \n\n## Active Work\n\n- \n\n## Decisions and ADRs\n\n- [[projects/${project}/decisions]]\n\n## Bugs\n\nUse \`projects/${project}/bugs/BUG-NNNN-slug.md\` for durable bug artifacts. Each bug should capture Symptoms, Reproduction / Evidence, Related Artifacts, Related ADRs, and Follow-up Forge Slices.\n\n- [[projects/${project}/bugs/BUG-0001-example|BUG-0001]] — replace this example with the project bug index or active bug links.\n\n## Cross Links\n\n- [[projects/${project}/_summary]]\n- [[projects/${project}/forge/features/index]]\n- [[projects/${project}/forge/prds/index]]\n- [[projects/${project}/forge/slices/index]]\n`;
    case "decisions.md":
      return `# Decisions\n\n> [!summary]\n> Record durable decisions linked back to code, Forge work, and research.\n\n## Entries\n\n- \n\n## Cross Links\n\n- [[projects/${project}/_summary]]\n- [[projects/${project}/forge/features/index]]\n- [[projects/${project}/forge/prds/index]]\n- [[projects/${project}/forge/slices/index]]\n`;
    case "learnings.md":
      return `# Learnings\n\n> [!summary]\n> Record durable lessons, surprises, and future guardrails discovered while shipping.\n\n## Entries\n\n- \n\n## Cross Links\n\n- [[projects/${project}/_summary]]\n- [[projects/${project}/forge/features/index]]\n- [[projects/${project}/forge/prds/index]]\n- [[projects/${project}/forge/slices/index]]\n`;
  }
}

export function writeNormalizedPage(filePath: string, content: string, data: FrontmatterData) {
  const serialized = normalizeFrontmatterFormatting(
    matter.stringify(`${content.trim()}\n`, data),
    data,
  );
  writeFileSync(filePath, serialized, "utf8");
}

export async function mkdirIfMissing(path: string) {
  if (!(await exists(path))) {
    mkdirSync(path, { recursive: true });
    return true;
  }
  return false;
}

export function requireValue(value: string | undefined, label: string): asserts value is string {
  if (!value) {
    fail(`missing ${label}`);
  }
}

export async function assertExists(path: string, message: string) {
  if (!(await exists(path))) {
    fail(message);
  }
}

export function fail(message: string, exitCode = 1): never {
  const error = new Error(message) as Error & { exitCode: number };
  error.exitCode = exitCode;
  throw error;
}

export function requireForceAcknowledgement(args: string[], command: string): boolean {
  const force = args.includes("--force");
  if (force && !args.includes(FORCE_CONFIRM_FLAG)) {
    fail(
      `blocked ${command}: --force requires a second acknowledgement (${FORCE_CONFIRM_FLAG}) so you stop and rethink the override first`,
      2,
    );
  }
  return force;
}

export function today() {
  return new Date().toISOString().slice(0, 10);
}

export function nowIso() {
  return new Date().toISOString();
}

export function createdAt(data: FrontmatterData) {
  if (typeof data.created_at === "string" && data.created_at.trim()) return data.created_at;
  if (data.created_at instanceof Date && !Number.isNaN(data.created_at.valueOf())) return data.created_at.toISOString();
  return nowIso();
}

export async function readProjectTitle(project: string) {
  const summaryPath = join(projectRoot(project), "_summary.md");
  if (!await exists(summaryPath)) {
    return project;
  }
  const parsed = safeMatter(summaryPath, await readText(summaryPath), { silent: true });
  const title = parsed?.data.title;
  return typeof title === "string" && title.trim() ? title.trim() : project;
}

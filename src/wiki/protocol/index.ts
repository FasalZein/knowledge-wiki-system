export { syncProtocol, auditProtocol, syncProtocolForProject } from "./setup/index";
export { obsidianCommand } from "./integrations/obsidian";
export {
  scaffoldProject,
  onboardProject,
  onboardPlan,
  createModule,
  createModuleInternal,
  normalizeModule,
  pruneEmptyProjectDirs,
} from "./project-setup";
export { setupShell } from "./setup/shell";
export {
  SCAFFOLD_DIRS,
  DEFAULT_CODE_PATTERNS,
  listCodeFiles,
  listRepoMarkdownDocs,
  isAllowedRepoMarkdownDoc,
  buildDirectoryTree,
  readCodePaths,
} from "./repo-scan";

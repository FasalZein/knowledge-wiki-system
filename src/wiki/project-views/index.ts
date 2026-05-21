export { featureStatusCommand } from "./feature-status";
export {
  collectBacklog,
  collectBacklogView,
  collectTaskContextForId,
  collectBacklogFocus,
  detectTaskDocState,
} from "./backlog/index";
export type { BacklogTaskContext, BacklogFocus } from "./backlog/index";
export { slugify } from "./planning/index";
export { dependencyGraph } from "./dependency-graph";
export { updateIndex, writeProjectIndex, collectStaleIndexTargets, writeNavigationIndex, writeNamedNavigationTargets } from "./index-log";
export { summaryProject } from "./summary";
export { createLayerPage, lintVault, pruneGhostProjects, scaffoldLayer } from "./projection/layers";

import { mkdir } from "node:fs/promises";
import { writeNormalizedPage } from "../../cli-shared";
import { VAULT_ROOT } from "../../constants";
import {
  absoluteVaultPath,
  currentMaxSequenceNumber,
  forgeArtifactDirectory,
  forgeArtifactPath,
  forgeArtifactSlug,
  forgeSequenceId,
  forgeSliceDocumentPaths,
  nextForgeSequenceId,
} from "./forge-artifacts";
import { orderForgeFrontmatter } from "./planning-session-rendering";

export type ScaffoldInput = {
  readonly project: string;
  readonly featureName: string;
  readonly vaultRoot?: string;
  readonly now?: string;
};

export type ScaffoldPathEntry = {
  readonly kind: "feature" | "prd" | "slice";
  readonly path: string;
  readonly absolutePath: string;
};

export type ScaffoldResult = {
  readonly status: "scaffolded";
  readonly project: string;
  readonly featureName: string;
  readonly paths: readonly ScaffoldPathEntry[];
  readonly nextStep: string;
};

export async function scaffoldPlanningArtifacts(input: ScaffoldInput): Promise<ScaffoldResult> {
  const vaultRoot = input.vaultRoot ?? VAULT_ROOT;
  const now = input.now ?? new Date().toISOString();
  const project = input.project;
  const featureName = input.featureName;
  const featureSlug = forgeArtifactSlug(featureName);

  const featureId = await nextForgeSequenceId(vaultRoot, project, "feature");
  const featureRelPath = forgeArtifactPath(project, "feature", featureId, featureSlug);
  const featureAbsPath = absoluteVaultPath(vaultRoot, featureRelPath);
  await mkdir(absoluteVaultPath(vaultRoot, forgeArtifactDirectory(project, "feature")), { recursive: true });
  writeNormalizedPage(featureAbsPath, scaffoldFeatureBody(), orderForgeFrontmatter({
    title: featureName,
    type: "forge-feature",
    project,
    feature_id: featureId,
    status: "draft",
    created_at: now,
    updated: now,
    ...scaffoldWriteMetadata(),
  }));

  const prdCounter = (await currentMaxSequenceNumber(vaultRoot, project, "prd")) + 1;
  const prdId = `PRD-${String(prdCounter).padStart(3, "0")}`;
  const prdSlug = forgeArtifactSlug(featureName);
  const prdRelPath = forgeArtifactPath(project, "prd", prdId, prdSlug);
  const prdAbsPath = absoluteVaultPath(vaultRoot, prdRelPath);
  await mkdir(absoluteVaultPath(vaultRoot, forgeArtifactDirectory(project, "prd")), { recursive: true });
  writeNormalizedPage(prdAbsPath, scaffoldPrdBody(), orderForgeFrontmatter({
    title: featureName,
    type: "forge-prd",
    project,
    prd_id: prdId,
    parent_feature: featureId,
    status: "draft",
    created_at: now,
    updated: now,
    ...scaffoldWriteMetadata(),
  }));

  const sliceCounter = (await currentMaxSequenceNumber(vaultRoot, project, "slice")) + 1;
  const sliceId = forgeSequenceId(project, "slice", sliceCounter);
  const paths = forgeSliceDocumentPaths(vaultRoot, project, sliceId);
  await mkdir(paths.dir, { recursive: true });
  writeNormalizedPage(paths.indexPath, scaffoldSliceBody(), orderForgeFrontmatter({
    title: `${sliceId} ${featureName}`,
    type: "forge-slice",
    project,
    task_id: sliceId,
    parent_prd: prdId,
    parent_feature: featureId,
    status: "draft",
    created_at: now,
    updated: now,
    ...scaffoldWriteMetadata(),
  }));

  const sliceRelPath = `projects/${project}/forge/slices/${sliceId}/index.md`;

  return {
    status: "scaffolded",
    project,
    featureName,
    paths: [
      { kind: "feature", path: featureRelPath, absolutePath: featureAbsPath },
      { kind: "prd", path: prdRelPath, absolutePath: prdAbsPath },
      { kind: "slice", path: sliceRelPath, absolutePath: paths.indexPath },
    ],
    nextStep: `Fill the empty sections in each file, then run: wiki forge plan ${project} "${featureName}" --validate`,
  };
}

function scaffoldFeatureBody(): string {
  return "## Outcome\n\n## Non-goals\n\n## Context\n";
}

function scaffoldPrdBody(): string {
  return "## Criteria\n\n## Acceptance\n";
}

function scaffoldSliceBody(): string {
  return "## Plan\n\n## Test plan\n";
}

function scaffoldWriteMetadata() {
  return {
    written_by: "wiki-cli",
    write_intent: "forge-scaffold",
    write_command: "wiki forge plan --scaffold",
  };
}

import { existsSync, readFileSync } from "node:fs";
import { readdir } from "node:fs/promises";
import matter from "gray-matter";
import { VAULT_ROOT } from "../../constants";
import {
  absoluteVaultPath,
  forgeArtifactDirectory,
  forgeArtifactSlug,
} from "./forge-artifacts";

export type ValidationFileResult = {
  readonly path: string;
  readonly valid: boolean;
  readonly missingSections: string[];
};

export type ValidationResult = {
  readonly status: "valid" | "incomplete";
  readonly files: ValidationFileResult[];
};

const REQUIRED_SECTIONS: Record<string, readonly string[]> = {
  "forge-feature": ["## Outcome", "## Non-goals", "## Context"],
  "forge-prd": ["## Criteria", "## Acceptance"],
  "forge-slice": ["## Plan", "## Test plan"],
};

export async function validatePlanningArtifacts(input: {
  readonly project: string;
  readonly featureName: string;
  readonly vaultRoot?: string;
}): Promise<ValidationResult> {
  const vaultRoot = input.vaultRoot ?? VAULT_ROOT;
  const project = input.project;
  const slug = forgeArtifactSlug(input.featureName);

  // Find the feature file by slug
  const featureDir = absoluteVaultPath(vaultRoot, forgeArtifactDirectory(project, "feature"));
  const featurePath = await findFileBySlug(featureDir, slug);
  if (!featurePath) {
    return { status: "incomplete", files: [{ path: "(feature not found)", valid: false, missingSections: ["## Outcome", "## Non-goals", "## Context"] }] };
  }

  const featureDoc = matter(readFileSync(featurePath, "utf8"));
  const featureId: string = featureDoc.data.feature_id;

  // Find PRD and slice by parent_feature
  const prdDir = absoluteVaultPath(vaultRoot, forgeArtifactDirectory(project, "prd"));
  const prdPaths = await findFilesByFrontmatter(prdDir, "parent_feature", featureId);

  const sliceDir = absoluteVaultPath(vaultRoot, forgeArtifactDirectory(project, "slice"));
  const slicePaths = await findSlicesByFrontmatter(sliceDir, "parent_feature", featureId);

  const files: ValidationFileResult[] = [];

  files.push(validateFile(featurePath, "forge-feature"));
  for (const p of prdPaths) files.push(validateFile(p, "forge-prd"));
  for (const p of slicePaths) files.push(validateFile(p, "forge-slice"));

  const status = files.every((f) => f.valid) ? "valid" : "incomplete";
  return { status, files };
}

function validateFile(filePath: string, type: string): ValidationFileResult {
  const raw = readFileSync(filePath, "utf8");
  const doc = matter(raw);
  const content = doc.content;
  const required = REQUIRED_SECTIONS[type] ?? [];
  const missing: string[] = [];

  for (const heading of required) {
    if (!hasSectionContent(content, heading)) {
      missing.push(heading);
    }
  }

  return { path: filePath, valid: missing.length === 0, missingSections: missing };
}

function hasSectionContent(content: string, heading: string): boolean {
  const headingIndex = content.indexOf(heading);
  if (headingIndex < 0) return false;

  const afterHeading = content.slice(headingIndex + heading.length);
  // Find content between this heading and the next ## heading (or EOF)
  const nextHeadingMatch = afterHeading.match(/\n## /);
  const sectionBody = nextHeadingMatch
    ? afterHeading.slice(0, nextHeadingMatch.index)
    : afterHeading;

  return sectionBody.trim().length > 0;
}

async function findFileBySlug(dir: string, slug: string): Promise<string | null> {
  if (!existsSync(dir)) return null;
  const entries = await readdir(dir);
  for (const entry of entries) {
    if (entry.endsWith(`-${slug}.md`)) {
      return `${dir}/${entry}`;
    }
  }
  return null;
}

async function findFilesByFrontmatter(dir: string, key: string, value: string): Promise<string[]> {
  if (!existsSync(dir)) return [];
  const entries = await readdir(dir);
  const results: string[] = [];
  for (const entry of entries) {
    if (!entry.endsWith(".md")) continue;
    const filePath = `${dir}/${entry}`;
    const doc = matter(readFileSync(filePath, "utf8"));
    if (doc.data[key] === value) results.push(filePath);
  }
  return results;
}

async function findSlicesByFrontmatter(dir: string, key: string, value: string): Promise<string[]> {
  if (!existsSync(dir)) return [];
  const entries = await readdir(dir, { withFileTypes: true });
  const results: string[] = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const indexPath = `${dir}/${entry.name}/index.md`;
    if (!existsSync(indexPath)) continue;
    const doc = matter(readFileSync(indexPath, "utf8"));
    if (doc.data[key] === value) results.push(indexPath);
  }
  return results;
}

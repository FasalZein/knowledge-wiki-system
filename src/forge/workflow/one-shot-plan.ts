import { readFileSync } from "node:fs";

export type OneShotPrd = {
  readonly name: string;
  readonly slices: readonly string[];
};

export type OneShotPlan = {
  readonly response: string;
  readonly prds: readonly OneShotPrd[];
};

export function readOneShotPlan(args: readonly string[]): OneShotPlan | null {
  const response = readFlagOrFile(args, "--answer", "--file");
  if (response === undefined || !args.includes("--file")) return null;
  return { response, prds: parseOneShotPrds(response) };
}

function parseOneShotPrds(markdown: string): readonly OneShotPrd[] {
  const prds: { name: string; slices: string[] }[] = [];
  let currentPrd: { name: string; slices: string[] } | null = null;
  let inSlices = false;
  for (const line of markdown.split(/\r?\n/u)) {
    const prdMatch = line.match(/^##\s+PRD:\s+(.+)$/u);
    if (prdMatch) {
      currentPrd = { name: prdMatch[1].trim(), slices: [] };
      prds.push(currentPrd);
      inSlices = false;
      continue;
    }
    if (/^##\s+Slices\b/u.test(line)) {
      inSlices = true;
      continue;
    }
    if (/^##\s+/u.test(line)) inSlices = false;
    const sliceMatch = line.match(/^[-*]\s+(.+)$/u);
    if (currentPrd && inSlices && sliceMatch) currentPrd.slices.push(sliceMatch[1].trim());
  }
  if (prds.length === 0) throw new Error("one-shot plan requires at least one '## PRD: <name>' heading");
  for (const prd of prds) {
    if (prd.slices.length === 0) throw new Error(`one-shot plan PRD '${prd.name}' requires at least one slice under '## Slices'`);
  }
  return prds;
}

function readFlagOrFile(args: readonly string[], valueFlag: string, fileFlag: string): string | undefined {
  const inline = readFlagValue(args, valueFlag);
  const filePath = readFlagValue(args, fileFlag);
  if (inline !== undefined && filePath !== undefined) throw new Error(`use either ${valueFlag} or ${fileFlag}, not both`);
  if (filePath !== undefined) return readFileSync(filePath, "utf8");
  return inline;
}

function readFlagValue(args: readonly string[], flag: string): string | undefined {
  const index = args.indexOf(flag);
  return index >= 0 ? args[index + 1] : undefined;
}

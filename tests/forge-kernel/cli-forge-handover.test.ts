import { afterEach, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { cleanupTempPaths, initVault, runWiki, tempDir } from "../test-helpers";
import { resolveWikiCommand } from "../../src/wiki";

afterEach(() => cleanupTempPaths());

function createVault() {
  const vault = tempDir("wiki-handover-vault");
  initVault(vault);
  return vault;
}

function writeReadySlice(vault: string) {
  const sliceDir = join(vault, "projects", "demo", "forge", "slices", "DEMO-001");
  mkdirSync(sliceDir, { recursive: true });
  writeFileSync(join(sliceDir, "index.md"), `---\ntitle: DEMO-001 Ready slice\ntype: forge-slice\nproject: demo\ntask_id: DEMO-001\nparent_feature: FEAT-001\nparent_prd: PRD-001\nstatus: ready\n---\n# DEMO-001\n`, "utf8");
}

describe("Forge typed handover command", () => {
  test("top-level handover routes to Forge typed handover instead of removed session handover", () => {
    expect(resolveWikiCommand(["handover", "demo"]).command).toBe("handover");
    expect(resolveWikiCommand(["agent-handover", "demo"]).command).toBe("handover");
  });

  test("auto-discovers the common handover context without flag choreography", () => {
    const vault = createVault();
    writeReadySlice(vault);

    const result = runWiki(["handover", "demo", "--repo", ".", "--json"], { vault });

    expect(result.exitCode).toBe(0);
    const payload = result.json();
    expect(payload).toMatchObject({
      status: "written",
      project: "demo",
      handover: {
        kind: "handover",
        relatedFeatures: ["FEAT-001"],
        relatedPrds: ["PRD-001"],
        relatedSlices: ["DEMO-001"],
        nextAction: "start-ready-slice",
      },
    });
    expect(payload.path).toMatch(/^projects\/demo\/forge\/handovers\/\d{4}-\d{2}-\d{2}\.md$/);
    expect(payload.nextSessionPrompt).toContain("wiki checkpoint demo --repo");
    expect(payload.nextSessionPrompt).toContain("wiki forge next demo --repo");
    expect(payload.nextSessionPrompt).toContain("wiki forge start demo DEMO-001");
    expect(payload.handoff.instruction).toContain("Return this prompt to the user verbatim");
  });

  test("writes durable forge handover and returns user-facing next-session prompt", () => {
    const vault = createVault();
    const result = runWiki([
      "handover",
      "demo",
      "--session",
      "2026-04-28-demo",
      "--agent",
      "pi",
      "--feature",
      "FEAT-001",
      "--prd",
      "PRD-001",
      "--slice",
      "DEMO-001",
      "--summary",
      "Created Forge memory primitives.",
      "--next-action",
      "Implement the next Forge slice.",
      "--command",
      "wiki forge status demo DEMO-001 --repo . --json",
      "--command",
      "bun test tests/demo.test.ts --timeout 1000",
      "--prompt",
      "Continue Forge without fallback.",
      "--json",
    ], { vault });

    expect(result.exitCode).toBe(0);
    const payload = result.json();
    expect(payload).toMatchObject({
      status: "written",
      project: "demo",
      path: "projects/demo/forge/handovers/2026-04-28-demo.md",
      handover: {
        kind: "handover",
        relatedFeatures: ["FEAT-001"],
        relatedPrds: ["PRD-001"],
        relatedSlices: ["DEMO-001"],
        copyPastePrompt: "Continue Forge without fallback.",
        runbookCommands: [
          "wiki forge status demo DEMO-001 --repo . --json",
          "bun test tests/demo.test.ts --timeout 1000",
        ],
      },
    });
    expect(payload.handoff).toMatchObject({
      requiresUserCopyPaste: true,
      label: "Copy/paste prompt for the next agent session",
      prompt: payload.nextSessionPrompt,
    });
    expect(payload.handoff.instruction).toContain("Return this prompt to the user verbatim");
    expect(payload.nextSessionPrompt).toContain("projects/demo/forge/handovers/2026-04-28-demo.md");
    expect(payload.nextSessionPrompt).toContain("Do not reconstruct the prior conversation");
    expect(payload.nextSessionPrompt).not.toContain("Session summary:");
    expect(payload.nextSessionPrompt).toContain("Operator intent:\nContinue Forge without fallback.");
    expect(payload.nextSessionPrompt).toContain("Then run the handover runbook commands in order:");
    expect(payload.nextSessionPrompt).toContain("bun test tests/demo.test.ts --timeout 1000");

    const handoverPath = join(vault, "projects", "demo", "forge", "handovers", "2026-04-28-demo.md");
    expect(existsSync(handoverPath)).toBe(true);
    const markdown = readFileSync(handoverPath, "utf8");
    expect(markdown).toContain("type: forge-handover");
    expect(markdown).toContain("related_features:");
    expect(markdown).toContain('operator_intent: "Continue Forge without fallback."');
    expect(markdown).toContain("## Resume contract");
    expect(markdown).toContain("Do not reconstruct the prior conversation");
    expect(markdown).toContain("## Minimal refresh");
    expect(markdown).toContain("wiki checkpoint demo --repo . --base");
    expect(markdown).toContain("wiki forge next demo --repo .");
    expect(markdown).toContain("wiki forge status demo DEMO-001 --repo . --json");
    expect(markdown).not.toContain("wiki query --bm25");
    expect(markdown).toContain("## Runbook commands");
    expect(markdown).toContain("- `wiki forge status demo DEMO-001 --repo . --json`");
    expect(markdown).toContain("- `bun test tests/demo.test.ts --timeout 1000`");
    expect(markdown).not.toContain("## Operator prompt");
    expect(markdown).not.toContain("\nContinue Forge without fallback.");
    expect(markdown).not.toContain("## Copy/paste prompt for next session");
    expect(markdown).not.toContain("Session summary:");
  });

  test("handover next-session prompt includes required skills block", () => {
    const vault = createVault();
    writeReadySlice(vault);
    const result = runWiki(["handover", "demo", "--repo", ".", "--json"], { vault });
    expect(result.exitCode).toBe(0);
    const prompt = result.json().nextSessionPrompt;
    expect(prompt).toContain("Required skills before changing files:");
    expect(prompt).toContain("/wiki for vault memory, freshness, handover, and retrieval");
    expect(prompt).toContain("/forge for tracked lifecycle, phase packets, evidence, review, and close");
    expect(prompt).toContain("/handover when ending/transferring the session");
  });
});

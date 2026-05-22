import { describe, expect, test } from "bun:test";
import { buildPhaseSkillPacket, renderPhaseSkillPacket } from "../../src/forge/workflow/phase-skill-packet";

describe("phase skill-chain packets", () => {
  test("research phase packet requires research and wiki skills", () => {
    const packet = buildPhaseSkillPacket("research", { project: "demo", featureName: "auth-patterns" });
    expect(packet.phase).toBe("research");
    expect(packet.requiredSkills).toEqual(["research", "wiki"]);
    expect(packet.nextCommands[0]).toContain("wiki research scaffold");
    expect(packet.artifactOwner).toBe("wiki");
  });

  test("plan packet enforces grill → prd → slices sequence", () => {
    const packet = buildPhaseSkillPacket("plan", { project: "wiki-forge", featureName: "Workflow packets" });

    expect(packet.kind).toBe("phase-skill-packet");
    expect(packet.phase).toBe("plan");
    expect(packet.workflowProfile).toBe("feature");
    expect(packet.requiredSkills).toEqual(["grill-with-docs", "write-a-prd", "prd-to-slices", "forge"]);
    expect(packet.artifactOwner).toBe("forge");
    expect(packet.allowedWrites).toEqual(expect.arrayContaining(["agent-authored plan-answer input files"]));
    expect(packet.forbiddenWrites).toEqual(expect.arrayContaining(["direct PRD markdown writes", "direct slice markdown writes"]));
    expect(packet.subagentPolicy).toMatchObject({ allowed: true, mode: "read-only" });
    expect(packet.requiredOutputs).toEqual(expect.arrayContaining(["resolved context and decisions (from /grill-with-docs)"]));
    expect(packet.forbiddenFallbacks).toEqual(expect.arrayContaining(["do not write a PRD without first grilling — load /grill-with-docs and resolve domain language"]));
    const rendered = renderPhaseSkillPacket(packet);
    expect(rendered).toContain("/grill-with-docs -> /write-a-prd -> /prd-to-slices -> /forge");
    expect(rendered).toContain("Next commands:");
  });

  test("implement packet requires TDD evidence gates", () => {
    const packet = buildPhaseSkillPacket("implement", { project: "wiki-forge", sliceId: "WIKI-FORGE-273" });

    expect(packet.phase).toBe("implement");
    expect(packet.workflowProfile).toBe("feature");
    expect(packet.requiredSkills).toEqual(["tdd", "forge"]);
    expect(packet.artifactOwner).toBe("forge");
    expect(packet.allowedWrites).toEqual(expect.arrayContaining(["source and test files for the active slice"]));
    expect(packet.forbiddenWrites).toEqual(expect.arrayContaining(["direct Forge evidence frontmatter edits", "mutating inactive slices"]));
    expect(packet.subagentPolicy).toMatchObject({ allowed: true, mode: "implementation-grants-only" });
    expect(packet.requiredOutputs).toEqual(["red TDD evidence", "green TDD evidence"]);
    expect(packet.nextCommands).toContain("wiki forge tdd cycle wiki-forge WIKI-FORGE-273 --test <path> --red-command \"<failing test command>\" --green-command \"<passing test command>\"");
  });

  test("verify packet requires targeted verification evidence", () => {
    const packet = buildPhaseSkillPacket("verify", { project: "wiki-forge", sliceId: "WIKI-FORGE-273" });

    expect(packet.phase).toBe("verify");
    expect(packet.requiredSkills).toEqual(["forge"]);
    expect(packet.requiredOutputs).toEqual(["targeted verification evidence"]);
    expect(packet.forbiddenFallbacks).toContain("do not skip targeted verification — passing tests alone are not enough");
    expect(packet.nextCommands).toContain("wiki forge evidence wiki-forge WIKI-FORGE-273 verify --command \"<targeted verification command>\"");
  });

  test("review packet requires approved review verdict", () => {
    const packet = buildPhaseSkillPacket("review", { project: "wiki-forge", sliceId: "WIKI-FORGE-273" });

    expect(packet.phase).toBe("review");
    expect(packet.requiredSkills).toEqual(["forge"]);
    expect(packet.requiredOutputs).toEqual(["review session with approved verdict from isolated reviewer"]);
    expect(packet.forbiddenFallbacks).toContain("do not self-review — implementation and review must never share a context window");
    expect(packet.subagentPolicy).toMatchObject({ allowed: true, mode: "review-evidence-only" });
  });

  test("close packet requires passing gates before close", () => {
    const packet = buildPhaseSkillPacket("close", { project: "wiki-forge", sliceId: "WIKI-FORGE-273" });

    expect(packet.phase).toBe("close");
    expect(packet.requiredSkills).toEqual(["forge"]);
    expect(packet.requiredOutputs).toEqual(["passing forge check", "closed slice"]);
    expect(packet.forbiddenFallbacks).toContain("do not close with failing gates");
  });

  test("improvement-review packet routes architecture and desloppify findings back into Forge", () => {
    const packet = buildPhaseSkillPacket("improvement-review", { project: "wiki-forge" });

    expect(packet.workflowProfile).toBe("standalone-engineering");
    expect(packet.requiredSkills).toEqual(["improve-codebase-architecture", "desloppify", "forge"]);
    expect(packet.artifactOwner).toBe("wiki");
    expect(packet.allowedWrites).toEqual(expect.arrayContaining(["Wiki architecture review notes", "Forge plan-answer inputs for accepted follow-up work"]));
    expect(packet.forbiddenWrites).toEqual(expect.arrayContaining(["scanner-driven source edits without accepted Forge follow-up"]));
    expect(packet.subagentPolicy).toMatchObject({ allowed: true, mode: "read-only" });
    expect(packet.requiredOutputs).toEqual(expect.arrayContaining(["architecture findings", "desloppify findings", "accepted Forge-tracked follow-up work"]));
    expect(packet.forbiddenFallbacks).toContain("do not apply broad cleanup outside Forge-tracked slices");
    expect(renderPhaseSkillPacket(packet)).toContain("/improve-codebase-architecture -> /desloppify -> /forge");
  });
});

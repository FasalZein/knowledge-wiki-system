import { afterEach, describe, expect, test } from "bun:test";
import { cleanupTempPaths, runWiki, tempDir } from "./test-helpers";

afterEach(() => {
  cleanupTempPaths();
});

describe("wiki help production command surface", () => {
  test("default help does not advertise removed status command", () => {
    const home = tempDir("wiki-help-home");
    const result = runWiki(["help"], { HOME: home, KNOWLEDGE_VAULT_ROOT: "" });

    expect(result.exitCode).toBe(0);
    expect(result.stdout.toString()).not.toContain("wiki status [project]");
  });

  test("full help does not advertise removed status command", () => {
    const home = tempDir("wiki-help-all-home");
    const result = runWiki(["help", "--all"], { HOME: home, KNOWLEDGE_VAULT_ROOT: "" });

    expect(result.exitCode).toBe(0);
    expect(result.stdout.toString()).not.toContain("wiki status [project]");
  });

  test("full help includes research and agent workflow commands", () => {
    const home = tempDir("wiki-help-research-home");
    const result = runWiki(["help", "--all"], { HOME: home, KNOWLEDGE_VAULT_ROOT: "" });
    const output = result.stdout.toString();

    expect(result.exitCode).toBe(0);
    expect(output).toContain("wiki research scaffold <topic>");
    expect(output).toContain("wiki research file <topic>");
    expect(output).toContain("wiki source ingest");
    expect(output).toContain("wiki forge next");
    expect(output).toContain("wiki forge run");
    expect(output).toContain("wiki forge plan");
  });

  test("--internal flag shows internal/automated commands", () => {
    const home = tempDir("wiki-help-internal-home");
    const result = runWiki(["help", "--internal"], { HOME: home, KNOWLEDGE_VAULT_ROOT: "" });
    const output = result.stdout.toString();

    expect(result.exitCode).toBe(0);
    expect(output).toContain("wiki forge start");
    expect(output).toContain("wiki forge check");
    expect(output).toContain("wiki forge close");
    expect(output).toContain("phase packets");
  });

  test("--all flag does not include internal/repair commands", () => {
    const home = tempDir("wiki-help-no-internal-home");
    const result = runWiki(["help", "--all"], { HOME: home, KNOWLEDGE_VAULT_ROOT: "" });
    const output = result.stdout.toString();

    expect(result.exitCode).toBe(0);
    expect(output).not.toContain("wiki forge start");
    expect(output).not.toContain("phase-packet-driven");
  });
});

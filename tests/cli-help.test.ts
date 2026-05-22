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

describe("per-command --help", () => {
  test("wiki forge next --help prints command help and exits 0", () => {
    const home = tempDir("wiki-help-forge-next");
    const result = runWiki(["forge", "next", "--help"], { HOME: home, KNOWLEDGE_VAULT_ROOT: "" });
    const output = result.stdout.toString();

    expect(result.exitCode).toBe(0);
    expect(output).toContain("wiki forge next <project>");
    expect(output).toContain("phase packet");
    expect(output).toContain("Example:");
  });

  test("wiki resume --help prints command help and exits 0", () => {
    const home = tempDir("wiki-help-resume");
    const result = runWiki(["resume", "--help"], { HOME: home, KNOWLEDGE_VAULT_ROOT: "" });
    const output = result.stdout.toString();

    expect(result.exitCode).toBe(0);
    expect(output).toContain("wiki resume <project>");
    expect(output).toContain("--repo <path>");
    expect(output).toContain("Example:");
  });

  test("wiki handover --help prints command help and exits 0", () => {
    const home = tempDir("wiki-help-handover");
    const result = runWiki(["handover", "--help"], { HOME: home, KNOWLEDGE_VAULT_ROOT: "" });
    const output = result.stdout.toString();

    expect(result.exitCode).toBe(0);
    expect(output).toContain("wiki handover <project>");
    expect(output).toContain("--summary <text>");
  });

  test("wiki ask --help prints command help and exits 0", () => {
    const home = tempDir("wiki-help-ask");
    const result = runWiki(["ask", "--help"], { HOME: home, KNOWLEDGE_VAULT_ROOT: "" });
    const output = result.stdout.toString();

    expect(result.exitCode).toBe(0);
    expect(output).toContain("wiki ask <project>");
    expect(output).toContain("semantic search");
  });

  test("wiki search --help prints command help and exits 0", () => {
    const home = tempDir("wiki-help-search");
    const result = runWiki(["search", "--help"], { HOME: home, KNOWLEDGE_VAULT_ROOT: "" });
    const output = result.stdout.toString();

    expect(result.exitCode).toBe(0);
    expect(output).toContain("wiki search");
    expect(output).toContain("--hybrid");
  });

  test("wiki forge plan --help prints command help and exits 0", () => {
    const home = tempDir("wiki-help-forge-plan");
    const result = runWiki(["forge", "plan", "--help"], { HOME: home, KNOWLEDGE_VAULT_ROOT: "" });
    const output = result.stdout.toString();

    expect(result.exitCode).toBe(0);
    expect(output).toContain("wiki forge plan <project>");
    expect(output).toContain("--scaffold");
  });

  test("wiki forge run --help prints command help and exits 0", () => {
    const home = tempDir("wiki-help-forge-run");
    const result = runWiki(["forge", "run", "--help"], { HOME: home, KNOWLEDGE_VAULT_ROOT: "" });
    const output = result.stdout.toString();

    expect(result.exitCode).toBe(0);
    expect(output).toContain("wiki forge run <project>");
    expect(output).toContain("--repo <path>");
  });
});

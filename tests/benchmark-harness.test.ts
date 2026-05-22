import { describe, expect, test } from "bun:test";
import { DEFAULT_CANDIDATE_LIMITS, parseCandidateLimitsArg } from "../scripts/qmd-bench";
import { DEFAULT_BENCH_COMMANDS, parseCommandList } from "../scripts/wiki-maintenance-bench";

describe("benchmark harness config", () => {
  test("uses the expected default candidate limits", () => {
    expect(DEFAULT_CANDIDATE_LIMITS).toEqual([8, 16, 40]);
  });

  test("parses and normalizes candidate limit args", () => {
    expect(parseCandidateLimitsArg("40,8,16,8")).toEqual([8, 16, 40]);
  });

  test("uses the expected maintenance benchmark commands", () => {
    expect(DEFAULT_BENCH_COMMANDS).toEqual(["update-index", "maintain", "discover", "doctor", "gate", "drift-check", "bind", "verify-page"]);
  });

  test("parses and normalizes maintenance benchmark commands", () => {
    expect(parseCommandList("gate,update-index,gate,bind")).toEqual(["gate", "update-index", "bind"]);
  });
});

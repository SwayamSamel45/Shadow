import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { personas } from "@/lib/personas";
import { playbookModules } from "@/lib/playbook";
import { runPlaywrightCrawler } from "@/lib/playwright-runner";
import { createRun, getRun } from "@/lib/run-store";
import type { RunProfile, StartRunRequest } from "@/lib/types";
import { shadowLabOracle, startShadowLab } from "./fixtures/shadow-lab";

let lab: Awaited<ReturnType<typeof startShadowLab>>;

beforeAll(async () => {
  lab = await startShadowLab();
}, 30_000);

afterAll(async () => {
  await lab.stop();
});

function buildRequest(profile: RunProfile, maxSteps: number): StartRunRequest {
  return {
    targetId: `target_${profile}`,
    baseUrl: lab.baseUrl,
    allowedDomains: ["127.0.0.1"],
    loginRecipeId: "login_none",
    authMode: "none",
    stagingConfirmed: true,
    authorizationConfirmed: true,
    mode: profile === "code-red-guarded" ? "code-red-guarded" : "guarded-adversarial",
    runProfile: profile,
    personas: personas.map((persona) => persona.id),
    playbookModules: playbookModules.map((playbookModule) => playbookModule.id),
    maxDurationMinutes: profile === "code-red-guarded" ? 4 : 2,
    maxSteps
  };
}

describe("Shadow Lab crawler benchmarks", () => {
  it("standard mode finds core seeded browser-visible failures", async () => {
    const request = buildRequest("standard", 80);
    const run = createRun(request, { execute: false });

    await runPlaywrightCrawler(run.id, request);

    const completedRun = getRun(run.id);
    expect(completedRun?.status).toBe("complete");
    expect(completedRun?.findings.some((finding) => finding.title.toLowerCase().includes("console"))).toBe(true);
    expect(completedRun?.findings.some((finding) => finding.title.toLowerCase().includes("server error"))).toBe(true);
    expect(completedRun?.findings.every((finding) => finding.evidence.length > 0)).toBe(true);
    expect(completedRun?.findings.every((finding) => finding.artifacts.some((artifact) => artifact.type === "screenshot"))).toBe(true);
  }, 90_000);

  it("code red runs all personas, all module probes, and aggregates Shadow Lab failures", async () => {
    const request = buildRequest("code-red-guarded", 180);
    const run = createRun(request, { execute: false });

    await runPlaywrightCrawler(run.id, request);

    const completedRun = getRun(run.id);
    expect(completedRun?.status).toBe("complete");
    expect(completedRun?.personaRuns.every((personaRun) => personaRun.stepsAttempted > 0)).toBe(true);

    const completedProbeKeys = new Set(
      completedRun?.probeExecutions
        .filter((probe) => probe.status === "complete" || probe.status === "failed")
        .map((probe) => `${probe.moduleId}:${probe.probeId}`) ?? []
    );
    for (const playbookModule of playbookModules) {
      for (const probe of playbookModule.probes) {
        expect(completedProbeKeys.has(`${playbookModule.id}:${probe.id}`)).toBe(true);
      }
    }

    const matchedOracleEntries = shadowLabOracle.filter((entry) =>
      completedRun?.findings.some((finding) => finding.title.toLowerCase().includes(entry.titleIncludes.toLowerCase()))
    );
    expect(matchedOracleEntries.length / shadowLabOracle.length).toBeGreaterThanOrEqual(0.9);

    const serverFindings = completedRun?.findings.filter((finding) => finding.title.toLowerCase().includes("server error")) ?? [];
    expect(serverFindings.length).toBeLessThanOrEqual(2);
    expect(serverFindings.some((finding) => (finding.occurrences?.length ?? 0) > 1)).toBe(true);
    expect(completedRun?.findings.every((finding) => finding.primarySnapshotId || finding.evidenceRefs?.some((ref) => ref.kind === "screenshot"))).toBe(true);
  }, 150_000);
});

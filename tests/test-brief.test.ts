import { describe, expect, it } from "vitest";
import { personas } from "@/lib/personas";
import { playbookModules } from "@/lib/playbook";
import { createRun } from "@/lib/run-store";
import { buildTestBrief, focusAreaCatalog } from "@/lib/test-brief";
import type { StartRunRequest } from "@/lib/types";

describe("personalized test briefs", () => {
  it("maps login and pricing instructions into deterministic strategy boosts", () => {
    const brief = buildTestBrief({
      productDescription: "A SaaS product with public pricing and authenticated workspace access.",
      customInstructions: "Test the entire website, but focus more on the login page and pricing page."
    });

    expect(brief?.generatedStrategy?.fullSiteCoverage).toBe(true);
    expect(brief?.focusAreas.map((focusArea) => focusArea.id)).toEqual(expect.arrayContaining(["login-auth", "pricing"]));
    expect(brief?.generatedStrategy?.boostedModules).toEqual(expect.arrayContaining(["auth-access", "payments-checkout", "forms-validation", "navigation-routing"]));
    expect(brief?.generatedStrategy?.preferredRoutePatterns).toEqual(expect.arrayContaining(["login", "pricing"]));
  });

  it("treats avoid instructions as route deprioritization hints", () => {
    const brief = buildTestBrief({
      customInstructions: "Test the whole website and avoid checkout for now."
    });

    expect(brief?.generatedStrategy?.fullSiteCoverage).toBe(true);
    expect(brief?.avoidAreas).toContain("Checkout");
    expect(brief?.generatedStrategy?.excludedRoutePatterns).toEqual(expect.arrayContaining(["Checkout", "cart", "payment"]));
  });

  it("adds focused missions without removing all-persona Code Red coverage", () => {
    const focusAreas = focusAreaCatalog.filter((focusArea) => focusArea.id === "login-auth" || focusArea.id === "pricing");
    const request: StartRunRequest = {
      targetId: "target_brief_test",
      baseUrl: "http://127.0.0.1:4055",
      allowedDomains: ["127.0.0.1"],
      loginRecipeId: "login_none",
      authMode: "none",
      stagingConfirmed: true,
      authorizationConfirmed: true,
      mode: "code-red-guarded",
      runProfile: "code-red-guarded",
      personas: personas.map((persona) => persona.id),
      playbookModules: playbookModules.map((module) => module.id),
      maxDurationMinutes: 2,
      maxSteps: 120,
      testBrief: buildTestBrief({
        focusAreas,
        customInstructions: "Test everything, with extra pressure on login and pricing."
      })
    };

    const run = createRun(request, { execute: false });
    const missionPersonas = new Set(run.personaMissions.map((mission) => mission.personaId));

    expect(run.testBrief?.focusAreas.map((focusArea) => focusArea.id)).toEqual(expect.arrayContaining(["login-auth", "pricing"]));
    expect(run.personaMissions.some((mission) => mission.focusAreaId === "login-auth")).toBe(true);
    expect(run.personaMissions.some((mission) => mission.focusAreaId === "pricing")).toBe(true);
    expect(personas.every((persona) => missionPersonas.has(persona.id))).toBe(true);
  });
});

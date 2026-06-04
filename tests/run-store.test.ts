import { describe, expect, it } from "vitest";
import { createRun, getRun } from "@/lib/run-store";

describe("run store", () => {
  it("creates a real run record without starting the backend when requested", () => {
    const run = createRun(
      {
        targetId: "target_test",
        baseUrl: "https://staging.example.com",
        allowedDomains: ["staging.example.com"],
        loginRecipeId: "login_none",
        authMode: "none",
        stagingConfirmed: true,
        authorizationConfirmed: true,
        mode: "guarded-adversarial",
        personas: ["confused-user", "guarded-malicious-actor"],
        playbookModules: ["auth-access", "rate-limits-apis"],
        maxDurationMinutes: 10,
        maxSteps: 100
      },
      {
        execute: false
      }
    );

    expect(run.status).toBe("queued");
    expect(run.playbook.modules.map((module) => module.id)).toEqual(["auth-access", "rate-limits-apis"]);
    expect(run.personas.map((persona) => persona.id)).toEqual(["confused-user", "guarded-malicious-actor"]);
    expect(getRun(run.id)?.target.baseUrl).toBe("https://staging.example.com");
  });
});

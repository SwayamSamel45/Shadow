import { describe, expect, it } from "vitest";
import { isDestructiveAction, isUrlAllowed, redactSecrets, validateStartRunRequest } from "@/lib/safety";

describe("safety guardrails", () => {
  it("allows target URLs only when they match configured domains", () => {
    expect(isUrlAllowed("https://checkout.staging.example.com/pay", ["staging.example.com"])).toBe(true);
    expect(isUrlAllowed("https://evil.example.net/pay", ["staging.example.com"])).toBe(false);
  });

  it("redacts configured secrets from evidence text", () => {
    expect(redactSecrets("token=secret-123 and password=hunter2", ["secret-123", "hunter2"])).toBe(
      "token=[REDACTED] and password=[REDACTED]"
    );
  });

  it("blocks destructive action descriptions", () => {
    expect(isDestructiveAction("delete account from settings")).toBe(true);
    expect(isDestructiveAction("refresh checkout and go back")).toBe(false);
  });

  it("validates V1 guarded adversarial run requests", () => {
    const result = validateStartRunRequest({
      targetId: "target_1",
      baseUrl: "https://staging.example.com",
      allowedDomains: ["staging.example.com"],
      loginRecipeId: "login_1",
      authMode: "none",
      stagingConfirmed: true,
      authorizationConfirmed: true,
      mode: "guarded-adversarial",
      personas: ["confused-user"],
      playbookModules: ["auth-access"],
      maxDurationMinutes: 20,
      maxSteps: 300
    });

    expect(result.ok).toBe(true);
  });

  it("allows localhost targets for local smoke runs", () => {
    const result = validateStartRunRequest({
      targetId: "target_1",
      baseUrl: "http://localhost:3000",
      allowedDomains: ["localhost"],
      loginRecipeId: "login_1",
      authMode: "none",
      stagingConfirmed: true,
      authorizationConfirmed: true,
      mode: "guarded-adversarial",
      personas: ["confused-user"],
      playbookModules: ["auth-access"],
      maxDurationMinutes: 5,
      maxSteps: 50
    });

    expect(result.ok).toBe(true);
  });

  it("requires staging and authorization confirmation", () => {
    const result = validateStartRunRequest({
      targetId: "target_1",
      baseUrl: "https://staging.example.com",
      allowedDomains: ["staging.example.com"],
      loginRecipeId: "login_1",
      authMode: "none",
      mode: "guarded-adversarial",
      personas: ["confused-user"],
      playbookModules: ["auth-access"],
      maxDurationMinutes: 20,
      maxSteps: 300
    });

    expect(result.ok).toBe(false);
    expect(result.errors).toContain("Staging or preview environment confirmation is required.");
    expect(result.errors).toContain("Target authorization confirmation is required.");
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
import { interpretBrief, sanitizeBriefInterpretation } from "@/lib/brief-interpreter";
import { POST } from "@/app/api/briefs/interpret/route";

describe("Groq brief interpreter", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("uses deterministic fallback when GROQ_API_KEY is missing", async () => {
    vi.stubEnv("GROQ_API_KEY", "");

    const result = await interpretBrief({
      customInstructions: "Test the entire website but focus on login and pricing."
    });

    expect(result.status).toBe("fallback");
    expect(result.fallbackUsed).toBe(true);
    expect(result.interpretedBrief?.focusAreas.map((focusArea) => focusArea.id)).toEqual(expect.arrayContaining(["login-auth", "pricing"]));
  });

  it("returns clarification questions for vague briefs", async () => {
    const result = await interpretBrief({
      customInstructions: "Test it"
    });

    expect(result.status).toBe("needs_clarification");
    expect(result.clarifyingQuestions.length).toBeGreaterThan(0);
  });

  it("clamps model output to known modules, personas, focus areas, and route hints", () => {
    const result = sanitizeBriefInterpretation(
      {
        status: "ready",
        productDescription: "A SaaS app",
        userGoal: "Focus login",
        focusAreas: [
          {
            id: "login-auth",
            label: "Login/Auth",
            routeHints: ["https://evil.example/admin", "/login", "bad route !"],
            moduleBoosts: ["auth-access", "unknown-module"],
            personaBoosts: ["confused-user", "unknown-persona"],
            intensity: "high"
          },
          {
            id: "made-up",
            label: "Made Up",
            routeHints: ["made-up"],
            moduleBoosts: ["unknown-module"],
            personaBoosts: ["unknown-persona"],
            intensity: "extreme"
          }
        ],
        avoidAreas: ["production payments"],
        priorityRoutes: ["https://not-allowed.example/pricing", "/pricing"],
        riskConcerns: ["duplicate submits"],
        customInstructions: "Do not disable safety.",
        clarifyingQuestions: [],
        confidence: 0.91,
        reasoningSummary: "Login was prioritized."
      },
      {}
    );

    expect(result.status).toBe("ready");
    expect(result.fallbackUsed).toBe(false);
    expect(result.interpretedBrief?.focusAreas.map((focusArea) => focusArea.id)).toContain("login-auth");
    expect(result.interpretedBrief?.focusAreas.map((focusArea) => focusArea.id)).not.toContain("made-up");
    expect(result.interpretedBrief?.focusAreas[0].moduleBoosts).toContain("auth-access");
    expect(result.interpretedBrief?.focusAreas[0].moduleBoosts).not.toContain("unknown-module");
    expect(result.interpretedBrief?.focusAreas[0].personaBoosts).toContain("confused-user");
    expect(result.interpretedBrief?.focusAreas[0].personaBoosts).not.toContain("unknown-persona");
    expect(result.interpretedBrief?.priorityRoutes).toEqual(expect.arrayContaining(["/pricing"]));
    expect(result.interpretedBrief?.priorityRoutes.some((route) => route.includes("not-allowed.example"))).toBe(false);
  });

  it("falls back cleanly on malformed model output", () => {
    const result = sanitizeBriefInterpretation({ bad: true }, { customInstructions: "Focus on checkout." });

    expect(result.status).toBe("fallback");
    expect(result.fallbackUsed).toBe(true);
    expect(result.interpretedBrief?.focusAreas.map((focusArea) => focusArea.id)).toContain("checkout");
  });

  it("API route returns an interpretation payload", async () => {
    vi.stubEnv("GROQ_API_KEY", "");
    const request = new Request("http://localhost/api/briefs/interpret", {
      method: "POST",
      body: JSON.stringify({
        customInstructions: "Test the whole site and focus on APIs."
      })
    });

    const response = await POST(request);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.result.interpretedBrief.focusAreas.map((focusArea: { id: string }) => focusArea.id)).toContain("apis");
  });
});

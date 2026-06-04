import { describe, expect, it } from "vitest";
import { playbookModules, v1Playbook } from "@/lib/playbook";

describe("V1 attack playbook", () => {
  it("includes the required V1 modules", () => {
    expect(playbookModules.map((module) => module.id)).toEqual([
      "auth-access",
      "payments-checkout",
      "referrals-incentives",
      "rate-limits-apis",
      "confused-user-flows",
      "data-encoding"
    ]);
  });

  it("keeps safety notes attached to every probe", () => {
    for (const playbookModule of v1Playbook.modules) {
      expect(playbookModule.probes.length).toBeGreaterThan(0);
      for (const probe of playbookModule.probes) {
        expect(probe.safetyNotes.length).toBeGreaterThan(0);
        expect(probe.expectedEvidence.length).toBeGreaterThan(0);
      }
    }
  });
});

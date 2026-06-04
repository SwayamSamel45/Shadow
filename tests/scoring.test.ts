import { describe, expect, it } from "vitest";
import { dedupeFindings, sortFindings, summarizeSeverity } from "@/lib/scoring";
import type { Finding } from "@/lib/types";

const baseFinding: Finding = {
  id: "finding_1",
  title: "Issue",
  severity: "medium",
  confidence: "likely",
  affectedFlow: "Checkout",
  moduleId: "payments-checkout",
  personaId: "impatient-power-user",
  impact: "Impact",
  reproSteps: ["Step"],
  evidence: ["Evidence"],
  artifacts: [],
  tags: [],
  dedupeKey: "same",
  suggestedFix: "Fix"
};

describe("finding scoring", () => {
  it("sorts higher severity and confidence first", () => {
    const findings = sortFindings([
      baseFinding,
      { ...baseFinding, id: "finding_2", severity: "critical", confidence: "confirmed", dedupeKey: "different" }
    ]);

    expect(findings[0].id).toBe("finding_2");
  });

  it("dedupes by keeping the strongest finding for a dedupe key", () => {
    const deduped = dedupeFindings([
      baseFinding,
      { ...baseFinding, id: "finding_2", severity: "high", confidence: "confirmed" }
    ]);

    expect(deduped).toHaveLength(1);
    expect(deduped[0].id).toBe("finding_2");
  });

  it("summarizes severity counts", () => {
    expect(summarizeSeverity([baseFinding, { ...baseFinding, id: "finding_2", severity: "critical" }])).toEqual({
      critical: 1,
      high: 0,
      medium: 1,
      low: 0
    });
  });
});

import type { Confidence, Finding, PlaybookModuleId, Severity, SeveritySummary } from "./types";
import { getPlaybookModule } from "./playbook";

const severityRank: Record<Severity, number> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1
};

const confidenceWeight: Record<Confidence, number> = {
  confirmed: 3,
  likely: 2,
  "needs-review": 1
};

export function calculateFindingScore(finding: Pick<Finding, "severity" | "confidence" | "moduleId">) {
  const moduleWeight = getPlaybookModule(finding.moduleId as PlaybookModuleId)?.severityWeight ?? 1;
  return severityRank[finding.severity] * 100 + confidenceWeight[finding.confidence] * 10 + moduleWeight;
}

export function sortFindings(findings: Finding[]) {
  return [...findings].sort((a, b) => calculateFindingScore(b) - calculateFindingScore(a));
}

export function summarizeSeverity(findings: Finding[]): SeveritySummary {
  return findings.reduce<SeveritySummary>(
    (summary, finding) => {
      summary[finding.severity] += 1;
      return summary;
    },
    {
      critical: 0,
      high: 0,
      medium: 0,
      low: 0
    }
  );
}

export function dedupeFindings(findings: Finding[]) {
  const seen = new Map<string, Finding>();

  for (const finding of findings) {
    const existing = seen.get(finding.dedupeKey);
    if (!existing || calculateFindingScore(finding) > calculateFindingScore(existing)) {
      seen.set(finding.dedupeKey, finding);
    }
  }

  return sortFindings([...seen.values()]);
}

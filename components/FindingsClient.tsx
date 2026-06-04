"use client";

import Link from "next/link";
import { AlertTriangle, ArrowRight, Filter, ShieldCheck } from "lucide-react";
import { AppHeader } from "./AppHeader";
import { useRunStream } from "./useRunStream";
import { getPersonaName } from "@/lib/personas";
import type { Finding, Severity } from "@/lib/types";

const severityLabels: Record<Severity, string> = {
  critical: "Critical",
  high: "High",
  medium: "Medium",
  low: "Low"
};

export function FindingsClient({ runId }: { runId: string }) {
  const { run, error } = useRunStream(runId);

  if (error) {
    return (
      <main className="app-shell">
        <AppHeader backHref="/" eyebrow="Findings" />
        <section className="empty-state">
          <AlertTriangle size={24} />
          <h2>Run not found</h2>
          <p>{error}</p>
        </section>
      </main>
    );
  }

  if (!run) {
    return (
      <main className="app-shell">
        <AppHeader backHref="/" eyebrow="Findings" runStatus="loading" />
      </main>
    );
  }

  return (
    <main className="app-shell findings-page">
      <AppHeader backHref={`/runs/${run.id}/live`} eyebrow={run.target.baseUrl} runStatus={`${run.findings.length} findings`} />

      <section className="findings-hero" aria-labelledby="findings-title">
        <p className="eyebrow">
          <ShieldCheck size={16} />
          Breakage inbox
        </p>
        <h2 id="findings-title">Prioritized findings from the live browser run.</h2>
        <p>Only confirmed browser-visible signals appear here. Deeper persona findings will land in this same inbox.</p>
      </section>

      <section className="findings-layout">
        <aside className="findings-summary" aria-label="Severity summary">
          <h3>
            <Filter size={18} />
            Severity
          </h3>
          {Object.entries(run.severitySummary).map(([severity, count]) => (
            <div className="summary-row" key={severity}>
              <span>{severityLabels[severity as Severity]}</span>
              <strong>{count}</strong>
            </div>
          ))}
        </aside>

        <div className="finding-stack">
          {run.findings.length === 0 ? (
            <div className="empty-state inline">
              <h3>No findings yet</h3>
              <p>The run is still collecting browser signals, or this target did not produce smoke-run findings.</p>
            </div>
          ) : (
            run.findings.map((finding) => <FindingRow finding={finding} key={finding.id} runId={run.id} />)
          )}
        </div>
      </section>
    </main>
  );
}

function FindingRow({ finding, runId }: { finding: Finding; runId: string }) {
  return (
    <Link className="finding-row" href={`/runs/${runId}/findings/${finding.id}`}>
      <span className={`severity ${finding.severity}`}>{severityLabels[finding.severity]}</span>
      <div>
        <h3>{finding.title}</h3>
        <p>{finding.impact}</p>
        <span className="finding-meta">
          {getPersonaName(finding.personaId)} / {finding.affectedFlow} / {finding.confidence}
        </span>
      </div>
      <ArrowRight size={18} />
    </Link>
  );
}

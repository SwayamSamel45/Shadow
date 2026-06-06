"use client";

import Link from "next/link";
import { useState } from "react";
import { AlertTriangle, ArrowRight, Filter, MessageSquareText, ShieldCheck } from "lucide-react";
import { AppHeader } from "./AppHeader";
import { useRunStream } from "./useRunStream";
import { getPersonaName } from "@/lib/personas";
import { getPlaybookModule } from "@/lib/playbook";
import { getFocusAreaLabel } from "@/lib/test-brief";
import type { Finding, Run, Severity } from "@/lib/types";

const severityLabels: Record<Severity, string> = {
  critical: "Critical",
  high: "High",
  medium: "Medium",
  low: "Low"
};

export function FindingsClient({ runId }: { runId: string }) {
  const { run, error } = useRunStream(runId);
  const [focusFilter, setFocusFilter] = useState<"all" | "prioritized" | "outside">("all");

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

  const filteredFindings = run.findings.filter((finding) => {
    const isPrioritized = Boolean(finding.focusAreaIds?.length);
    if (focusFilter === "prioritized") {
      return isPrioritized;
    }
    if (focusFilter === "outside") {
      return !isPrioritized;
    }
    return true;
  });

  return (
    <main className="app-shell findings-page">
      <AppHeader backHref={`/runs/${run.id}/live`} eyebrow={run.target.baseUrl} runStatus={`${run.findings.length} findings`} />

      <section className="findings-hero" aria-labelledby="findings-title">
        <p className="eyebrow">
          <ShieldCheck size={16} />
          Breakage inbox
        </p>
        <h2 id="findings-title">Prioritized findings from the live browser run.</h2>
        <p>Confirmed browser signals are grouped by root cause, with occurrences, exact evidence, and persona coverage preserved.</p>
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
          <div className="summary-row">
            <span>Occurrences</span>
            <strong>{run.findings.reduce((total, finding) => total + (finding.occurrences?.length ?? 1), 0)}</strong>
          </div>
          <div className="summary-row">
            <span>Personas</span>
            <strong>{run.personaRuns.filter((personaRun) => personaRun.stepsAttempted > 0).length}</strong>
          </div>
          {run.testBrief ? (
            <div className="summary-row">
              <span>Brief areas</span>
              <strong>{run.testBrief.focusAreas.length}</strong>
            </div>
          ) : null}
        </aside>

        <div className="finding-stack">
          {run.testBrief ? (
            <div className="finding-filter-bar">
              <span>
                <MessageSquareText size={15} />
                Brief filter
              </span>
              {(["all", "prioritized", "outside"] as const).map((filter) => (
                <button className={focusFilter === filter ? "selected" : ""} key={filter} type="button" onClick={() => setFocusFilter(filter)}>
                  {filter === "all" ? "All findings" : filter === "prioritized" ? "User-prioritized" : "Outside focus"}
                </button>
              ))}
            </div>
          ) : null}
          {filteredFindings.length === 0 ? (
            <div className="empty-state inline">
              <h3>No findings yet</h3>
              <p>The run is still collecting browser signals, or this filter does not match any grouped findings yet.</p>
            </div>
          ) : (
            filteredFindings.map((finding) => <FindingRow finding={finding} key={finding.id} run={run} />)
          )}
        </div>
      </section>
    </main>
  );
}

function FindingRow({ finding, run }: { finding: Finding; run: Run }) {
  const occurrences = finding.occurrences?.length ?? 1;
  const affectedUrls = finding.affectedUrls?.length ?? 1;
  const personas = finding.involvedPersonas ?? [finding.personaId];
  const modules = finding.involvedModules ?? [finding.moduleId];
  return (
    <Link className="finding-row" href={`/runs/${run.id}/findings/${finding.id}`}>
      <span className={`severity ${finding.severity}`}>{severityLabels[finding.severity]}</span>
      <div>
        <h3>{finding.title}</h3>
        <p>{finding.impact}</p>
        <span className="finding-meta">
          {occurrences} occurrence{occurrences === 1 ? "" : "s"} / {affectedUrls} URL{affectedUrls === 1 ? "" : "s"} / {finding.confidence}
        </span>
        <span className="finding-chip-row">
          {modules.slice(0, 3).map((moduleId) => (
            <em key={moduleId}>{getPlaybookModule(moduleId)?.shortName ?? moduleId}</em>
          ))}
          {personas.slice(0, 3).map((personaId) => (
            <em key={personaId}>{getPersonaName(personaId)}</em>
          ))}
          {finding.focusAreaIds?.slice(0, 2).map((focusAreaId) => (
            <em className="focus-chip" key={focusAreaId}>
              {getFocusAreaLabel(run.testBrief, focusAreaId) ?? focusAreaId}
            </em>
          ))}
        </span>
      </div>
      <ArrowRight size={18} />
    </Link>
  );
}

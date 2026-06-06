"use client";

import Link from "next/link";
import Image from "next/image";
import { AlertTriangle, ArrowLeft, ExternalLink, FileArchive, Image as ImageIcon, Layers3, MessageSquareText, TerminalSquare } from "lucide-react";
import { AppHeader } from "./AppHeader";
import { useRunStream } from "./useRunStream";
import { getPersonaName } from "@/lib/personas";
import { getPlaybookModule } from "@/lib/playbook";
import { getFocusAreaLabel } from "@/lib/test-brief";

export function EvidenceClient({ runId, findingId }: { runId: string; findingId: string }) {
  const { run, error } = useRunStream(runId);

  if (error) {
    return (
      <main className="app-shell">
        <AppHeader backHref={`/runs/${runId}/findings`} eyebrow="Evidence" />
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
        <AppHeader backHref={`/runs/${runId}/findings`} eyebrow="Evidence" runStatus="loading" />
      </main>
    );
  }

  const finding = run.findings.find((item) => item.id === findingId);

  if (!finding) {
    return (
      <main className="app-shell">
        <AppHeader backHref={`/runs/${run.id}/findings`} eyebrow="Evidence" />
        <section className="empty-state">
          <AlertTriangle size={24} />
          <h2>Finding not found</h2>
          <p>This finding is not attached to the current run snapshot.</p>
        </section>
      </main>
    );
  }

  const primarySnapshot =
    run.snapshots.find((snapshot) => snapshot.id === finding.primarySnapshotId) ??
    run.snapshots.find((snapshot) => snapshot.id === finding.occurrences?.find((occurrence) => occurrence.snapshotId)?.snapshotId);
  const screenshot = primarySnapshot
    ? finding.artifacts.find((artifact) => artifact.id === primarySnapshot.artifactId) ?? finding.artifacts.find((artifact) => artifact.url === primarySnapshot.imageUrl)
    : finding.artifacts.find((artifact) => artifact.type === "screenshot");

  return (
    <main className="app-shell evidence-page">
      <AppHeader backHref={`/runs/${run.id}/findings`} eyebrow={finding.affectedFlow} runStatus={finding.severity} />

      <section className="evidence-layout">
        <article className="evidence-main">
          <Link className="inline-back" href={`/runs/${run.id}/findings`}>
            <ArrowLeft size={16} />
            Findings
          </Link>
          <span className={`severity ${finding.severity}`}>{finding.severity}</span>
          <h2>{finding.title}</h2>
          <p>{finding.impact}</p>
          <div className="evidence-stat-row">
            <span>{finding.occurrences?.length ?? 1} occurrence{(finding.occurrences?.length ?? 1) === 1 ? "" : "s"}</span>
            <span>{finding.affectedUrls?.length ?? 1} affected URL{(finding.affectedUrls?.length ?? 1) === 1 ? "" : "s"}</span>
            <span>{finding.rawSignalCount ?? finding.evidence.length} raw signal{(finding.rawSignalCount ?? finding.evidence.length) === 1 ? "" : "s"}</span>
            {finding.focusAreaIds?.length ? <span>user-prioritized</span> : null}
          </div>

          {screenshot ? (
            <div className="evidence-screenshot">
              <div className="evidence-screenshot-image">
                <Image alt={`Evidence screenshot for ${finding.title}`} fill sizes="(max-width: 1080px) 100vw, 64vw" src={screenshot.url} unoptimized />
              </div>
            </div>
          ) : null}
        </article>

        <aside className="evidence-details">
          {finding.focusAreaIds?.length ? (
            <section>
              <h3>
                <MessageSquareText size={16} />
                Brief context
              </h3>
              <div className="brief-context-panel">
                <strong>
                  {finding.focusAreaIds.map((focusAreaId) => getFocusAreaLabel(run.testBrief, focusAreaId) ?? focusAreaId).join(", ")}
                </strong>
                <p>{finding.strategyReason ?? "This finding happened on a route or mission prioritized by the user's test brief."}</p>
              </div>
            </section>
          ) : null}

          <section>
            <h3>
              <Layers3 size={16} />
              Occurrences
            </h3>
            <ul className="occurrence-list">
              {(finding.occurrences ?? []).map((occurrence) => (
                <li key={occurrence.id}>
                  <strong>{occurrence.actionLabel}</strong>
                  <span>
                    {getPersonaName(occurrence.personaId)} / {getPlaybookModule(occurrence.moduleId)?.shortName ?? occurrence.moduleId}
                  </span>
                  <code>{occurrence.url}</code>
                </li>
              ))}
            </ul>
          </section>

          <section>
            <h3>Repro steps</h3>
            <ol className="repro-list">
              {finding.reproSteps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </section>

          <section>
            <h3>Evidence</h3>
            <ul className="clue-list">
              {finding.evidence.map((item) => (
                <li className="clue-item" key={item}>
                  <TerminalSquare size={15} />
                  <code>{item}</code>
                </li>
              ))}
            </ul>
          </section>

          <section>
            <h3>Artifacts</h3>
            <div className="artifact-list">
              {finding.artifacts.map((artifact) => (
                <a href={artifact.url} key={artifact.id} target="_blank" rel="noreferrer">
                  {artifact.type === "trace" ? <FileArchive size={16} /> : <ImageIcon size={16} />}
                  {artifact.label}
                  <ExternalLink size={14} />
                </a>
              ))}
            </div>
          </section>

          <section>
            <h3>Suggested fix</h3>
            <p className="suggested-fix">{finding.suggestedFix}</p>
          </section>
        </aside>
      </section>
    </main>
  );
}

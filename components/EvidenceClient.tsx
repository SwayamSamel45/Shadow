"use client";

import Link from "next/link";
import Image from "next/image";
import { AlertTriangle, ArrowLeft, ExternalLink, FileArchive, Image as ImageIcon, TerminalSquare } from "lucide-react";
import { AppHeader } from "./AppHeader";
import { useRunStream } from "./useRunStream";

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

  const screenshot = finding.artifacts.find((artifact) => artifact.type === "screenshot");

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

          {screenshot ? (
            <div className="evidence-screenshot">
              <div className="evidence-screenshot-image">
                <Image alt={`Evidence screenshot for ${finding.title}`} fill sizes="(max-width: 1080px) 100vw, 64vw" src={screenshot.url} unoptimized />
              </div>
            </div>
          ) : null}
        </article>

        <aside className="evidence-details">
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

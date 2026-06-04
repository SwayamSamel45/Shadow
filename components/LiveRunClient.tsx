"use client";

import Link from "next/link";
import Image from "next/image";
import type { ComponentType } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  Camera,
  CheckCircle2,
  CircleDashed,
  Globe2,
  Loader2,
  Monitor,
  Network,
  Workflow
} from "lucide-react";
import { AppHeader } from "./AppHeader";
import { useRunStream } from "./useRunStream";
import type { Artifact, Run, StageStatus, WorkflowStage } from "@/lib/types";

const terminalStatuses = new Set<Run["status"]>(["complete", "blocked", "failed"]);

export function LiveRunClient({ runId }: { runId: string }) {
  const { run, error } = useRunStream(runId);

  if (error) {
    return (
      <main className="app-shell">
        <AppHeader backHref="/" eyebrow="Live run" />
        <section className="empty-state">
          <AlertTriangle size={24} />
          <h2>Run not found</h2>
          <p>{error}</p>
          <Link className="button primary" href="/">
            Start a new run
          </Link>
        </section>
      </main>
    );
  }

  if (!run) {
    return (
      <main className="app-shell">
        <AppHeader backHref="/" eyebrow="Live run" runStatus="connecting" />
        <section className="empty-state">
          <Loader2 className="spin" size={24} />
          <h2>Connecting to backend stream</h2>
          <p>Shadow is opening the live event channel for this run.</p>
        </section>
      </main>
    );
  }

  const screenshot = run.artifacts.find((artifact) => artifact.type === "screenshot");
  const visibleStages = run.stages.filter((stage, index) => index === 0 || stage.status !== "queued");
  const hasFindings = run.findings.length > 0;

  return (
    <main className="app-shell live-page">
      <AppHeader backHref="/" eyebrow={run.target.baseUrl} runStatus={`run ${run.status}`} />

      <section className="live-target" aria-labelledby="live-title">
        <div className="live-copy">
          <p className="eyebrow">
            <Monitor size={16} />
            Target window
          </p>
          <h2 id="live-title">{run.target.name}</h2>
          <p>
            The backend is driving this browser session through Playwright. Workflow stages appear as real events arrive
            from the runner.
          </p>
        </div>

        <BrowserPreview artifact={screenshot} run={run} />
      </section>

      <section className="live-actions" aria-label="Run actions">
        <div className="status-strip">
          <StatusMetric icon={Globe2} label="Target" value={run.target.allowedDomains[0]} />
          <StatusMetric icon={Bot} label="Agents" value={String(run.personas.length)} />
          <StatusMetric icon={Camera} label="Artifacts" value={String(run.artifacts.length)} />
          <StatusMetric icon={AlertTriangle} label="Findings" value={String(run.findings.length)} />
        </div>
        <Link className={`button primary ${!hasFindings && !terminalStatuses.has(run.status) ? "disabled-link" : ""}`} href={`/runs/${run.id}/findings`}>
          Open findings
          <ArrowRight size={16} />
        </Link>
      </section>

      <section className="progressive-workflow" aria-labelledby="workflow-title">
        <div className="panel-header">
          <div>
            <h3 id="workflow-title">Workflow</h3>
            <p>Stages stay out of the way until the backend reaches them.</p>
          </div>
          <span className="status-pill">
            <Workflow size={16} />
            {visibleStages.length} active stages
          </span>
        </div>
        <div className="live-stage-grid">
          {visibleStages.map((stage) => (
            <LiveStageCard key={stage.id} stage={stage} />
          ))}
        </div>
      </section>

      <section className="event-stream" aria-labelledby="event-stream-title">
        <div className="panel-header">
          <div>
            <h3 id="event-stream-title">Backend stream</h3>
            <p>These are live events from the runner, not seeded UI content.</p>
          </div>
        </div>
        <ol className="event-timeline">
          {run.events.slice().reverse().map((event) => (
            <li key={event.id}>
              <span className={`event-severity ${event.severity ?? "low"}`} />
              <div>
                <strong>{event.title}</strong>
                <p>{event.detail}</p>
                <time>{formatTimestamp(event.timestamp)}</time>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </main>
  );
}

function BrowserPreview({ artifact, run }: { artifact?: Artifact; run: Run }) {
  return (
    <div className="browser-preview-shell">
      <div className="window-chrome">
        <span />
        <span />
        <span />
        <strong>{run.target.baseUrl}</strong>
      </div>
      <div className="browser-preview-body">
        {artifact ? (
          <div className="browser-preview-image">
            <Image alt={`Screenshot of ${run.target.baseUrl}`} fill sizes="(max-width: 1080px) 100vw, 60vw" src={artifact.url} unoptimized />
          </div>
        ) : (
          <div className="browser-loading">
            <Loader2 className="spin" size={28} />
            <h3>Opening target</h3>
            <p>Waiting for Playwright to capture the first screenshot.</p>
          </div>
        )}
      </div>
    </div>
  );
}

function StatusMetric({
  icon: Icon,
  label,
  value
}: {
  icon: ComponentType<{ size?: number }>;
  label: string;
  value: string;
}) {
  return (
    <div className="status-metric">
      <Icon size={16} />
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function LiveStageCard({ stage }: { stage: WorkflowStage }) {
  const Icon = getStageIcon(stage.status);
  return (
    <article className={`live-stage-card ${stage.status}`}>
      <div>
        <Icon size={18} />
        <span>{stage.status}</span>
      </div>
      <h4>{stage.name}</h4>
      <p>{stage.description}</p>
      {stage.blocker ? <strong className="stage-blocker">{stage.blocker}</strong> : null}
    </article>
  );
}

function getStageIcon(status: StageStatus) {
  if (status === "complete") {
    return CheckCircle2;
  }

  if (status === "blocked") {
    return AlertTriangle;
  }

  if (status === "running") {
    return Network;
  }

  return CircleDashed;
}

function formatTimestamp(timestamp: string) {
  const parsed = new Date(timestamp);
  if (Number.isNaN(parsed.getTime())) {
    return timestamp;
  }

  return parsed.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit"
  });
}

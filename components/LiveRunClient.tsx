"use client";

import Image from "next/image";
import Link from "next/link";
import type { ComponentType } from "react";
import { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  CheckCircle2,
  CircleDashed,
  Crosshair,
  Flame,
  Layers3,
  Loader2,
  MessageSquareText,
  Monitor,
  Network,
  Radio,
  Route,
  Search,
  Timer,
  Users,
  Workflow
} from "lucide-react";
import { AppHeader } from "./AppHeader";
import { Badge, Card, CardHeader, Progress, ScrollArea, Skeleton, Tabs, Tooltip } from "./ui/primitives";
import { useRunStream } from "./useRunStream";
import { getPersonaName } from "@/lib/personas";
import { getPlaybookModule } from "@/lib/playbook";
import { getFocusAreaLabel } from "@/lib/test-brief";
import type { AgentStep, BrowserSnapshot, Run, StageStatus } from "@/lib/types";

const terminalStatuses = new Set<Run["status"]>(["complete", "blocked", "failed"]);

export function LiveRunClient({ runId }: { runId: string }) {
  const { run, error } = useRunStream(runId);
  const [timelineTab, setTimelineTab] = useState("All");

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

  const latestFinding = run.findings[run.findings.length - 1];
  const currentStep = run.currentStep ?? run.steps[run.steps.length - 1];
  const currentSnapshot = run.currentSnapshot ?? run.snapshots[run.snapshots.length - 1];
  const visibleSteps = filterSteps(run.steps, timelineTab);
  const hasFindings = run.findings.length > 0;
  const playbookPercent = Math.min(
    100,
    Math.round((run.progress.modulesCompleted / Math.max(1, run.progress.totalModules)) * 100)
  );

  return (
    <main className="app-shell live-page command-surface">
      <AppHeader backHref="/" eyebrow={run.target.baseUrl} runStatus={`run ${run.status}`} />

      <section className="cockpit-grid" aria-label="Live run cockpit">
        <div className="cockpit-main">
          <Card className="viewport-card">
            <div className="viewport-toolbar">
              <div>
                <Badge tone={run.status === "running" ? "info" : terminalStatuses.has(run.status) ? "success" : "neutral"}>
                  <Radio size={13} />
                  {run.status}
                </Badge>
                <Badge tone={run.profile === "code-red-guarded" ? "danger" : "neutral"}>
                  <Flame size={13} />
                  {run.profile === "code-red-guarded" ? "Code Red" : "Standard"}
                </Badge>
                <span>{currentSnapshot?.url ?? run.target.baseUrl}</span>
              </div>
              <Tooltip label="Live step snapshots update as the crawler moves through the site.">
                <Monitor size={17} />
              </Tooltip>
            </div>
            <LiveViewport run={run} snapshot={currentSnapshot} />
          </Card>

          <div className="mission-strip" aria-label="Run metrics">
            <Metric icon={Route} label="Routes" value={String(run.progress.pagesVisited)} />
            <Metric icon={Crosshair} label="Actions" value={String(run.progress.actionsRun)} />
            <Metric icon={Layers3} label="Modules" value={`${run.progress.modulesCompleted}/${run.progress.totalModules}`} />
            <Metric icon={Users} label="Personas" value={`${run.personaRuns.filter((personaRun) => personaRun.stepsAttempted > 0).length}/${run.personas.length}`} />
            <Metric icon={AlertTriangle} label="Findings" value={String(run.findings.length)} />
          </div>
        </div>

        <aside className="cockpit-side" aria-label="Mission control">
          <Card>
            <CardHeader
              eyebrow={
                <>
                  <Workflow size={13} />
                  Current mission
                </>
              }
              title={currentStep?.label ?? "Preparing crawler"}
              action={<Badge tone="info">{currentStep?.status ?? "queued"}</Badge>}
            >
              The crawler is executing same-origin routes, safe interactions, persona missions, and evidence-bound probes.
            </CardHeader>
            <MissionDetail run={run} step={currentStep} />
          </Card>

          {run.testBrief ? (
            <Card>
              <CardHeader
                eyebrow={
                  <>
                    <MessageSquareText size={13} />
                    Test brief
                  </>
                }
                title={run.strategy?.summary ?? "Personalized strategy"}
                action={<Badge tone={run.testBrief.source === "ai" ? "success" : "warning"}>{run.testBrief.source === "ai" ? "AI interpreted" : "fallback"}</Badge>}
              >
                {run.testBrief.productDescription ?? run.testBrief.userGoal ?? "Shadow is applying the user-provided testing brief."}
              </CardHeader>
              <BriefCoverage run={run} />
            </Card>
          ) : null}

          <Card>
            <CardHeader
              eyebrow={
                <>
                  <Users size={13} />
                  Persona coverage
                </>
              }
              title={`${run.personaRuns.filter((personaRun) => personaRun.stepsAttempted > 0).length}/${run.personas.length} active`}
            >
              Code Red guarantees every selected persona receives at least one mission.
            </CardHeader>
            <PersonaCoverage run={run} />
          </Card>

          <Card>
            <CardHeader
              eyebrow={
                <>
                  <Layers3 size={13} />
                  Module coverage
                </>
              }
              title={`${run.probeExecutions.filter((probe) => probe.status === "complete" || probe.status === "failed").length}/${run.personaMissions.length} missions`}
            >
              Each selected module probe is scheduled as a concrete mission.
            </CardHeader>
            <ModuleCoverage run={run} />
          </Card>

          <Card>
            <CardHeader
              eyebrow={
                <>
                  <Timer size={13} />
                  Playbook progress
                </>
              }
              title={`${playbookPercent}% complete`}
              action={<Badge tone="success">{run.progress.actionsRun} steps</Badge>}
            >
              Thorough runs are intentionally slower so errors have time to surface.
            </CardHeader>
            <Progress value={playbookPercent} />
            <StageList run={run} />
          </Card>

          <Card>
            <CardHeader
              eyebrow={
                <>
                  <AlertTriangle size={13} />
                  Latest finding
                </>
              }
              title={latestFinding?.title ?? "No findings yet"}
              action={latestFinding ? <Badge tone={latestFinding.severity === "high" || latestFinding.severity === "critical" ? "danger" : "warning"}>{latestFinding.severity}</Badge> : null}
            >
              {latestFinding?.impact ?? "Shadow will surface aggregated root-cause findings here as crawler actions produce evidence."}
            </CardHeader>
            <Link className={`button primary ${!hasFindings && !terminalStatuses.has(run.status) ? "disabled-link" : ""}`} href={`/runs/${run.id}/findings`}>
              Open findings
              <ArrowRight size={16} />
            </Link>
          </Card>
        </aside>
      </section>

      <section className="cockpit-timeline" aria-labelledby="timeline-title">
        <Card>
          <CardHeader
            eyebrow={
              <>
                <Search size={13} />
                Step timeline
              </>
            }
            title="Crawler actions"
            action={<Tabs active={timelineTab} onChange={setTimelineTab} tabs={["All", "Findings", "Failed"]} />}
          >
            Each row is a real backend action with persona, playbook module, URL, and status.
          </CardHeader>
          <ScrollArea className="step-scroll">
            {visibleSteps.length === 0 ? (
              <div className="timeline-empty">
                <Skeleton />
                <p>Waiting for the first crawler action.</p>
              </div>
            ) : (
              <ol className="step-timeline">
                {visibleSteps
                  .slice()
                  .reverse()
                  .map((step) => (
                    <StepRow key={step.id} step={step} />
                  ))}
              </ol>
            )}
          </ScrollArea>
        </Card>
      </section>
    </main>
  );
}

function LiveViewport({ run, snapshot }: { run: Run; snapshot?: BrowserSnapshot }) {
  if (!snapshot) {
    return (
      <div className="live-viewport-empty">
        <Loader2 className="spin" size={28} />
        <h3>Opening target</h3>
        <p>Waiting for the first crawler snapshot.</p>
      </div>
    );
  }

  return (
    <div className="live-viewport">
      <Image alt={`Live crawler snapshot for ${run.target.baseUrl}`} fill sizes="(max-width: 1080px) 100vw, 68vw" src={snapshot.imageUrl} unoptimized />
      <div className="viewport-overlay">
        <Badge tone="info">
          <Bot size={13} />
          {getPersonaName(snapshot.personaId)}
        </Badge>
        <Badge tone="neutral">{getPlaybookModule(snapshot.moduleId)?.shortName ?? snapshot.moduleId}</Badge>
        <span>{snapshot.actionLabel}</span>
      </div>
    </div>
  );
}

function MissionDetail({ run, step }: { run: Run; step?: AgentStep }) {
  const moduleName = step ? getPlaybookModule(step.moduleId)?.name : "Discovery";
  const focusLabel = getFocusAreaLabel(run.testBrief, step?.focusAreaId);
  return (
    <div className="mission-detail">
      <div>
        <span>Persona</span>
        <strong>{step ? getPersonaName(step.personaId) : "Queued"}</strong>
      </div>
      <div>
        <span>Module</span>
        <strong>{moduleName}</strong>
      </div>
      <div>
        <span>Current URL</span>
        <strong>{step?.url ?? run.target.baseUrl}</strong>
      </div>
      {focusLabel ? (
        <div>
          <span>Brief focus</span>
          <strong>{focusLabel}</strong>
        </div>
      ) : null}
      {step?.strategyReason ? (
        <div>
          <span>Strategy reason</span>
          <strong>{step.strategyReason}</strong>
        </div>
      ) : null}
    </div>
  );
}

function BriefCoverage({ run }: { run: Run }) {
  const focusAreas = run.testBrief?.focusAreas ?? [];
  if (focusAreas.length === 0) {
    return (
      <div className="brief-coverage">
        <p>{run.strategy?.summary ?? "No focus areas were selected; Shadow is using the normal playbook."}</p>
      </div>
    );
  }

  return (
    <div className="focus-coverage-lanes">
      {focusAreas.map((focusArea) => {
        const explored = run.crawlGraph.filter((node) => focusArea.routeHints.some((hint) => node.url.toLowerCase().includes(hint.toLowerCase()))).length;
        const probed = run.steps.filter((step) => step.focusAreaId === focusArea.id).length;
        const findings = run.findings.filter((finding) => finding.focusAreaIds?.includes(focusArea.id)).length;
        return (
          <div className="focus-coverage-lane" key={focusArea.id}>
            <strong>{focusArea.label}</strong>
            <span>{explored} explored</span>
            <span>{probed} probed</span>
            <span>{findings} findings</span>
          </div>
        );
      })}
    </div>
  );
}

function PersonaCoverage({ run }: { run: Run }) {
  return (
    <div className="coverage-lanes">
      {run.personaRuns.map((personaRun) => (
        <div className={`coverage-lane ${personaRun.status}`} key={personaRun.id}>
          <span>{getPersonaName(personaRun.personaId)}</span>
          <strong>{personaRun.stepsAttempted}</strong>
        </div>
      ))}
    </div>
  );
}

function ModuleCoverage({ run }: { run: Run }) {
  const completed = new Set(
    run.probeExecutions.filter((probe) => probe.status === "complete" || probe.status === "failed").map((probe) => `${probe.moduleId}:${probe.probeId}`)
  );
  return (
    <div className="module-coverage-grid">
      {run.playbook.modules.map((playbookModule) => {
        const total = playbookModule.probes.length;
        const done = playbookModule.probes.filter((probe) => completed.has(`${playbookModule.id}:${probe.id}`)).length;
        return (
          <div className="module-coverage-cell" key={playbookModule.id}>
            <span>{playbookModule.shortName}</span>
            <strong>
              {done}/{total}
            </strong>
          </div>
        );
      })}
    </div>
  );
}

function StageList({ run }: { run: Run }) {
  return (
    <div className="stage-stack">
      {run.stages.map((stage) => {
        const Icon = getStageIcon(stage.status);
        return (
          <div className={`stage-chip ${stage.status}`} key={stage.id}>
            <Icon size={15} />
            <span>{stage.name}</span>
            <strong>{stage.status}</strong>
          </div>
        );
      })}
    </div>
  );
}

function StepRow({ step }: { step: AgentStep }) {
  const playbookModule = getPlaybookModule(step.moduleId);
  return (
    <li className={`step-row ${step.status}`}>
      <span className="step-index">{step.index}</span>
      <div>
        <strong>{step.label}</strong>
        <p>{step.url}</p>
        <span>
          {getPersonaName(step.personaId)} / {playbookModule?.shortName ?? step.moduleId} / {step.actionKind}
          {step.focusAreaId ? ` / brief: ${step.focusAreaId}` : ""}
        </span>
      </div>
      <Badge tone={step.status === "failed" ? "danger" : step.status === "complete" ? "success" : "info"}>{step.status}</Badge>
    </li>
  );
}

function Metric({
  icon: Icon,
  label,
  value
}: {
  icon: ComponentType<{ size?: number }>;
  label: string;
  value: string;
}) {
  return (
    <div className="metric-tile">
      <Icon size={16} />
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function filterSteps(steps: AgentStep[], tab: string) {
  if (tab === "Findings") {
    return steps.filter((step) => step.signalIds.length > 0);
  }
  if (tab === "Failed") {
    return steps.filter((step) => step.status === "failed");
  }
  return steps;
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

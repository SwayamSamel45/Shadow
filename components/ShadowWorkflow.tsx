"use client";

import {
  Activity,
  AlertTriangle,
  Archive,
  Bot,
  CheckCircle2,
  CircleDot,
  ClipboardList,
  Code2,
  Eye,
  FileSearch,
  Filter,
  Gauge,
  KeyRound,
  Lock,
  Play,
  Radar,
  Receipt,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  TerminalSquare,
  UsersRound,
  Workflow,
  Zap
} from "lucide-react";
import { useMemo, useState } from "react";
import { getPersonaName } from "@/lib/personas";
import type { Finding, PlaybookModule, Run, Severity, WorkflowStage } from "@/lib/types";

const stageIcons: Record<WorkflowStage["id"], React.ComponentType<{ size?: number }>> = {
  "target-setup": Radar,
  "auth-access": KeyRound,
  "playbook-modules": ClipboardList,
  "agent-swarm": Bot,
  "evidence-capture": FileSearch,
  findings: AlertTriangle
};

const moduleIcons: Record<PlaybookModule["id"], React.ComponentType<{ size?: number }>> = {
  "auth-access": Lock,
  "payments-checkout": Receipt,
  "referrals-incentives": Sparkles,
  "rate-limits-apis": Gauge,
  "confused-user-flows": UsersRound,
  "data-encoding": Code2,
  "navigation-routing": Workflow,
  "forms-validation": ClipboardList,
  "state-concurrency": RefreshCw,
  "responsive-device": Eye,
  "accessibility-keyboard": TerminalSquare,
  "third-party-integrations": Archive
};

const severityLabels: Record<Severity, string> = {
  critical: "Critical",
  high: "High",
  medium: "Medium",
  low: "Low"
};

type FilterId = "all" | Severity | PlaybookModule["id"];

export function ShadowWorkflow({ run }: { run: Run }) {
  const [activeStageId, setActiveStageId] = useState<WorkflowStage["id"]>("agent-swarm");
  const [activeFindingId, setActiveFindingId] = useState(run.findings[0]?.id);
  const [activeFilter, setActiveFilter] = useState<FilterId>("all");

  const activeStage = run.stages.find((stage) => stage.id === activeStageId) ?? run.stages[0];
  const activeFinding = run.findings.find((finding) => finding.id === activeFindingId) ?? run.findings[0];

  const filteredFindings = useMemo(() => {
    if (activeFilter === "all") {
      return run.findings;
    }

    if (["critical", "high", "medium", "low"].includes(activeFilter)) {
      return run.findings.filter((finding) => finding.severity === activeFilter);
    }

    return run.findings.filter((finding) => finding.moduleId === activeFilter);
  }, [activeFilter, run.findings]);

  const relatedEvents = run.events.filter((event) => event.stageId === activeStage.id);

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            <ShieldCheck size={20} />
          </div>
          <div>
            <h1 className="brand-name">Shadow</h1>
            <p className="brand-subtitle">Guarded adversarial swarm for staging web apps</p>
          </div>
        </div>
        <div className="topbar-actions">
          <span className="status-pill">
            <Activity size={16} />
            Run {run.status}
          </span>
          <button className="button" type="button">
            <Archive size={16} />
            Export evidence
          </button>
          <button className="button primary" type="button">
            <Play size={16} />
            Start V1 run
          </button>
        </div>
      </header>

      <div className="main-grid">
        <aside className="sidebar" aria-label="Run configuration">
          <p className="section-label">Target</p>
          <div className="target-box">
            <p className="target-url">
              <CircleDot size={14} />
              {run.target.baseUrl}
            </p>
            <div className="target-meta">
              <div className="meta-row">
                <span>Environment</span>
                <strong>{run.target.environment}</strong>
              </div>
              <div className="meta-row">
                <span>Allowed domains</span>
                <strong>{run.target.allowedDomains.length}</strong>
              </div>
              <div className="meta-row">
                <span>Step budget</span>
                <strong>{run.target.maxSteps}</strong>
              </div>
              <div className="meta-row">
                <span>Duration</span>
                <strong>{run.target.maxDurationMinutes}m</strong>
              </div>
            </div>
          </div>

          <div className="sidebar-block">
            <p className="section-label">Personas</p>
            <ul className="persona-list">
              {run.personas.map((persona) => (
                <li className="persona-item" key={persona.id}>
                  <span className={`persona-dot ${persona.color === "cyan" ? "" : persona.color}`} />
                  <span>
                    <strong>{persona.name}</strong>
                    {persona.summary}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="sidebar-block">
            <p className="section-label">Guardrails</p>
            <ul className="guardrail-list">
              {run.playbook.guardrails.slice(0, 5).map((guardrail) => (
                <li className="guardrail-item" key={guardrail}>
                  <span className="guardrail-dot" />
                  <span>{guardrail}</span>
                </li>
              ))}
            </ul>
          </div>
        </aside>

        <section className="workflow-column" aria-label="Shadow workflow">
          <div className="hero-band">
            <div className="hero-copy">
              <p className="eyebrow">
                <Workflow size={16} />
                Interactive engine workflow
              </p>
              <h2>Attack playbooks, persona agents, and evidence capture in one live run surface.</h2>
              <p>
                Shadow turns staging access into a guarded swarm run. Each stage exposes what was attached, which agents are
                active, what evidence was captured, and which breakages are ready for triage.
              </p>

              <div className="run-metrics" aria-label="Run metrics">
                <div className="metric">
                  <span>Critical</span>
                  <strong>{run.severitySummary.critical}</strong>
                </div>
                <div className="metric">
                  <span>High</span>
                  <strong>{run.severitySummary.high}</strong>
                </div>
                <div className="metric">
                  <span>Artifacts</span>
                  <strong>{run.artifacts.length}</strong>
                </div>
                <div className="metric">
                  <span>Agents</span>
                  <strong>{run.personas.length}</strong>
                </div>
              </div>
            </div>

            <div className="recording-preview" aria-label="Recording preview">
              <div className="preview-toolbar">
                <span>live-preview</span>
                <span>10:50:16</span>
              </div>
              <div className="preview-canvas">
                <div className="fake-browser-bar" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </div>
                <div className="fake-browser-content">
                  <div className="fake-row" />
                  <div className="fake-row" />
                  <div className="fake-row short" />
                  <div className="fake-row" />
                </div>
              </div>
              <div className="timeline">
                <div className="timeline-track" />
                <span className="timeline-time">08:16</span>
              </div>
            </div>
          </div>

          <nav className="workflow-rail" aria-label="Run stages">
            {run.stages.map((stage) => {
              const Icon = stageIcons[stage.id];
              return (
                <button
                  className={`stage-button ${stage.id === activeStage.id ? "active" : ""} ${stage.status === "blocked" ? "blocked" : ""}`}
                  key={stage.id}
                  type="button"
                  onClick={() => setActiveStageId(stage.id)}
                >
                  <span className="stage-icon">
                    <Icon size={18} />
                    {stage.status === "complete" ? <CheckCircle2 size={16} /> : <RefreshCw size={16} />}
                  </span>
                  <span className="stage-name">{stage.name}</span>
                  <span className="stage-detail">
                    {stage.activeAgents} agents · {stage.artifactCount} artifacts · {stage.findingCount} findings
                  </span>
                </button>
              );
            })}
          </nav>

          <section className="stage-panel" aria-labelledby="active-stage-heading">
            <div className="panel-header">
              <div>
                <h3 id="active-stage-heading">{activeStage.name}</h3>
                <p>{activeStage.description}</p>
              </div>
              <span className="status-pill">
                <Zap size={16} />
                {activeStage.status}
              </span>
            </div>

            <div className="stage-grid">
              <div className="module-grid">
                {run.playbook.modules.map((module) => {
                  const Icon = moduleIcons[module.id];
                  return (
                    <article className="module-card" key={module.id}>
                      <h4>
                        <Icon size={16} />
                        {module.name}
                      </h4>
                      <p>{module.summary}</p>
                      <ul className="check-list">
                        {module.probes.slice(0, 2).map((probe) => (
                          <li key={probe.id}>
                            <CheckCircle2 size={14} />
                            {probe.label}
                          </li>
                        ))}
                      </ul>
                    </article>
                  );
                })}
              </div>

              <article className="run-card">
                <p className="section-label">Stage events</p>
                <ul className="event-list">
                  {(relatedEvents.length ? relatedEvents : run.events.slice(-4)).map((event) => (
                    <li className="event-item" key={event.id}>
                      <span className="event-dot" />
                      <div>
                        <strong>{event.title}</strong>
                        {event.detail}
                        <span>{event.timestamp}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              </article>
            </div>
          </section>

          <section className="findings-panel" aria-labelledby="findings-heading">
            <div className="findings-header">
              <h3 id="findings-heading">Prioritized breakage inbox</h3>
              <span className="status-pill">
                <Filter size={16} />
                {filteredFindings.length} visible
              </span>
            </div>
            <div className="filter-row" aria-label="Finding filters">
              {(["all", "critical", "high", "medium"] as FilterId[]).map((filter) => (
                <button
                  className={`filter-chip ${activeFilter === filter ? "active" : ""}`}
                  key={filter}
                  type="button"
                  onClick={() => setActiveFilter(filter)}
                >
                  {filter === "all" ? "All findings" : severityLabels[filter as Severity]}
                </button>
              ))}
              {run.playbook.modules.slice(0, 3).map((module) => (
                <button
                  className={`filter-chip ${activeFilter === module.id ? "active" : ""}`}
                  key={module.id}
                  type="button"
                  onClick={() => setActiveFilter(module.id)}
                >
                  {module.shortName}
                </button>
              ))}
            </div>
            <div className="finding-list">
              {filteredFindings.map((finding) => (
                <FindingButton
                  active={finding.id === activeFinding.id}
                  finding={finding}
                  key={finding.id}
                  onSelect={() => setActiveFindingId(finding.id)}
                />
              ))}
            </div>
          </section>
        </section>

        <EvidencePanel finding={activeFinding} />
      </div>
    </main>
  );
}

function FindingButton({
  active,
  finding,
  onSelect
}: {
  active: boolean;
  finding: Finding;
  onSelect: () => void;
}) {
  return (
    <button className={`finding-button ${active ? "active" : ""}`} type="button" onClick={onSelect}>
      <span className="finding-topline">
        <h4>{finding.title}</h4>
        <span className={`severity ${finding.severity}`}>{severityLabels[finding.severity]}</span>
      </span>
      <span className="finding-meta">
        <span>{getPersonaName(finding.personaId)}</span>
        <span>{finding.affectedFlow}</span>
        <span>{finding.confidence}</span>
      </span>
    </button>
  );
}

function EvidencePanel({ finding }: { finding: Finding }) {
  return (
    <aside className="evidence-panel" aria-label="Selected finding evidence">
      <p className="section-label">Evidence</p>
      <h3>{finding.title}</h3>
      <p className="evidence-summary">{finding.impact}</p>

      <div className="evidence-video" aria-label="Failure recording preview">
        <div className="preview-toolbar">
          <span>{finding.artifacts[0]?.label ?? "recording pending"}</span>
          <Eye size={15} />
        </div>
        <div className="video-stage">
          <span className="video-alert">
            <AlertTriangle size={15} />
            Failure reproduced at step {finding.reproSteps.length}
          </span>
        </div>
        <div className="timeline">
          <div className="timeline-track" />
          <span className="timeline-time">mp4</span>
        </div>
      </div>

      <div className="evidence-block">
        <h4>Repro steps</h4>
        <ol className="repro-list">
          {finding.reproSteps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </div>

      <div className="evidence-block">
        <h4>Trace and network clues</h4>
        <ul className="clue-list">
          {finding.evidence.map((item) => (
            <li className="clue-item" key={item}>
              <TerminalSquare size={15} />
              <code>{item}</code>
            </li>
          ))}
        </ul>
      </div>

      <div className="evidence-block">
        <h4>Suggested fix</h4>
        <p className="suggested-fix">{finding.suggestedFix}</p>
      </div>
    </aside>
  );
}

import { randomUUID } from "node:crypto";
import { personas as allPersonas } from "./personas";
import { playbookModules, v1Playbook } from "./playbook";
import { summarizeSeverity } from "./scoring";
import { buildTestBrief } from "./test-brief";
import type {
  ActionCandidate,
  AgentStep,
  Artifact,
  BrowserSnapshot,
  Finding,
  PersonaMission,
  PersonaRun,
  ProbeExecution,
  Run,
  RunEvent,
  RunFindingSignal,
  RunProgress,
  RunStrategy,
  RunStreamEvent,
  RunProfile,
  StageStatus,
  StartRunRequest,
  WorkflowStage,
  WorkflowStageId
} from "./types";

type ShadowGlobal = typeof globalThis & {
  __shadowRuns?: Map<string, Run>;
};

const globalForRuns = globalThis as ShadowGlobal;
const runs = globalForRuns.__shadowRuns ?? new Map<string, Run>();
globalForRuns.__shadowRuns = runs;

const terminalStatuses = new Set<Run["status"]>(["complete", "blocked", "failed"]);

export function getRun(id: string) {
  return runs.get(id);
}

export function listRuns() {
  return [...runs.values()].sort((a, b) => b.startedAt.localeCompare(a.startedAt));
}

export function createRun(request: StartRunRequest, options: { execute?: boolean } = {}) {
  const run = buildRunRecord(request);
  runs.set(run.id, run);

  if (options.execute !== false) {
    void import("./playwright-runner").then(({ runPlaywrightCrawler }) => runPlaywrightCrawler(run.id, request)).catch((error: unknown) => {
      const message = error instanceof Error ? error.message : "Unknown runner failure";
      addRunEvent(run.id, {
        stageId: "agent-swarm",
        title: "Runner failed",
        detail: message,
        severity: "high"
      });
      addFinding(run.id, buildRunnerFailureFinding(message));
      setRunStatus(run.id, "failed");
      setStageStatus(run.id, "agent-swarm", "blocked", message);
      setStageStatus(run.id, "findings", "complete");
    });
  }

  return run;
}

export function isTerminalRun(run: Run) {
  return terminalStatuses.has(run.status);
}

export function addRunEvent(
  runId: string,
  input: Omit<RunEvent, "id" | "timestamp">
) {
  const timestamp = new Date().toISOString();
  const event: RunEvent = {
    id: `event_${randomUUID()}`,
    timestamp,
    ...input
  };

  updateRun(runId, (run) => {
    run.events.push(event);
    pushStreamEvent(run, "event", event);
  });
}

export function addArtifact(runId: string, artifact: Omit<Artifact, "id" | "createdAt">) {
  const artifactWithId: Artifact = {
    id: `artifact_${randomUUID()}`,
    createdAt: new Date().toISOString(),
    ...artifact
  };

  updateRun(runId, (run) => {
    run.artifacts.push(artifactWithId);
    const stage = run.stages.find((item) => item.id === artifact.producedBy);
    if (stage) {
      stage.artifactCount = run.artifacts.filter((item) => item.producedBy === stage.id).length;
    }
    pushStreamEvent(run, "artifact", artifactWithId);
  });

  return artifactWithId;
}

export function addFinding(runId: string, finding: Finding) {
  updateRun(runId, (run) => {
    const existingIndex = run.findings.findIndex((item) => item.dedupeKey === finding.dedupeKey);
    if (existingIndex >= 0) {
      run.findings[existingIndex] = finding;
    } else {
      run.findings.push(finding);
    }

    run.severitySummary = summarizeSeverity(run.findings);
    const findingsStage = run.stages.find((stage) => stage.id === "findings");
    if (findingsStage) {
      findingsStage.findingCount = run.findings.length;
    }
    pushStreamEvent(run, "finding", finding);
  });
}

export function updatePersonaMission(runId: string, missionId: string, patch: Partial<PersonaMission>) {
  updateRun(runId, (run) => {
    const mission = run.personaMissions.find((item) => item.id === missionId);
    if (mission) {
      Object.assign(mission, patch);
    }
  });
}

export function addRouteNode(runId: string, routeNode: Run["crawlGraph"][number]) {
  updateRun(runId, (run) => {
    const existing = run.crawlGraph.findIndex((node) => node.url === routeNode.url);
    if (existing >= 0) {
      run.crawlGraph[existing] = routeNode;
    } else {
      run.crawlGraph.push(routeNode);
    }
    updateProgress(run);
  });
}

export function addActionCandidates(runId: string, candidates: ActionCandidate[]) {
  updateRun(runId, (run) => {
    const known = new Set(run.actionCandidates.map((candidate) => candidate.id));
    for (const candidate of candidates) {
      if (!known.has(candidate.id)) {
        run.actionCandidates.push(candidate);
      }
    }
  });
}

export function addProbeExecution(runId: string, probeExecution: ProbeExecution) {
  updateRun(runId, (run) => {
    run.probeExecutions.push(probeExecution);
  });
}

export function updateProbeExecution(runId: string, probeId: string, patch: Partial<ProbeExecution>) {
  updateRun(runId, (run) => {
    const probe = run.probeExecutions.find((item) => item.id === probeId);
    if (probe) {
      Object.assign(probe, patch);
    }
  });
}

export function addAgentStep(runId: string, step: AgentStep) {
  updateRun(runId, (run) => {
    run.steps.push(step);
    run.currentStep = step;
    updatePersonaRunForStep(run, step);
    updateProgress(run);
    pushStreamEvent(run, "step", step);
  });
}

export function updateAgentStep(runId: string, stepId: string, patch: Partial<AgentStep>) {
  updateRun(runId, (run) => {
    const step = run.steps.find((item) => item.id === stepId);
    if (!step) {
      return;
    }
    Object.assign(step, patch);
    run.currentStep = step;
    updateProgress(run);
    pushStreamEvent(run, "step", step);
  });
}

export function addBrowserSnapshot(runId: string, snapshot: BrowserSnapshot) {
  updateRun(runId, (run) => {
    run.snapshots.push(snapshot);
    run.currentSnapshot = snapshot;
    pushStreamEvent(run, "snapshot", snapshot);
  });
}

export function addFindingSignal(runId: string, signal: RunFindingSignal) {
  updateRun(runId, (run) => {
    run.findingSignals.push(signal);
  });
}

export function setRunProgress(runId: string, progress: Partial<RunProgress>) {
  updateRun(runId, (run) => {
    run.progress = {
      ...run.progress,
      ...progress
    };
    pushStreamEvent(run, "run-status", {
      status: run.status,
      progress: run.progress
    });
  });
}

export function setStageStatus(runId: string, stageId: WorkflowStageId, status: StageStatus, blocker?: string) {
  updateRun(runId, (run) => {
    const stage = run.stages.find((item) => item.id === stageId);
    if (!stage) {
      return;
    }

    stage.status = status;
    stage.blocker = blocker;
    pushStreamEvent(run, "run-status", {
      status: run.status,
      progress: run.progress,
      stages: run.stages
    });
  });
}

export function setStageActivity(runId: string, stageId: WorkflowStageId, activeAgents: number) {
  updateRun(runId, (run) => {
    const stage = run.stages.find((item) => item.id === stageId);
    if (stage) {
      stage.activeAgents = activeAgents;
    }
  });
}

export function setRunStatus(runId: string, status: Run["status"]) {
  updateRun(runId, (run) => {
    run.status = status;
    if (terminalStatuses.has(status)) {
      run.completedAt = new Date().toISOString();
      for (const personaRun of run.personaRuns) {
        if (status === "complete" && personaRun.stepsAttempted > 0) {
          personaRun.status = "complete";
        } else if (status === "failed" && personaRun.status === "running") {
          personaRun.status = "blocked";
        }
      }
    }
    pushStreamEvent(run, "run-status", {
      status,
      progress: run.progress
    });
  });
}

function updateRun(runId: string, updater: (run: Run) => void) {
  const run = runs.get(runId);
  if (!run) {
    return;
  }

  updater(run);
  runs.set(runId, run);
}

function buildRunRecord(request: StartRunRequest): Run {
  const selectedModules = playbookModules.filter((module) => request.playbookModules.includes(module.id));
  const selectedPersonas = allPersonas.filter((persona) => request.personas.includes(persona.id));
  const modules = selectedModules.length > 0 ? selectedModules : playbookModules;
  const personas = selectedPersonas.length > 0 ? selectedPersonas : allPersonas;
  const profile = resolveRunProfile(request);
  const testBrief = buildTestBrief(request.testBrief);
  const strategy = testBrief?.generatedStrategy;
  const now = new Date().toISOString();
  const runId = `run_${randomUUID()}`;
  const budget = buildBudget(profile, request, modules.length);

  return {
    id: runId,
    profile,
    testBrief,
    strategy,
    project: {
      id: "project_local",
      name: "Local Shadow run"
    },
    target: {
      id: request.targetId,
      projectId: "project_local",
      name: new URL(request.baseUrl).hostname,
      baseUrl: request.baseUrl,
      environment: request.baseUrl.includes("localhost") ? "preview" : "staging",
      allowedDomains: request.allowedDomains,
      maxDurationMinutes: request.maxDurationMinutes,
      maxSteps: request.maxSteps,
      stagingConfirmed: Boolean(request.stagingConfirmed)
    },
    credentialSet: {
      id: "credential_none",
      targetId: request.targetId,
      label: request.authMode === "credential-vault" ? "Credential vault pending" : "No-auth thorough run",
      accountCount: request.authMode === "credential-vault" ? 1 : 0,
      storage: "encrypted-vault",
      redactionEnabled: true
    },
    loginRecipe: {
      id: request.loginRecipeId,
      credentialSetId: "credential_none",
      name: request.authMode === "credential-vault" ? "Credential vault login recipe" : "No-auth crawl recipe",
      steps: request.authMode === "credential-vault" ? ["Credential vault wiring pending"] : ["Open target URL", "Discover same-origin routes", "Run selected guarded playbook probes"],
      sessionReuse: false
    },
    playbook: {
      ...v1Playbook,
      modules
    },
    personas,
    personaRuns: buildPersonaRuns(personas, modules),
    personaMissions: buildPersonaMissions(personas, modules, profile, strategy),
    stages: buildStages(),
    findings: [],
    events: [
      {
        id: `event_${randomUUID()}`,
        stageId: "target-setup",
        timestamp: now,
        title: "Run accepted",
        detail: `${request.baseUrl} queued for a ${profile === "code-red-guarded" ? "Code Red guarded" : "standard guarded"} run.${strategy ? ` Brief strategy: ${strategy.summary}` : ""}`
      }
    ],
    artifacts: [],
    budget,
    crawlGraph: [],
    actionCandidates: [],
    probeExecutions: [],
    steps: [],
    snapshots: [],
    findingSignals: [],
    streamEvents: [],
    progress: {
      pagesVisited: 0,
      actionsRun: 0,
      modulesCompleted: 0,
      totalModules: modules.length,
      percent: 0
    },
    severitySummary: {
      critical: 0,
      high: 0,
      medium: 0,
      low: 0
    },
    startedAt: now,
    status: "queued"
  };
}

function buildPersonaRuns(personas: typeof allPersonas, modules: typeof playbookModules): PersonaRun[] {
  return personas.map((persona) => ({
    id: `persona_run_${persona.id}`,
    personaId: persona.id,
    moduleIds: modules.filter((module) => module.defaultPersonas.includes(persona.id)).map((module) => module.id),
    status: "queued",
    stepsAttempted: 0,
    findingsRaised: 0
  }));
}

function buildPersonaMissions(personas: typeof allPersonas, modules: typeof playbookModules, profile: RunProfile, strategy?: RunStrategy): PersonaMission[] {
  const selectedPersonaIds = new Set(personas.map((persona) => persona.id));
  const missions: PersonaMission[] = [];

  for (const playbookModule of modules) {
    const modulePersonas = playbookModule.defaultPersonas.filter((personaId) => selectedPersonaIds.has(personaId));
    const personasForModule = modulePersonas.length > 0 ? modulePersonas : [personas[0]?.id].filter(Boolean);
    const probes = profile === "code-red-guarded" ? playbookModule.probes : playbookModule.probes.slice(0, 1);

    for (const probe of probes) {
      const personaId = personasForModule[(missions.length + probe.id.length) % personasForModule.length];
      missions.push({
        id: `mission_${playbookModule.id}_${probe.id}_${personaId}`,
        personaId,
        moduleId: playbookModule.id,
        probeId: probe.id,
        label: probe.label,
        status: "queued",
        stepIds: [],
        findingIds: [],
        priority: strategy?.boostedModules.includes(playbookModule.id) || strategy?.boostedPersonas.includes(personaId) ? 60 : 20
      });
    }
  }

  if (strategy) {
    const boostedPersonas = personas.filter((persona) => strategy.boostedPersonas.includes(persona.id));
    const focusAreas = strategy.focusAreas.filter((focusArea) => focusArea.moduleBoosts.some((moduleId) => modules.some((module) => module.id === moduleId)));
    let repetition = 0;

    for (const focusArea of focusAreas) {
      const repetitions = Math.max(1, strategy.extraMissionRepetitions);
      for (let index = 0; index < repetitions; index += 1) {
        for (const moduleId of focusArea.moduleBoosts) {
          const playbookModule = modules.find((module) => module.id === moduleId);
          if (!playbookModule) {
            continue;
          }
          const probe = playbookModule.probes[index % playbookModule.probes.length];
          const personaPool = boostedPersonas.filter((persona) => focusArea.personaBoosts.includes(persona.id));
          const persona = personaPool[repetition % Math.max(1, personaPool.length)] ?? personas[repetition % personas.length];
          repetition += 1;
          missions.push({
            id: `mission_focus_${focusArea.id}_${playbookModule.id}_${probe.id}_${persona.id}_${index}`,
            personaId: persona.id,
            moduleId: playbookModule.id,
            probeId: probe.id,
            label: `${focusArea.label} focus: ${probe.label}`,
            status: "queued",
            stepIds: [],
            findingIds: [],
            focusAreaId: focusArea.id,
            strategyReason: `${focusArea.label} was prioritized in the test brief.`,
            priority: focusArea.intensity === "extreme" ? 100 : focusArea.intensity === "high" ? 80 : 50
          });
        }
      }
    }
  }

  if (profile === "code-red-guarded") {
    for (const persona of personas) {
      if (missions.some((mission) => mission.personaId === persona.id)) {
        continue;
      }
      const fallbackModule = modules[missions.length % modules.length];
      const fallbackProbe = fallbackModule.probes[0];
      missions.push({
        id: `mission_${fallbackModule.id}_${fallbackProbe.id}_${persona.id}`,
        personaId: persona.id,
        moduleId: fallbackModule.id,
        probeId: fallbackProbe.id,
        label: `${persona.name} coverage pass`,
        status: "queued",
        stepIds: [],
        findingIds: [],
        priority: 10
      });
    }
  }

  return missions.sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));
}

function resolveRunProfile(request: StartRunRequest): RunProfile {
  return request.runProfile ?? (request.mode === "code-red-guarded" ? "code-red-guarded" : "standard");
}

function buildBudget(profile: RunProfile, request: StartRunRequest, moduleCount: number) {
  if (profile === "code-red-guarded") {
    const maxActions = Math.min(700, Math.max(60, request.maxSteps));
    return {
      maxDurationMs: Math.min(15, Math.max(1, request.maxDurationMinutes)) * 60 * 1000,
      maxPages: Math.min(80, Math.max(10, Math.ceil(maxActions / 8))),
      maxActions,
      maxModulePasses: moduleCount,
      maxRouteDepth: 4,
      maxBrowserContexts: 2,
      maxTabs: 3
    };
  }

  return {
    maxDurationMs: Math.min(8, Math.max(1, request.maxDurationMinutes)) * 60 * 1000,
    maxPages: Math.min(40, Math.max(1, request.maxSteps)),
    maxActions: Math.min(300, Math.max(10, request.maxSteps)),
    maxModulePasses: moduleCount,
    maxRouteDepth: 2,
    maxBrowserContexts: 1,
    maxTabs: 1
  };
}

function buildStages(): WorkflowStage[] {
  return [
    {
      id: "target-setup",
      name: "Target Setup",
      description: "URL, authorization, allowed domains, and run limits are validated.",
      status: "complete",
      activeAgents: 0,
      artifactCount: 0,
      findingCount: 0
    },
    {
      id: "auth-access",
      name: "Auth & Access",
      description: "V2 starts with unauthenticated thorough crawling; credential vault wiring comes next.",
      status: "queued",
      activeAgents: 0,
      artifactCount: 0,
      findingCount: 0
    },
    {
      id: "playbook-modules",
      name: "Playbook Modules",
      description: "Selected playbook modules are expanded into crawler probes and safe action candidates.",
      status: "queued",
      activeAgents: 0,
      artifactCount: 0,
      findingCount: 0
    },
    {
      id: "agent-swarm",
      name: "Agent Swarm",
      description: "Playwright crawls same-origin routes, interacts with safe controls, and runs persona missions.",
      status: "queued",
      activeAgents: 0,
      artifactCount: 0,
      findingCount: 0
    },
    {
      id: "evidence-capture",
      name: "Evidence Capture",
      description: "Per-step screenshots, trace, console, and network evidence are attached to findings.",
      status: "queued",
      activeAgents: 0,
      artifactCount: 0,
      findingCount: 0
    },
    {
      id: "findings",
      name: "Findings",
      description: "Step-level signals are aggregated into evidence-bound root-cause findings.",
      status: "queued",
      activeAgents: 0,
      artifactCount: 0,
      findingCount: 0
    }
  ];
}

function pushStreamEvent(run: Run, type: RunStreamEvent["type"], payload: unknown) {
  run.streamEvents.push({
    id: `stream_${randomUUID()}`,
    type,
    createdAt: new Date().toISOString(),
    payload
  });

  if (run.streamEvents.length > 500) {
    run.streamEvents = run.streamEvents.slice(-500);
  }
}

function updatePersonaRunForStep(run: Run, step: AgentStep) {
  const personaRun = run.personaRuns.find((item) => item.personaId === step.personaId);
  if (!personaRun) {
    return;
  }

  personaRun.status = step.status === "failed" ? "blocked" : step.status === "complete" ? "running" : step.status === "skipped" ? "queued" : step.status;
  personaRun.stepsAttempted += step.status === "running" ? 1 : 0;
  personaRun.findingsRaised = run.findings.filter((finding) => (finding.involvedPersonas ?? [finding.personaId]).includes(step.personaId)).length;
}

function updateProgress(run: Run) {
  const budget = run.budget;
  if (!budget) {
    return;
  }

  const pagesVisited = run.crawlGraph.filter((node) => node.visitedAt).length;
  const actionsRun = run.steps.filter((step) => step.status === "complete" || step.status === "failed").length;
  const modulesCompleted = new Set(
    run.probeExecutions.filter((probe) => probe.status === "complete" || probe.status === "failed").map((probe) => probe.moduleId)
  ).size;
  const pageProgress = pagesVisited / Math.max(1, budget.maxPages);
  const actionProgress = actionsRun / Math.max(1, budget.maxActions);
  const moduleProgress = modulesCompleted / Math.max(1, run.progress.totalModules);

  run.progress = {
    pagesVisited,
    actionsRun,
    modulesCompleted,
    totalModules: run.progress.totalModules,
    percent: Math.min(100, Math.round(((pageProgress + actionProgress + moduleProgress) / 3) * 100))
  };
}

function buildRunnerFailureFinding(message: string): Finding {
  return {
    id: `finding_${randomUUID()}`,
    title: "Shadow runner failed before completing the browser smoke run",
    severity: "high",
    confidence: "confirmed",
    affectedFlow: "Runner startup",
    moduleId: "rate-limits-apis",
    personaId: "guarded-malicious-actor",
    impact: "Shadow could not collect browser evidence for this target, so the run needs operator attention.",
    reproSteps: ["Start the run", "Observe the runner failure event in the live stream"],
    evidence: [message],
    artifacts: [],
    tags: ["runner", "playwright", "blocked"],
    dedupeKey: "runner:startup-failure",
    suggestedFix: "Verify Playwright browser installation and target network access, then rerun the smoke execution."
  };
}

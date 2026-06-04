import { randomUUID } from "node:crypto";
import { personas as allPersonas } from "./personas";
import { playbookModules, v1Playbook } from "./playbook";
import { summarizeSeverity } from "./scoring";
import type {
  Artifact,
  Finding,
  PersonaRun,
  Run,
  RunEvent,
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
    void import("./playwright-runner").then(({ runPlaywrightSmoke }) => runPlaywrightSmoke(run.id, request)).catch((error: unknown) => {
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
  updateRun(runId, (run) => {
    run.events.push({
      id: `event_${randomUUID()}`,
      timestamp: new Date().toISOString(),
      ...input
    });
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
    }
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
  const now = new Date().toISOString();
  const runId = `run_${randomUUID()}`;

  return {
    id: runId,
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
      label: request.authMode === "credential-vault" ? "Credential vault pending" : "No-auth smoke run",
      accountCount: request.authMode === "credential-vault" ? 1 : 0,
      storage: "encrypted-vault",
      redactionEnabled: true
    },
    loginRecipe: {
      id: request.loginRecipeId,
      credentialSetId: "credential_none",
      name: request.authMode === "credential-vault" ? "Credential vault login recipe" : "No-auth smoke recipe",
      steps: request.authMode === "credential-vault" ? ["Credential vault wiring pending"] : ["Open target URL"],
      sessionReuse: false
    },
    playbook: {
      ...v1Playbook,
      modules
    },
    personas,
    personaRuns: buildPersonaRuns(personas, modules),
    stages: buildStages(),
    findings: [],
    events: [
      {
        id: `event_${randomUUID()}`,
        stageId: "target-setup",
        timestamp: now,
        title: "Run accepted",
        detail: `${request.baseUrl} queued for a guarded Playwright smoke run.`
      }
    ],
    artifacts: [],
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
      description: "V1 starts with no-auth smoke execution; credential vault wiring comes next.",
      status: "queued",
      activeAgents: 0,
      artifactCount: 0,
      findingCount: 0
    },
    {
      id: "playbook-modules",
      name: "Playbook Modules",
      description: "Selected playbook modules are mapped to the visible target surface.",
      status: "queued",
      activeAgents: 0,
      artifactCount: 0,
      findingCount: 0
    },
    {
      id: "agent-swarm",
      name: "Agent Swarm",
      description: "Playwright opens the target and gathers browser-visible failure signals.",
      status: "queued",
      activeAgents: 0,
      artifactCount: 0,
      findingCount: 0
    },
    {
      id: "evidence-capture",
      name: "Evidence Capture",
      description: "Screenshot, trace, console, and network evidence are attached to findings.",
      status: "queued",
      activeAgents: 0,
      artifactCount: 0,
      findingCount: 0
    },
    {
      id: "findings",
      name: "Findings",
      description: "Browser signals are converted into a prioritized breakage inbox.",
      status: "queued",
      activeAgents: 0,
      artifactCount: 0,
      findingCount: 0
    }
  ];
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

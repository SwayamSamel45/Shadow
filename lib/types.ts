export type Severity = "critical" | "high" | "medium" | "low";
export type Confidence = "confirmed" | "likely" | "needs-review";
export type PersonaId = "confused-user" | "impatient-power-user" | "edge-case-abuser" | "guarded-malicious-actor";
export type PlaybookModuleId =
  | "auth-access"
  | "payments-checkout"
  | "referrals-incentives"
  | "rate-limits-apis"
  | "confused-user-flows"
  | "data-encoding";

export type WorkflowStageId =
  | "target-setup"
  | "auth-access"
  | "playbook-modules"
  | "agent-swarm"
  | "evidence-capture"
  | "findings";

export type StageStatus = "complete" | "running" | "blocked" | "queued";
export type AuthMode = "none" | "credential-vault";

export type Project = {
  id: string;
  name: string;
};

export type Target = {
  id: string;
  projectId: string;
  name: string;
  baseUrl: string;
  environment: "staging" | "preview" | "production";
  allowedDomains: string[];
  maxDurationMinutes: number;
  maxSteps: number;
  stagingConfirmed: boolean;
};

export type CredentialSet = {
  id: string;
  targetId: string;
  label: string;
  accountCount: number;
  storage: "encrypted-vault";
  redactionEnabled: boolean;
};

export type LoginRecipe = {
  id: string;
  credentialSetId: string;
  name: string;
  steps: string[];
  sessionReuse: boolean;
};

export type Persona = {
  id: PersonaId;
  name: string;
  summary: string;
  operatingStyle: string;
  color: "cyan" | "green" | "amber" | "red";
};

export type PlaybookProbe = {
  id: string;
  label: string;
  intent: string;
  expectedEvidence: string[];
  safetyNotes: string[];
};

export type PlaybookModule = {
  id: PlaybookModuleId;
  name: string;
  shortName: string;
  summary: string;
  probes: PlaybookProbe[];
  defaultPersonas: PersonaId[];
  severityWeight: number;
};

export type AttackPlaybook = {
  id: string;
  name: string;
  modules: PlaybookModule[];
  guardrails: string[];
};

export type Artifact = {
  id: string;
  type: "recording" | "trace" | "har" | "console" | "screenshot";
  label: string;
  url: string;
  producedBy: WorkflowStageId;
  createdAt?: string;
};

export type Finding = {
  id: string;
  title: string;
  severity: Severity;
  confidence: Confidence;
  affectedFlow: string;
  moduleId: PlaybookModuleId;
  personaId: PersonaId;
  impact: string;
  reproSteps: string[];
  evidence: string[];
  artifacts: Artifact[];
  tags: string[];
  dedupeKey: string;
  suggestedFix: string;
};

export type WorkflowStage = {
  id: WorkflowStageId;
  name: string;
  description: string;
  status: StageStatus;
  activeAgents: number;
  artifactCount: number;
  findingCount: number;
  blocker?: string;
};

export type PersonaRun = {
  id: string;
  personaId: PersonaId;
  moduleIds: PlaybookModuleId[];
  status: "queued" | "running" | "complete" | "blocked";
  stepsAttempted: number;
  findingsRaised: number;
};

export type RunEvent = {
  id: string;
  stageId: WorkflowStageId;
  timestamp: string;
  title: string;
  detail: string;
  severity?: Severity;
};

export type SeveritySummary = Record<Severity, number>;

export type Run = {
  id: string;
  project: Project;
  target: Target;
  credentialSet: CredentialSet;
  loginRecipe: LoginRecipe;
  playbook: AttackPlaybook;
  personas: Persona[];
  personaRuns: PersonaRun[];
  stages: WorkflowStage[];
  findings: Finding[];
  events: RunEvent[];
  artifacts: Artifact[];
  severitySummary: SeveritySummary;
  startedAt: string;
  completedAt?: string;
  status: "queued" | "running" | "complete" | "blocked" | "failed";
};

export type StartRunRequest = {
  targetId: string;
  baseUrl: string;
  allowedDomains: string[];
  loginRecipeId: string;
  authMode?: AuthMode;
  stagingConfirmed?: boolean;
  authorizationConfirmed?: boolean;
  mode: "guarded-adversarial";
  personas: PersonaId[];
  playbookModules: PlaybookModuleId[];
  maxDurationMinutes: number;
  maxSteps: number;
};

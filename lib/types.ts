export type Severity = "critical" | "high" | "medium" | "low";
export type Confidence = "confirmed" | "likely" | "needs-review";
export type RunProfile = "standard" | "code-red-guarded";
export type FocusIntensity = "normal" | "high" | "extreme";
export type BriefSource = "user" | "ai" | "deterministic";
export type BriefInterpretationStatus = "ready" | "needs_clarification" | "refused" | "fallback";
export type PersonaId =
  | "confused-user"
  | "impatient-power-user"
  | "edge-case-abuser"
  | "guarded-malicious-actor"
  | "first-time-visitor"
  | "returning-session-user"
  | "mobile-user"
  | "keyboard-accessibility-user"
  | "international-user"
  | "low-bandwidth-user"
  | "multi-tab-juggler"
  | "promo-hunter";
export type PlaybookModuleId =
  | "auth-access"
  | "payments-checkout"
  | "referrals-incentives"
  | "rate-limits-apis"
  | "confused-user-flows"
  | "data-encoding"
  | "navigation-routing"
  | "forms-validation"
  | "state-concurrency"
  | "responsive-device"
  | "accessibility-keyboard"
  | "third-party-integrations";

export type WorkflowStageId =
  | "target-setup"
  | "auth-access"
  | "playbook-modules"
  | "agent-swarm"
  | "evidence-capture"
  | "findings";

export type StageStatus = "complete" | "running" | "blocked" | "queued";
export type AuthMode = "none" | "credential-vault";
export type ActionKind = "navigate" | "click" | "form" | "input" | "wait" | "probe";
export type StepStatus = "queued" | "running" | "complete" | "failed" | "skipped";
export type StreamEventType = "run-status" | "step" | "snapshot" | "finding" | "artifact" | "event";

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
  color: "cyan" | "green" | "amber" | "red" | "blue" | "violet" | "slate" | "pink" | "lime" | "orange" | "teal" | "indigo";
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
  rootCauseKey?: string;
  primarySnapshotId?: string;
  evidenceRefs?: EvidenceRef[];
  occurrences?: FindingOccurrence[];
  affectedUrls?: string[];
  involvedPersonas?: PersonaId[];
  involvedModules?: PlaybookModuleId[];
  rawSignalCount?: number;
  focusAreaIds?: string[];
  strategyReason?: string;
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

export type RunBudget = {
  maxDurationMs: number;
  maxPages: number;
  maxActions: number;
  maxModulePasses: number;
  maxRouteDepth: number;
  maxBrowserContexts: number;
  maxTabs: number;
};

export type RouteNode = {
  id: string;
  url: string;
  title: string;
  status?: number;
  depth: number;
  visitedAt?: string;
  linkCount: number;
  formCount: number;
  inputCount: number;
  actionCount: number;
};

export type ActionCandidate = {
  id: string;
  routeId: string;
  kind: ActionKind;
  label: string;
  selector?: string;
  href?: string;
  moduleId?: PlaybookModuleId;
  safe: boolean;
};

export type RunFindingSignal = {
  id: string;
  stepId?: string;
  snapshotId?: string;
  moduleId: PlaybookModuleId;
  personaId: PersonaId;
  title: string;
  detail: string;
  severity: Severity;
  evidence: string[];
  dedupeKey: string;
  rootCauseKey?: string;
  focusAreaIds?: string[];
  strategyReason?: string;
  evidenceRefs?: EvidenceRef[];
  createdAt: string;
};

export type EvidenceRef = {
  id: string;
  kind: "screenshot" | "trace" | "console" | "network" | "dom" | "action";
  artifactId?: string;
  snapshotId?: string;
  stepId?: string;
  url: string;
  label: string;
  detail: string;
};

export type FindingOccurrence = {
  id: string;
  stepId?: string;
  snapshotId?: string;
  personaId: PersonaId;
  moduleId: PlaybookModuleId;
  actionLabel: string;
  url: string;
  evidence: string[];
  evidenceRefs: EvidenceRef[];
  createdAt: string;
};

export type FocusArea = {
  id: string;
  label: string;
  routeHints: string[];
  moduleBoosts: PlaybookModuleId[];
  personaBoosts: PersonaId[];
  intensity: FocusIntensity;
};

export type StrategyHint = {
  id: string;
  kind: "route" | "module" | "persona" | "avoid" | "coverage";
  label: string;
  value: string;
  reason: string;
  focusAreaId?: string;
};

export type RunStrategy = {
  summary: string;
  fullSiteCoverage: boolean;
  focusAreas: FocusArea[];
  boostedModules: PlaybookModuleId[];
  boostedPersonas: PersonaId[];
  preferredRoutePatterns: string[];
  excludedRoutePatterns: string[];
  extraMissionRepetitions: number;
  hints: StrategyHint[];
  createdAt: string;
  source?: BriefSource;
  confidence?: number;
  reasoningSummary?: string;
};

export type TestBrief = {
  productDescription?: string;
  userGoal?: string;
  focusAreas: FocusArea[];
  avoidAreas: string[];
  priorityRoutes: string[];
  riskConcerns: string[];
  customInstructions?: string;
  generatedStrategy?: RunStrategy;
  source?: BriefSource;
  confidence?: number;
  clarifyingQuestions?: string[];
  interpretationStatus?: BriefInterpretationStatus;
};

export type BriefInterpretationResult = {
  status: BriefInterpretationStatus;
  interpretedBrief?: TestBrief;
  clarifyingQuestions: string[];
  confidence: number;
  reasoningSummary: string;
  fallbackUsed: boolean;
};

export type FailureFingerprint = {
  rootCauseKey: string;
  failureClass: string;
  normalizedRoute: string;
  signature: string;
  actionCategory: ActionKind;
};

export type BrowserSnapshot = {
  id: string;
  stepId?: string;
  url: string;
  title: string;
  imageUrl: string;
  artifactId?: string;
  actionLabel: string;
  personaId: PersonaId;
  moduleId: PlaybookModuleId;
  highlight?: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  createdAt: string;
};

export type AgentStep = {
  id: string;
  index: number;
  personaId: PersonaId;
  moduleId: PlaybookModuleId;
  probeId?: string;
  actionKind: ActionKind;
  label: string;
  url: string;
  status: StepStatus;
  startedAt: string;
  completedAt?: string;
  snapshotId?: string;
  signalIds: string[];
  focusAreaId?: string;
  strategyReason?: string;
  priority?: number;
};

export type ProbeExecution = {
  id: string;
  moduleId: PlaybookModuleId;
  personaId: PersonaId;
  probeId: string;
  status: StepStatus;
  startedAt: string;
  completedAt?: string;
  stepIds: string[];
  findingSignalIds: string[];
};

export type PersonaMission = {
  id: string;
  personaId: PersonaId;
  moduleId: PlaybookModuleId;
  probeId: string;
  label: string;
  status: StepStatus;
  startedAt?: string;
  completedAt?: string;
  stepIds: string[];
  findingIds: string[];
  focusAreaId?: string;
  strategyReason?: string;
  priority?: number;
};

export type RunProgress = {
  pagesVisited: number;
  actionsRun: number;
  modulesCompleted: number;
  totalModules: number;
  percent: number;
};

export type RunStreamEvent = {
  id: string;
  type: StreamEventType;
  createdAt: string;
  payload: unknown;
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
  profile: RunProfile;
  testBrief?: TestBrief;
  strategy?: RunStrategy;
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
  budget?: RunBudget;
  crawlGraph: RouteNode[];
  actionCandidates: ActionCandidate[];
  probeExecutions: ProbeExecution[];
  personaMissions: PersonaMission[];
  steps: AgentStep[];
  snapshots: BrowserSnapshot[];
  findingSignals: RunFindingSignal[];
  streamEvents: RunStreamEvent[];
  currentStep?: AgentStep;
  currentSnapshot?: BrowserSnapshot;
  progress: RunProgress;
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
  mode: "guarded-adversarial" | "code-red-guarded";
  runProfile?: RunProfile;
  personas: PersonaId[];
  playbookModules: PlaybookModuleId[];
  maxDurationMinutes: number;
  maxSteps: number;
  testBrief?: TestBrief;
};

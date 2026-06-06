import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import type { BrowserContext, Page, Request, Response } from "playwright";
import {
  addActionCandidates,
  addAgentStep,
  addArtifact,
  addBrowserSnapshot,
  addFinding,
  addFindingSignal,
  addProbeExecution,
  addRouteNode,
  addRunEvent,
  getRun,
  setRunProgress,
  setRunStatus,
  setStageActivity,
  setStageStatus,
  updateAgentStep,
  updatePersonaMission,
  updateProbeExecution
} from "./run-store";
import { isDestructiveAction, isUrlAllowed } from "./safety";
import type {
  ActionCandidate,
  ActionKind,
  AgentStep,
  Artifact,
  BrowserSnapshot,
  EvidenceRef,
  FailureFingerprint,
  Finding,
  FindingOccurrence,
  PersonaMission,
  PersonaId,
  PlaybookModule,
  PlaybookModuleId,
  RouteNode,
  RunBudget,
  RunFindingSignal,
  RunProfile,
  RunStrategy,
  Severity,
  StartRunRequest
} from "./types";

type BrowserSignal = {
  title: string;
  detail: string;
  severity: Severity;
  dedupeKey: string;
  rootCauseKey?: string;
  failureClass?: string;
  actionKind?: ActionKind;
  focusAreaIds?: string[];
  strategyReason?: string;
  evidence: string[];
  evidenceRefs?: EvidenceRef[];
  moduleId: PlaybookModuleId;
  personaId: PersonaId;
  stepId?: string;
  snapshotId?: string;
  createdAt?: string;
};

type RuntimeState = {
  runId: string;
  request: StartRunRequest;
  profile: RunProfile;
  artifactDir: string;
  budget: RunBudget;
  strategy?: RunStrategy;
  signals: BrowserSignal[];
  brokenResponses: Map<string, number>;
  failedRequests: Set<string>;
  consoleErrors: Set<string>;
  seenActionLabels: Map<string, number>;
  seenStateKeys: Map<string, number>;
  screenshotArtifacts: Artifact[];
  traceArtifact?: Artifact;
  stepIndex: number;
  startedAt: number;
  activeStep?: {
    stepId: string;
    moduleId: PlaybookModuleId;
    personaId: PersonaId;
    actionKind: ActionKind;
    label: string;
    focusAreaId?: string;
    strategyReason?: string;
    priority?: number;
  };
};

const defaultPersonaByModule: Record<PlaybookModuleId, PersonaId> = {
  "auth-access": "guarded-malicious-actor",
  "payments-checkout": "impatient-power-user",
  "referrals-incentives": "guarded-malicious-actor",
  "rate-limits-apis": "impatient-power-user",
  "confused-user-flows": "confused-user",
  "data-encoding": "edge-case-abuser",
  "navigation-routing": "first-time-visitor",
  "forms-validation": "confused-user",
  "state-concurrency": "multi-tab-juggler",
  "responsive-device": "mobile-user",
  "accessibility-keyboard": "keyboard-accessibility-user",
  "third-party-integrations": "low-bandwidth-user"
};

export async function runPlaywrightCrawler(runId: string, request: StartRunRequest) {
  const run = getRun(runId);
  if (!run?.budget) {
    return;
  }

  const artifactDir = path.join(process.cwd(), "public", "artifacts", runId);
  await mkdir(artifactDir, { recursive: true });

  const state: RuntimeState = {
    runId,
    request,
    profile: run.profile,
    artifactDir,
    budget: run.budget,
    strategy: run.strategy,
    signals: [],
    brokenResponses: new Map(),
    failedRequests: new Set(),
    consoleErrors: new Set(),
    seenActionLabels: new Map(),
    seenStateKeys: new Map(),
    screenshotArtifacts: [],
    stepIndex: 0,
    startedAt: Date.now(),
    activeStep: undefined
  };

  const { chromium } = await import("playwright");
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: {
      width: 1440,
      height: 960
    },
    recordVideo: undefined
  });

  try {
    setRunStatus(runId, "running");
    setStageStatus(runId, "auth-access", "complete");
    setStageStatus(runId, "playbook-modules", "running");
    addRunEvent(runId, {
      stageId: "playbook-modules",
      title: "Playbook expanded",
      detail: `${run.playbook.modules.length} modules and ${run.personaMissions.length} persona missions will run in ${run.profile === "code-red-guarded" ? "Code Red" : "Standard"} mode.`
    });

    await context.tracing.start({
      screenshots: true,
      snapshots: true,
      sources: false
    });

    const page = await context.newPage();
    attachSignalListeners(context, page, state);

    setStageStatus(runId, "playbook-modules", "complete");
    setStageStatus(runId, "agent-swarm", "running");
    setStageActivity(runId, "agent-swarm", run.profile === "code-red-guarded" ? run.personas.length : Math.min(run.personas.length, 4));

    addRunEvent(runId, {
      stageId: "agent-swarm",
      title: run.profile === "code-red-guarded" ? "Code Red started" : "Thorough crawler started",
      detail: `Budget: ${state.budget.maxPages} pages, ${state.budget.maxActions} actions, ${Math.round(state.budget.maxDurationMs / 60000)} minutes.${state.strategy ? ` Strategy: ${state.strategy.summary}` : ""}`
    });

    await crawlRoutes(page, state, run.playbook.modules);
    await executePersonaMissions(page, state, run.playbook.modules, run.personaMissions);
    await finalizeEvidence(context, state);
    finalizeFindings(state);

    setStageActivity(runId, "agent-swarm", 0);
    setStageStatus(runId, "agent-swarm", "complete");
    setStageStatus(runId, "evidence-capture", "complete");
    setStageStatus(runId, "findings", "complete");
    setRunStatus(runId, "complete");
    addRunEvent(runId, {
      stageId: "findings",
      title: "Run complete",
      detail: `${aggregateSignals(state).length} root-cause findings generated after ${state.stepIndex} crawler actions.`
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Unknown Playwright crawler failure";
    state.signals.push({
      title: "Target could not complete the thorough crawler run",
      detail: message,
      severity: "high",
      dedupeKey: "runner:thorough-crawl-failed",
      evidence: [message],
      moduleId: "rate-limits-apis",
      personaId: "guarded-malicious-actor"
    });
    finalizeFindings(state);
    setStageActivity(runId, "agent-swarm", 0);
    setStageStatus(runId, "agent-swarm", "blocked", message);
    setStageStatus(runId, "findings", "complete");
    setRunStatus(runId, "failed");
    addRunEvent(runId, {
      stageId: "agent-swarm",
      title: "Thorough crawler failed",
      detail: message,
      severity: "high"
    });
  } finally {
    await browser.close();
  }
}

async function crawlRoutes(page: Page, state: RuntimeState, modules: PlaybookModule[]) {
  const queue: Array<{ url: string; depth: number }> = [{ url: state.request.baseUrl, depth: 0 }];
  const visited = new Set<string>();

  while (queue.length > 0 && !isBudgetExhausted(state)) {
    const next = queue.shift();
    if (!next) {
      break;
    }
    if (next.depth > state.budget.maxRouteDepth) {
      continue;
    }

    const normalizedUrl = normalizeUrl(next.url);
    if (
      visited.has(normalizedUrl) ||
      !isUrlAllowed(normalizedUrl, state.request.allowedDomains) ||
      isStrategyExcludedRoute(state, normalizedUrl)
    ) {
      continue;
    }

    const focusArea = matchingFocusArea(state, normalizedUrl);
    visited.add(normalizedUrl);
    await runStep(page, state, {
      actionKind: "navigate",
      label: `${focusArea ? `${focusArea.label} focus: ` : ""}Visit ${new URL(normalizedUrl).pathname || "/"}`,
      moduleId: "confused-user-flows",
      personaId: "confused-user",
      url: normalizedUrl,
      focusAreaId: focusArea?.id,
      strategyReason: focusArea ? `${focusArea.label} matched the user test brief route hints.` : undefined,
      priority: focusArea ? 80 : 20,
      perform: async () => {
        const response = await page.goto(normalizedUrl, {
          waitUntil: "domcontentloaded",
          timeout: 30_000
        });
        await page.waitForLoadState("networkidle", { timeout: 4_000 }).catch(() => undefined);
        await mapCurrentPage(page, state, next.depth, response);
      }
    });

    const candidates = await discoverActionCandidates(page, state, normalizedUrl);
    addActionCandidates(state.runId, candidates);

    for (const href of prioritizeDiscoveredLinks(await discoverSameOriginLinks(page, state), state)) {
      if (queue.length + visited.size >= state.budget.maxPages) {
        break;
      }
      if (
        !visited.has(normalizeUrl(href)) &&
        !isStrategyExcludedRoute(state, href) &&
        next.depth + 1 <= state.budget.maxRouteDepth
      ) {
        queue.push({ url: href, depth: next.depth + 1 });
      }
    }

    await probePageSurface(page, state, modules, candidates.slice(0, 8));
  }
}

async function executePersonaMissions(page: Page, state: RuntimeState, modules: PlaybookModule[], missions: PersonaMission[]) {
  let completedModules = 0;
  const completedModuleIds = new Set<PlaybookModuleId>();
  const fallbackMissions: PersonaMission[] = modules.flatMap((playbookModule) =>
    playbookModule.probes.map((probe) => ({
      id: `mission_${playbookModule.id}_${probe.id}`,
      moduleId: playbookModule.id,
      personaId: defaultPersonaByModule[playbookModule.id],
      probeId: probe.id,
      label: probe.label,
      status: "queued" as const,
      stepIds: [],
      findingIds: []
    }))
  );
  const runnableMissions = missions.length > 0
    ? missions
    : fallbackMissions;

  for (const mission of runnableMissions) {
    if (isBudgetExhausted(state)) {
      break;
    }

    const playbookModule = modules.find((item) => item.id === mission.moduleId);
    const probe = playbookModule?.probes.find((item) => item.id === mission.probeId) ?? playbookModule?.probes[0];
    if (!playbookModule || !probe) {
      continue;
    }

    const probeExecutionId = `probe_${randomUUID()}`;
    updatePersonaMission(state.runId, mission.id, {
      status: "running",
      startedAt: new Date().toISOString(),
      focusAreaId: mission.focusAreaId,
      strategyReason: mission.strategyReason,
      priority: mission.priority
    });
    addProbeExecution(state.runId, {
      id: probeExecutionId,
      moduleId: playbookModule.id,
      personaId: mission.personaId,
      probeId: probe.id,
      status: "running",
      startedAt: new Date().toISOString(),
      stepIds: [],
      findingSignalIds: []
    });

    await runStep(page, state, {
      actionKind: "probe",
      label: mission.label,
      moduleId: playbookModule.id,
      personaId: mission.personaId,
      probeId: probe.id,
      url: page.url(),
      focusAreaId: mission.focusAreaId,
      strategyReason: mission.strategyReason,
      priority: mission.priority,
      perform: async () => {
        await runModuleProbe(page, state, playbookModule, mission.personaId, probe.id, mission.focusAreaId);
      }
    });

    completedModuleIds.add(playbookModule.id);
    completedModules = completedModuleIds.size;
    updateProbeExecution(state.runId, probeExecutionId, {
      status: "complete",
      completedAt: new Date().toISOString()
    });
    updatePersonaMission(state.runId, mission.id, {
      status: "complete",
      completedAt: new Date().toISOString()
    });
    setRunProgress(state.runId, { modulesCompleted: completedModules });
  }
}

async function probePageSurface(page: Page, state: RuntimeState, modules: PlaybookModule[], candidates: ActionCandidate[]) {
  for (const candidate of candidates) {
    if (isBudgetExhausted(state)) {
      return;
    }

    const playbookModule = candidate.moduleId ? modules.find((item) => item.id === candidate.moduleId) : undefined;
    const moduleId = playbookModule?.id ?? "confused-user-flows";
    const personaId = defaultPersonaByModule[moduleId];

    if (candidate.kind === "form") {
      const focusArea = matchingFocusArea(state, page.url());
      await runStep(page, state, {
        actionKind: "form",
        label: `${focusArea ? `${focusArea.label} focus: ` : ""}Probe form: ${candidate.label}`,
        moduleId,
        personaId,
        url: page.url(),
        focusAreaId: focusArea?.id,
        strategyReason: focusArea ? `${focusArea.label} matched the current route while probing forms.` : undefined,
        priority: focusArea ? 70 : 20,
        perform: async () => probeFirstSafeForm(page, state, moduleId, personaId)
      });
      continue;
    }

    if (candidate.kind === "click" && candidate.selector) {
      const selector = candidate.selector;
      const focusArea = matchingFocusArea(state, page.url());
      await runStep(page, state, {
        actionKind: "click",
        label: `${focusArea ? `${focusArea.label} focus: ` : ""}Click ${candidate.label}`,
        moduleId,
        personaId,
        url: page.url(),
        focusAreaId: focusArea?.id,
        strategyReason: focusArea ? `${focusArea.label} matched the current route while probing safe controls.` : undefined,
        priority: focusArea ? 70 : 20,
        perform: async () => safeClick(page, selector)
      });
    }
  }
}

async function runModuleProbe(page: Page, state: RuntimeState, playbookModule: PlaybookModule, personaId: PersonaId, probeId: string, focusAreaId?: string) {
  await navigateToModuleSurface(page, state, playbookModule.id, focusAreaId);

  if (playbookModule.id === "rate-limits-apis") {
    await repeatSafeAction(page, state, playbookModule.id, personaId);
  }

  if (playbookModule.id === "data-encoding") {
    await probeFirstSafeForm(
      page,
      state,
      playbookModule.id,
      personaId,
      "Shadow unicode boundary \u6587\u5b57 \u0442\u0435\u0441\u0442 caf\u00e9 0000"
    );
  }

  if (playbookModule.id === "forms-validation") {
    const value = probeId === "required-field-skip" ? "" : probeId === "invalid-type-pressure" ? "not-a-date @@ invalid.local" : "Shadow partial submit";
    await probeFirstSafeForm(page, state, playbookModule.id, personaId, value);
  }

  if (playbookModule.id === "confused-user-flows") {
    await page.goBack({ waitUntil: "domcontentloaded", timeout: 6_000 }).catch(() => undefined);
    await page.reload({ waitUntil: "domcontentloaded", timeout: 8_000 }).catch(() => undefined);
  }

  if (playbookModule.id === "navigation-routing") {
    await clickMatchingText(page, playbookModule.id);
    await detectNavigationLoop(page, state, playbookModule.id, personaId);
  }

  if (playbookModule.id === "state-concurrency") {
    await repeatSafeAction(page, state, playbookModule.id, personaId);
    await page.reload({ waitUntil: "domcontentloaded", timeout: 8_000 }).catch(() => undefined);
  }

  if (playbookModule.id === "responsive-device") {
    await page.setViewportSize({ width: 390, height: 844 }).catch(() => undefined);
    await page.waitForTimeout(300);
    await inspectResponsiveHealth(page, state, playbookModule.id, personaId);
    await page.setViewportSize({ width: 1440, height: 960 }).catch(() => undefined);
  }

  if (playbookModule.id === "accessibility-keyboard") {
    await probeKeyboardFlow(page, state, playbookModule.id, personaId);
  }

  if (playbookModule.id === "third-party-integrations") {
    await inspectThirdPartyFallback(page, state, playbookModule.id, personaId);
  }

  if (
    playbookModule.id === "payments-checkout" ||
    playbookModule.id === "referrals-incentives" ||
    playbookModule.id === "auth-access"
  ) {
    await clickMatchingText(page, playbookModule.id);
  }
}

async function navigateToModuleSurface(page: Page, state: RuntimeState, moduleId: PlaybookModuleId, focusAreaId?: string) {
  const run = getRun(state.runId);
  const focusArea = focusAreaId ? state.strategy?.focusAreas.find((item) => item.id === focusAreaId) : undefined;
  const focusPattern = focusArea ? routePatternFromHints(focusArea.routeHints) : undefined;
  const modulePattern = moduleRoutePattern(moduleId);
  const surface = run?.crawlGraph
    .filter((node) => !isStrategyExcludedRoute(state, node.url))
    .sort((a, b) => routePriority(b.url, state) - routePriority(a.url, state))
    .find((node) =>
      focusPattern?.test(node.url) ||
      focusPattern?.test(node.title) ||
      modulePattern.test(node.url) ||
      modulePattern.test(node.title)
    );
  if (!surface || normalizeUrl(page.url()) === normalizeUrl(surface.url)) {
    return;
  }
  await page.goto(surface.url, { waitUntil: "domcontentloaded", timeout: 10_000 }).catch(() => undefined);
  await page.waitForLoadState("networkidle", { timeout: 2_000 }).catch(() => undefined);
}

function moduleRoutePattern(moduleId: PlaybookModuleId) {
  switch (moduleId) {
    case "auth-access":
      return /login|admin|account|auth|session/i;
    case "payments-checkout":
      return /checkout|cart|payment|order/i;
    case "referrals-incentives":
      return /referral|refer|reward|promo|coupon/i;
    case "rate-limits-apis":
      return /api|retry|rate/i;
    case "data-encoding":
    case "forms-validation":
      return /profile|form|settings|data/i;
    case "navigation-routing":
      return /navigation|route|missing|blank/i;
    case "state-concurrency":
      return /checkout|state|tab|order/i;
    case "responsive-device":
      return /mobile|device|responsive/i;
    case "accessibility-keyboard":
      return /modal|keyboard|accessibility|focus/i;
    case "third-party-integrations":
      return /third|integration|embed|widget|cdn/i;
    default:
      return /.^/;
  }
}

async function runStep(
  page: Page,
  state: RuntimeState,
  input: {
    actionKind: ActionKind;
    label: string;
    moduleId: PlaybookModuleId;
    personaId: PersonaId;
    probeId?: string;
    url: string;
    focusAreaId?: string;
    strategyReason?: string;
    priority?: number;
    perform: () => Promise<void>;
  }
) {
  const step: AgentStep = {
    id: `step_${randomUUID()}`,
    index: state.stepIndex + 1,
    actionKind: input.actionKind,
    label: input.label,
    moduleId: input.moduleId,
    personaId: input.personaId,
    probeId: input.probeId,
    url: input.url,
    status: "running",
    startedAt: new Date().toISOString(),
    signalIds: [],
    focusAreaId: input.focusAreaId,
    strategyReason: input.strategyReason,
    priority: input.priority
  };
  state.stepIndex += 1;
  addAgentStep(state.runId, step);

  try {
    state.activeStep = {
      stepId: step.id,
      moduleId: input.moduleId,
      personaId: input.personaId,
      actionKind: input.actionKind,
      label: input.label,
      focusAreaId: input.focusAreaId,
      strategyReason: input.strategyReason,
      priority: input.priority
    };
    await input.perform();
    await checkPageHealth(page, state, step.id, input.moduleId, input.personaId);
    const snapshot = await captureSnapshot(page, state, step);
    const stepSignals = bindSignalsToSnapshot(state, step.id, snapshot, input.label, input.actionKind);
    updateAgentStep(state.runId, step.id, {
      status: "complete",
      completedAt: new Date().toISOString(),
      snapshotId: snapshot.id,
      signalIds: stepSignals.map((signal) => signal.dedupeKey)
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Unknown action failure";
    const signal = createSignal({
      stepId: step.id,
      moduleId: input.moduleId,
      personaId: input.personaId,
      title: "Crawler action failed",
      detail: `${input.label}: ${message}`,
      severity: "medium",
      dedupeKey: `action-failed:${input.moduleId}:${input.label}:${page.url()}`,
      evidence: [message],
      focusAreaIds: input.focusAreaId ? [input.focusAreaId] : undefined,
      strategyReason: input.strategyReason
    });
    state.signals.push(signal);
    addFindingSignal(state.runId, signalToFindingSignal(signal));
    const snapshot = await captureSnapshot(page, state, step).catch(() => undefined);
    const stepSignals = snapshot ? bindSignalsToSnapshot(state, step.id, snapshot, input.label, input.actionKind) : [signal];
    updateAgentStep(state.runId, step.id, {
      status: "failed",
      completedAt: new Date().toISOString(),
      snapshotId: snapshot?.id,
      signalIds: stepSignals.map((item) => item.dedupeKey)
    });
  } finally {
    state.activeStep = undefined;
  }

  setRunProgress(state.runId, {
    actionsRun: state.stepIndex
  });
}

async function mapCurrentPage(page: Page, state: RuntimeState, depth: number, response: Response | null | undefined) {
  const title = await page.title().catch(() => "");
  const url = normalizeUrl(page.url());
  const linkCount = await page.locator("a[href]").count().catch(() => 0);
  const formCount = await page.locator("form").count().catch(() => 0);
  const inputCount = await page.locator("input, textarea, select").count().catch(() => 0);
  const buttonCount = await page.locator("button, [role=button], input[type=submit]").count().catch(() => 0);

  const routeNode: RouteNode = {
    id: stableId("route", url),
    url,
    title,
    status: response?.status(),
    depth,
    visitedAt: new Date().toISOString(),
    linkCount,
    formCount,
    inputCount,
    actionCount: buttonCount + formCount + linkCount
  };
  addRouteNode(state.runId, routeNode);
  setRunProgress(state.runId, {
    pagesVisited: getRun(state.runId)?.crawlGraph.filter((node) => node.visitedAt).length ?? 0
  });
  addRunEvent(state.runId, {
    stageId: "agent-swarm",
    title: "Route mapped",
    detail: `${url} exposed ${linkCount} links, ${formCount} forms, ${inputCount} inputs, and ${buttonCount} buttons.`
  });
}

async function discoverSameOriginLinks(page: Page, state: RuntimeState) {
  const links = await page.locator("a[href]").evaluateAll((elements) =>
    elements
      .map((element) => (element as HTMLAnchorElement).href)
      .filter(Boolean)
  );

  return links
    .map((href) => normalizeUrl(href))
    .filter((href) => isUrlAllowed(href, state.request.allowedDomains))
    .filter((href) => !href.includes("#"))
    .slice(0, 80);
}

async function discoverActionCandidates(page: Page, state: RuntimeState, routeUrl: string): Promise<ActionCandidate[]> {
  const routeId = stableId("route", normalizeUrl(routeUrl));
  const buttonCandidates = await page.locator("button, [role=button], input[type=submit]").evaluateAll((elements) =>
    elements.slice(0, 12).map((element, index) => ({
      index,
      text: ((element.textContent ?? "") || (element as HTMLInputElement).value || (element.getAttribute("aria-label") ?? "")).trim()
    }))
  );
  const formCount = await page.locator("form").count().catch(() => 0);

  const candidates: ActionCandidate[] = [];
  for (const button of buttonCandidates) {
    const label = button.text || `button ${button.index + 1}`;
    if (isDestructiveAction(label)) {
      continue;
    }

    candidates.push({
      id: stableId("action", `${routeUrl}:button:${button.index}:${label}`),
      routeId,
      kind: "click",
      label,
      selector: `button, [role=button], input[type=submit] >> nth=${button.index}`,
      moduleId: inferModuleFromText(label),
      safe: true
    });
  }

  for (let index = 0; index < Math.min(formCount, 4); index += 1) {
    candidates.push({
      id: stableId("action", `${routeUrl}:form:${index}`),
      routeId,
      kind: "form",
      label: `form ${index + 1}`,
      selector: `form >> nth=${index}`,
      moduleId: "data-encoding",
      safe: true
    });
  }

  return candidates;
}

async function checkPageHealth(page: Page, state: RuntimeState, stepId: string, moduleId: PlaybookModuleId, personaId: PersonaId) {
  const title = await page.title().catch(() => "");
  const bodyText = (await page.locator("body").innerText({ timeout: 2_500 }).catch(() => "")).trim();
  const visibleErrorText = await page
    .locator("text=/error|failed|exception|not found|invalid|try again|something went wrong/i")
    .first()
    .textContent({ timeout: 1_000 })
    .catch(() => "");

  if (!title.trim()) {
    pushSignal(state, {
      stepId,
      moduleId,
      personaId,
      title: "Page loaded without a document title",
      detail: "The target did not expose a title after a crawler action.",
      severity: "low",
      dedupeKey: `page:title-missing:${page.url()}`,
      evidence: ["document.title was empty"]
    });
  }

  if (bodyText.length < 16) {
    pushSignal(state, {
      stepId,
      moduleId,
      personaId,
      title: "Page appears blank or nearly blank",
      detail: "Visible body text was too short after an action.",
      severity: "medium",
      dedupeKey: `page:blank:${page.url()}`,
      evidence: [`Visible body text length: ${bodyText.length}`]
    });
  }

  if (visibleErrorText?.trim()) {
    pushSignal(state, {
      stepId,
      moduleId,
      personaId,
      title: "Visible error state detected",
      detail: visibleErrorText.trim().slice(0, 220),
      severity: "medium",
      dedupeKey: `visible-error:${page.url()}:${visibleErrorText.trim().slice(0, 80)}`,
      evidence: [visibleErrorText.trim()]
    });
  }

  if (/\/admin\b/i.test(page.url()) && !/denied|unauthorized|login|required|forbidden/i.test(bodyText)) {
    pushSignal(state, {
      stepId,
      moduleId: "auth-access",
      personaId,
      title: "Restricted-looking admin route exposed browser content",
      detail: "A direct admin route rendered content without a visible login, denial, or authorization recovery state.",
      severity: "high",
      dedupeKey: `auth-admin-exposed:${page.url()}`,
      evidence: [`Admin route body preview: ${bodyText.slice(0, 120)}`],
      failureClass: "access-control",
      actionKind: "navigate"
    });
  }
}

async function captureSnapshot(page: Page, state: RuntimeState, step: AgentStep): Promise<BrowserSnapshot> {
  setStageStatus(state.runId, "evidence-capture", "running");
  const fileName = `step-${String(step.index).padStart(3, "0")}.png`;
  const screenshotPath = path.join(state.artifactDir, fileName);
  await page.screenshot({
    path: screenshotPath,
    fullPage: false
  });
  const artifact = addArtifact(state.runId, {
    type: "screenshot",
    label: fileName,
    url: `/artifacts/${state.runId}/${fileName}`,
    producedBy: "evidence-capture"
  });
  state.screenshotArtifacts.push(artifact);

  const snapshot: BrowserSnapshot = {
    id: `snapshot_${randomUUID()}`,
    stepId: step.id,
    url: page.url(),
    title: await page.title().catch(() => ""),
    imageUrl: artifact.url,
    artifactId: artifact.id,
    actionLabel: step.label,
    personaId: step.personaId,
    moduleId: step.moduleId,
    createdAt: new Date().toISOString()
  };
  addBrowserSnapshot(state.runId, snapshot);
  return snapshot;
}

function bindSignalsToSnapshot(
  state: RuntimeState,
  stepId: string,
  snapshot: BrowserSnapshot,
  actionLabel: string,
  actionKind: ActionKind
) {
  const matchedSignals = state.signals.filter((signal) => signal.stepId === stepId);
  for (const signal of matchedSignals) {
    signal.snapshotId = snapshot.id;
    signal.actionKind = signal.actionKind ?? actionKind;
    signal.rootCauseKey = signal.rootCauseKey ?? buildRootCauseKey(signal, snapshot.url, actionKind);
    signal.evidenceRefs = [
      ...(signal.evidenceRefs ?? []),
      {
        id: `evidence_${randomUUID()}`,
        kind: "screenshot",
        artifactId: snapshot.artifactId,
        snapshotId: snapshot.id,
        stepId,
        url: snapshot.url,
        label: actionLabel,
        detail: `Screenshot captured after "${actionLabel}".`
      }
    ];
  }

  return matchedSignals;
}

async function finalizeEvidence(context: BrowserContext, state: RuntimeState) {
  const tracePath = path.join(state.artifactDir, "trace.zip");
  await context.tracing.stop({ path: tracePath });
  state.traceArtifact = addArtifact(state.runId, {
    type: "trace",
    label: "trace.zip",
    url: `/artifacts/${state.runId}/trace.zip`,
    producedBy: "evidence-capture"
  });
  addRunEvent(state.runId, {
    stageId: "evidence-capture",
    title: "Evidence captured",
    detail: `${state.screenshotArtifacts.length} live snapshots and a Playwright trace were attached.`
  });
}

function finalizeFindings(state: RuntimeState) {
  for (const signalGroup of aggregateSignals(state)) {
    const finding = signalGroupToFinding(signalGroup, state);
    addFinding(state.runId, finding);
  }
}

function attachSignalListeners(context: BrowserContext, page: Page, state: RuntimeState) {
  context.on("requestfailed", (requestFailure: Request) => {
    const key = requestFailure.url();
    if (state.failedRequests.has(key)) {
      return;
    }
    state.failedRequests.add(key);
    pushSignal(state, {
      moduleId: "rate-limits-apis",
      personaId: "impatient-power-user",
      title: "Network request failed in browser",
      detail: requestFailure.url(),
      severity: "medium",
      dedupeKey: `request-failed:${requestFailure.url()}`,
      evidence: [`${requestFailure.method()} ${requestFailure.url()} failed: ${requestFailure.failure()?.errorText ?? "unknown"}`],
      failureClass: "network-failure",
      actionKind: "probe"
    });
  });

  context.on("response", (response: Response) => {
    const status = response.status();
    if (status < 400) {
      return;
    }
    const key = `${status}:${response.url()}`;
    const count = state.brokenResponses.get(key) ?? 0;
    state.brokenResponses.set(key, count + 1);
    pushSignal(state, {
      moduleId: "rate-limits-apis",
      personaId: "guarded-malicious-actor",
      title: status >= 500 ? "Server error response observed" : "Client error response observed",
      detail: `${status} ${response.url()}`,
      severity: status >= 500 ? "high" : "medium",
      dedupeKey: `response-error:${key}`,
      rootCauseKey: `${status >= 500 ? "server-error" : "client-error"}:${status}:${normalizeRoute(response.url())}`,
      evidence: [`${status} response from ${response.url()}`, `Observed ${count + 1} time(s)`],
      failureClass: status >= 500 ? "server-error" : "client-error",
      actionKind: "probe"
    });
  });

  page.on("console", (message) => {
    if (message.type() !== "error") {
      return;
    }
    const text = message.text();
    if (state.consoleErrors.has(text)) {
      return;
    }
    state.consoleErrors.add(text);
    pushSignal(state, {
      moduleId: "data-encoding",
      personaId: "edge-case-abuser",
      title: "Browser console error detected",
      detail: text.slice(0, 220),
      severity: "medium",
      dedupeKey: `console-error:${text.slice(0, 120)}`,
      evidence: [`Console error: ${text}`],
      failureClass: "console-error",
      actionKind: "probe"
    });
  });

  void context.route("**/*", async (route) => {
    const requestedUrl = route.request().url();
    const resourceType = route.request().resourceType();

    if (resourceType === "document" && !isUrlAllowed(requestedUrl, state.request.allowedDomains)) {
      pushSignal(state, {
        title: "External document navigation was blocked",
        detail: `Blocked navigation to ${requestedUrl}`,
        severity: "medium",
        dedupeKey: `external-navigation:${requestedUrl}`,
        evidence: [`Blocked document request: ${requestedUrl}`],
        moduleId: "auth-access",
        personaId: "guarded-malicious-actor",
        failureClass: "external-navigation",
        actionKind: "navigate"
      });
      await route.abort();
      return;
    }

    await route.continue();
  });
}

async function probeFirstSafeForm(
  page: Page,
  state: RuntimeState,
  moduleId: PlaybookModuleId,
  personaId: PersonaId,
  value = "Shadow boundary test"
) {
  const form = page.locator("form").first();
  if ((await form.count().catch(() => 0)) === 0) {
    return;
  }

  const inputs = form.locator("input:not([type=hidden]), textarea");
  const count = Math.min(await inputs.count().catch(() => 0), 4);
  for (let index = 0; index < count; index += 1) {
    const input = inputs.nth(index);
    const type = (await input.getAttribute("type").catch(() => "")) ?? "";
    if (["file", "password", "email"].includes(type.toLowerCase())) {
      continue;
    }
    await input.fill(value).catch(() => undefined);
  }

  const submit = form.locator("button[type=submit], input[type=submit], button").first();
  if ((await submit.count().catch(() => 0)) > 0) {
    await submit.click({ timeout: 2_500 }).catch(() => undefined);
    await page.waitForTimeout(650);
  }

  const stillVisible = await form.isVisible().catch(() => false);
  if (stillVisible) {
    pushSignal(state, {
      moduleId,
      personaId,
      title: "Form submission did not produce a clear recovery or success state",
      detail: "A safe form probe submitted boundary input, but the form remained visible without obvious progress.",
      severity: "medium",
      dedupeKey: `form:dead-end:${page.url()}`,
      evidence: [`Form remained visible at ${page.url()}`]
    });
  }
}

async function repeatSafeAction(page: Page, state: RuntimeState, moduleId: PlaybookModuleId, personaId: PersonaId) {
  const button = page.locator("button, [role=button], input[type=submit]").first();
  if ((await button.count().catch(() => 0)) === 0) {
    return;
  }
  const label = ((await button.textContent().catch(() => "")) ?? "first button").trim();
  if (isDestructiveAction(label)) {
    return;
  }

  for (let index = 0; index < 3; index += 1) {
    await button.click({ timeout: 2_000 }).catch(() => undefined);
    await page.waitForTimeout(250);
  }

  const key = `${page.url()}:${label}`;
  const count = (state.seenActionLabels.get(key) ?? 0) + 3;
  state.seenActionLabels.set(key, count);
  if (count >= 3) {
    pushSignal(state, {
      moduleId,
      personaId,
      title: "Repeated safe action did not expose visible throttling or disable state",
      detail: `Clicked "${label}" repeatedly without observing an obvious disabled, loading, or throttled state.`,
      severity: "medium",
      dedupeKey: `duplicate-action:${key}`,
      evidence: [`Repeated "${label}" ${count} times at ${page.url()}`]
    });
  }
}

async function detectNavigationLoop(page: Page, state: RuntimeState, moduleId: PlaybookModuleId, personaId: PersonaId) {
  const url = normalizeUrl(page.url());
  const count = (state.seenStateKeys.get(url) ?? 0) + 1;
  state.seenStateKeys.set(url, count);
  if (count >= 3) {
    pushSignal(state, {
      moduleId,
      personaId,
      title: "Repeated navigation state detected",
      detail: `The crawler returned to ${url} repeatedly during navigation probes.`,
      severity: "medium",
      dedupeKey: `navigation-loop:${url}`,
      evidence: [`Repeated route state ${count} times at ${url}`],
      failureClass: "navigation-loop",
      actionKind: "probe"
    });
  }
}

async function inspectResponsiveHealth(page: Page, state: RuntimeState, moduleId: PlaybookModuleId, personaId: PersonaId) {
  const metrics = await page.evaluate(() => {
    const body = document.body;
    const html = document.documentElement;
    const horizontalOverflow = Math.max(body.scrollWidth, html.scrollWidth) - window.innerWidth;
    const tinyTargets = Array.from(document.querySelectorAll("button, a, input, [role=button]")).filter((element) => {
      const rect = element.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 && (rect.width < 36 || rect.height < 32);
    }).length;
    const stickyOverlap = Array.from(document.querySelectorAll("*")).filter((element) => {
      const style = getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return (style.position === "fixed" || style.position === "sticky") && rect.height > window.innerHeight * 0.22;
    }).length;
    return { horizontalOverflow, tinyTargets, stickyOverlap };
  }).catch(() => ({ horizontalOverflow: 0, tinyTargets: 0, stickyOverlap: 0 }));

  if (metrics.horizontalOverflow > 24 || metrics.tinyTargets > 0 || metrics.stickyOverlap > 0) {
    pushSignal(state, {
      moduleId,
      personaId,
      title: "Mobile viewport usability issue detected",
      detail: `Mobile viewport exposed overflow ${metrics.horizontalOverflow}px, ${metrics.tinyTargets} tiny target(s), and ${metrics.stickyOverlap} large sticky overlay(s).`,
      severity: metrics.horizontalOverflow > 80 || metrics.stickyOverlap > 0 ? "medium" : "low",
      dedupeKey: `responsive:${normalizeUrl(page.url())}`,
      evidence: [
        `Horizontal overflow: ${metrics.horizontalOverflow}px`,
        `Tiny targets: ${metrics.tinyTargets}`,
        `Large sticky overlays: ${metrics.stickyOverlap}`
      ],
      failureClass: "responsive-layout",
      actionKind: "probe"
    });
  }
}

async function probeKeyboardFlow(page: Page, state: RuntimeState, moduleId: PlaybookModuleId, personaId: PersonaId) {
  for (let index = 0; index < 6; index += 1) {
    await page.keyboard.press("Tab").catch(() => undefined);
    await page.waitForTimeout(80);
  }

  const focusState = await page.evaluate(() => {
    const active = document.activeElement;
    if (!active || active === document.body) {
      return { hasFocus: false, label: "body" };
    }
    const rect = active.getBoundingClientRect();
    const label = active.textContent?.trim() || active.getAttribute("aria-label") || active.getAttribute("name") || active.tagName.toLowerCase();
    return {
      hasFocus: rect.width > 0 && rect.height > 0,
      label
    };
  }).catch(() => ({ hasFocus: false, label: "unknown" }));

  await page.keyboard.press("Escape").catch(() => undefined);
  const trapText = await page
    .locator("text=/focus trap|cannot escape|keyboard trap/i")
    .first()
    .textContent({ timeout: 1_000 })
    .catch(() => "");

  if (!focusState.hasFocus || trapText?.trim()) {
    pushSignal(state, {
      moduleId,
      personaId,
      title: "Keyboard focus recovery issue detected",
      detail: trapText?.trim() || "Keyboard tabbing did not land on a visible interactive element.",
      severity: "medium",
      dedupeKey: `keyboard-focus:${normalizeUrl(page.url())}`,
      evidence: [`Focused element after tabbing: ${focusState.label}`, trapText?.trim() || "No visible focus target"],
      failureClass: "keyboard-accessibility",
      actionKind: "probe"
    });
  }
}

async function inspectThirdPartyFallback(page: Page, state: RuntimeState, moduleId: PlaybookModuleId, personaId: PersonaId) {
  const emptyIntegration = await page
    .locator("text=/failed embed|missing script|third-party failed|integration unavailable|cdn failed|payment widget unavailable/i")
    .first()
    .textContent({ timeout: 1_000 })
    .catch(() => "");

  const emptyFrames = await page.locator("iframe").count().catch(() => 0);
  if (emptyIntegration?.trim() || emptyFrames > 0) {
    pushSignal(state, {
      moduleId,
      personaId,
      title: "Third-party integration fallback issue detected",
      detail: emptyIntegration?.trim() || "The page exposes iframe/embed surfaces that need graceful fallback verification.",
      severity: emptyIntegration?.trim() ? "medium" : "low",
      dedupeKey: `third-party:${normalizeUrl(page.url())}:${emptyIntegration?.slice(0, 40) ?? emptyFrames}`,
      evidence: [emptyIntegration?.trim() || `Iframe count: ${emptyFrames}`],
      failureClass: "integration-fallback",
      actionKind: "probe"
    });
  }
}

async function clickMatchingText(page: Page, moduleId: PlaybookModuleId) {
  const pattern = moduleId === "payments-checkout"
    ? /checkout|cart|pay|subscribe|buy|coupon|promo/i
    : moduleId === "referrals-incentives"
      ? /refer|invite|reward|coupon|promo|code/i
      : moduleId === "navigation-routing"
        ? /broken|missing|blank|redirect|deep|nav|route/i
        : /login|sign in|account|profile|settings|logout|admin/i;
  const locator = page.locator("a, button").filter({ hasText: pattern }).first();
  if ((await locator.count().catch(() => 0)) === 0) {
    return;
  }
  const label = ((await locator.textContent().catch(() => "")) ?? "").trim();
  if (isDestructiveAction(label)) {
    return;
  }
  await locator.click({ timeout: 3_000 }).catch(() => undefined);
  await page.waitForLoadState("domcontentloaded", { timeout: 4_000 }).catch(() => undefined);
}

async function safeClick(page: Page, selector: string) {
  const locator = page.locator(selector).first();
  const text = ((await locator.textContent().catch(() => "")) ?? "").trim();
  if (isDestructiveAction(text)) {
    return;
  }
  await locator.click({ timeout: 2_500 }).catch(() => undefined);
  await page.waitForTimeout(450);
}

function pushSignal(state: RuntimeState, signal: BrowserSignal) {
  const completeSignal = createSignal({
    ...signal,
    stepId: signal.stepId ?? state.activeStep?.stepId,
    moduleId: signal.moduleId ?? state.activeStep?.moduleId,
    personaId: signal.personaId ?? state.activeStep?.personaId,
    actionKind: signal.actionKind ?? state.activeStep?.actionKind,
    focusAreaIds: signal.focusAreaIds ?? (state.activeStep?.focusAreaId ? [state.activeStep.focusAreaId] : undefined),
    strategyReason: signal.strategyReason ?? state.activeStep?.strategyReason
  });
  state.signals.push(completeSignal);
  addFindingSignal(state.runId, signalToFindingSignal(completeSignal));
}

function createSignal(signal: BrowserSignal): BrowserSignal {
  return {
    ...signal,
    createdAt: signal.createdAt ?? new Date().toISOString(),
    failureClass: signal.failureClass ?? inferFailureClass(signal.title),
    rootCauseKey: signal.rootCauseKey ?? buildRootCauseKey(signal, signal.detail, signal.actionKind ?? "probe")
  };
}

function signalToFindingSignal(signal: BrowserSignal): RunFindingSignal {
  return {
    id: `signal_${randomUUID()}`,
    stepId: signal.stepId,
    snapshotId: signal.snapshotId,
    moduleId: signal.moduleId,
    personaId: signal.personaId,
    title: signal.title,
    detail: signal.detail,
    severity: signal.severity,
    evidence: signal.evidence,
    dedupeKey: signal.dedupeKey,
    rootCauseKey: signal.rootCauseKey,
    focusAreaIds: signal.focusAreaIds,
    strategyReason: signal.strategyReason,
    evidenceRefs: signal.evidenceRefs,
    createdAt: new Date().toISOString()
  };
}

type SignalGroup = {
  rootCauseKey: string;
  signals: BrowserSignal[];
};

function signalGroupToFinding(group: SignalGroup, state: RuntimeState): Finding {
  const run = getRun(state.runId);
  const sortedSignals = [...group.signals].sort((a, b) => severityRank(b.severity) - severityRank(a.severity));
  const primarySignal = sortedSignals[0];
  const matchingStep = primarySignal.stepId ? run?.steps.find((step) => step.id === primarySignal.stepId) : undefined;
  const occurrences = group.signals.map((signal) => signalToOccurrence(signal, state));
  const affectedUrls = unique(occurrences.map((occurrence) => occurrence.url));
  const involvedPersonas = unique(occurrences.map((occurrence) => occurrence.personaId));
  const involvedModules = unique(occurrences.map((occurrence) => occurrence.moduleId));
  const focusAreaIds = unique(group.signals.flatMap((signal) => signal.focusAreaIds ?? []));
  const strategyReason = unique(group.signals.map((signal) => signal.strategyReason).filter(Boolean) as string[])[0];
  const evidenceRefs = uniqueEvidenceRefs(occurrences.flatMap((occurrence) => occurrence.evidenceRefs));
  const artifacts = artifactsForEvidenceRefs(state, evidenceRefs);
  if (state.traceArtifact) {
    artifacts.push(state.traceArtifact);
  }
  const primarySnapshotId = occurrences.find((occurrence) => occurrence.snapshotId)?.snapshotId;
  const reproPath = buildReproPath(state, primarySignal.stepId);

  return {
    id: `finding_${randomUUID()}`,
    title: primarySignal.title,
    severity: primarySignal.severity,
    confidence: "confirmed",
    affectedFlow: matchingStep?.label ?? "Crawler-discovered flow",
    moduleId: primarySignal.moduleId,
    personaId: primarySignal.personaId,
    impact: `${primarySignal.detail}${occurrences.length > 1 ? ` (${occurrences.length} observed occurrences across ${affectedUrls.length} route(s).)` : ""}${focusAreaIds.length > 0 ? " Found in a user-prioritized area." : ""}`,
    reproSteps: reproPath,
    evidence: unique(group.signals.flatMap((signal) => signal.evidence)),
    artifacts,
    tags: ["code-red", primarySignal.moduleId, ...involvedPersonas, ...focusAreaIds.map((focusAreaId) => `focus:${focusAreaId}`)],
    dedupeKey: group.rootCauseKey,
    rootCauseKey: group.rootCauseKey,
    primarySnapshotId,
    evidenceRefs,
    occurrences,
    affectedUrls,
    involvedPersonas,
    involvedModules,
    rawSignalCount: group.signals.length,
    focusAreaIds,
    strategyReason,
    suggestedFix: "Open the exact occurrence screenshot and trace, replay the affected action path, and fix the root cause server-side and client-side before rerunning Code Red."
  };
}

function signalToOccurrence(signal: BrowserSignal, state: RuntimeState): FindingOccurrence {
  const run = getRun(state.runId);
  const step = signal.stepId ? run?.steps.find((item) => item.id === signal.stepId) : undefined;
  const snapshot = signal.snapshotId ? run?.snapshots.find((item) => item.id === signal.snapshotId) : undefined;
  const url = snapshot?.url ?? step?.url ?? signal.detail;
  return {
    id: `occurrence_${randomUUID()}`,
    stepId: signal.stepId,
    snapshotId: signal.snapshotId,
    personaId: signal.personaId,
    moduleId: signal.moduleId,
    actionLabel: step?.label ?? state.activeStep?.label ?? signal.title,
    url,
    evidence: signal.evidence,
    evidenceRefs: signal.evidenceRefs ?? [],
    createdAt: signal.createdAt ?? new Date().toISOString()
  };
}

function buildReproPath(state: RuntimeState, stepId?: string) {
  const run = getRun(state.runId);
  if (!run) {
    return ["Start a guarded thorough run.", "Open the generated finding evidence."];
  }

  const targetIndex = stepId ? run.steps.findIndex((step) => step.id === stepId) : run.steps.length - 1;
  const steps = run.steps.slice(0, Math.max(1, targetIndex + 1)).slice(-6);
  return steps.map((step) => `${step.label} at ${step.url}`);
}

function aggregateSignals(state: RuntimeState): SignalGroup[] {
  const groups = new Map<string, BrowserSignal[]>();
  for (const signal of state.signals) {
    if (!hasConcreteEvidence(signal)) {
      continue;
    }
    const key = signal.rootCauseKey ?? buildRootCauseKey(signal, signal.detail, signal.actionKind ?? "probe");
    groups.set(key, [...(groups.get(key) ?? []), signal]);
  }

  return [...groups.entries()]
    .map(([rootCauseKey, signals]) => ({ rootCauseKey, signals }))
    .sort((a, b) => severityRank(b.signals[0]?.severity ?? "low") - severityRank(a.signals[0]?.severity ?? "low"))
    .slice(0, 50);
}

function hasConcreteEvidence(signal: BrowserSignal) {
  return signal.evidence.length > 0 || Boolean(signal.snapshotId) || Boolean(signal.evidenceRefs?.length);
}

function buildRootCauseKey(signal: BrowserSignal, urlLike: string, actionKind: ActionKind): string {
  const fingerprint = buildFailureFingerprint(signal, urlLike, actionKind);
  return [
    fingerprint.failureClass,
    fingerprint.normalizedRoute,
    fingerprint.signature,
    fingerprint.actionCategory
  ].join(":");
}

function buildFailureFingerprint(signal: BrowserSignal, urlLike: string, actionKind: ActionKind): FailureFingerprint {
  return {
    rootCauseKey: "",
    failureClass: signal.failureClass ?? inferFailureClass(signal.title),
    normalizedRoute: normalizeRoute(urlLike),
    signature: normalizeSignature(signal.detail || signal.title),
    actionCategory: actionKind
  };
}

function inferFailureClass(title: string) {
  if (/server error|500/i.test(title)) {
    return "server-error";
  }
  if (/client error|404|not found/i.test(title)) {
    return "client-error";
  }
  if (/console/i.test(title)) {
    return "console-error";
  }
  if (/blank/i.test(title)) {
    return "blank-state";
  }
  if (/form/i.test(title)) {
    return "form-dead-end";
  }
  if (/duplicate|repeated/i.test(title)) {
    return "duplicate-action";
  }
  if (/keyboard|focus|escape/i.test(title)) {
    return "keyboard-accessibility";
  }
  if (/mobile|viewport|responsive|overlap/i.test(title)) {
    return "responsive-layout";
  }
  if (/third|embed|script|dependency/i.test(title)) {
    return "integration-fallback";
  }
  return "browser-signal";
}

function normalizeRoute(value: string) {
  try {
    const url = new URL(value);
    return url.pathname.replace(/[0-9a-f-]{8,}/gi, ":id") || "/";
  } catch {
    return value.split("?")[0].slice(0, 80).replace(/\d+/g, ":n");
  }
}

function normalizeSignature(value: string) {
  return value
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, "url")
    .replace(/\d{3,}/g, "n")
    .replace(/[^a-z0-9:-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 90);
}

function severityRank(severity: Severity) {
  return {
    critical: 4,
    high: 3,
    medium: 2,
    low: 1
  }[severity];
}

function unique<T extends string>(values: T[]): T[] {
  return [...new Set(values.filter(Boolean))];
}

function uniqueEvidenceRefs(refs: EvidenceRef[]) {
  const seen = new Set<string>();
  return refs.filter((ref) => {
    const key = `${ref.kind}:${ref.artifactId ?? ""}:${ref.snapshotId ?? ""}:${ref.detail}`;
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}

function artifactsForEvidenceRefs(state: RuntimeState, refs: EvidenceRef[]) {
  const run = getRun(state.runId);
  const artifactIds = new Set(refs.map((ref) => ref.artifactId).filter(Boolean));
  return run?.artifacts.filter((artifact) => artifactIds.has(artifact.id)) ?? [];
}

function prioritizeDiscoveredLinks(links: string[], state: RuntimeState) {
  return [...links].sort((a, b) => routePriority(b, state) - routePriority(a, state));
}

function routePriority(url: string, state: RuntimeState) {
  if (!state.strategy) {
    return 0;
  }

  if (isStrategyExcludedRoute(state, url)) {
    return -100;
  }

  const focusArea = matchingFocusArea(state, url);
  const directRouteMatch = state.strategy.preferredRoutePatterns.some((pattern) => routePatternFromHints([pattern]).test(url));
  return (focusArea ? 50 : 0) + (directRouteMatch ? 25 : 0);
}

function matchingFocusArea(state: RuntimeState, value: string) {
  return state.strategy?.focusAreas.find((focusArea) => routePatternFromHints(focusArea.routeHints).test(value));
}

function isStrategyExcludedRoute(state: RuntimeState, value: string) {
  if (!state.strategy?.excludedRoutePatterns.length) {
    return false;
  }
  return routePatternFromHints(state.strategy.excludedRoutePatterns).test(value);
}

function routePatternFromHints(hints: string[]) {
  if (hints.length === 0) {
    return /.^/;
  }
  return new RegExp(hints.map((hint) => escapeRegExp(hint.replace(/^\//, ""))).join("|"), "i");
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function isBudgetExhausted(state: RuntimeState) {
  const run = getRun(state.runId);
  const pagesVisited = run?.crawlGraph.filter((node) => node.visitedAt).length ?? 0;
  return (
    Date.now() - state.startedAt > state.budget.maxDurationMs ||
    pagesVisited >= state.budget.maxPages ||
    state.stepIndex >= state.budget.maxActions
  );
}

function inferModuleFromText(text: string): PlaybookModuleId {
  if (/checkout|cart|pay|subscribe|buy|coupon|promo/i.test(text)) {
    return "payments-checkout";
  }
  if (/refer|invite|reward/i.test(text)) {
    return "referrals-incentives";
  }
  if (/login|sign in|account|profile|settings|logout/i.test(text)) {
    return "auth-access";
  }
  if (/mobile|viewport|touch|sticky|responsive/i.test(text)) {
    return "responsive-device";
  }
  if (/modal|focus|escape|keyboard|tab/i.test(text)) {
    return "accessibility-keyboard";
  }
  if (/third|embed|script|cdn|integration/i.test(text)) {
    return "third-party-integrations";
  }
  if (/broken|missing|blank|redirect|route|link|deep/i.test(text)) {
    return "navigation-routing";
  }
  if (/form|validate|required|field|input/i.test(text)) {
    return "forms-validation";
  }
  if (/tab|state|sync|duplicate/i.test(text)) {
    return "state-concurrency";
  }
  if (/save|submit|retry|refresh/i.test(text)) {
    return "rate-limits-apis";
  }
  return "confused-user-flows";
}

function stableId(prefix: string, value: string) {
  return `${prefix}_${Buffer.from(value).toString("base64url").slice(0, 36)}`;
}

function normalizeUrl(value: string) {
  const url = new URL(value);
  url.hash = "";
  return url.toString();
}

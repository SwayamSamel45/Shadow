import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import {
  addArtifact,
  addFinding,
  addRunEvent,
  getRun,
  setRunStatus,
  setStageActivity,
  setStageStatus
} from "./run-store";
import { isUrlAllowed } from "./safety";
import type { Artifact, Finding, Severity, StartRunRequest } from "./types";

type Signal = {
  title: string;
  detail: string;
  severity: Severity;
  dedupeKey: string;
  evidence: string[];
};

export async function runPlaywrightSmoke(runId: string, request: StartRunRequest) {
  const run = getRun(runId);
  if (!run) {
    return;
  }

  setRunStatus(runId, "running");
  setStageStatus(runId, "auth-access", "complete");
  setStageStatus(runId, "playbook-modules", "running");
  addRunEvent(runId, {
    stageId: "playbook-modules",
    title: "Playbook mapped",
    detail: `${request.playbookModules.length} modules selected for first browser-visible smoke execution.`
  });

  const artifactDir = path.join(process.cwd(), "public", "artifacts", runId);
  await mkdir(artifactDir, { recursive: true });

  const { chromium } = await import("playwright");
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: {
      width: 1440,
      height: 960
    }
  });

  const signals: Signal[] = [];
  let screenshotArtifact: Artifact | undefined;
  let traceArtifact: Artifact | undefined;

  try {
    setStageStatus(runId, "playbook-modules", "complete");
    setStageStatus(runId, "agent-swarm", "running");
    setStageActivity(runId, "agent-swarm", 1);
    addRunEvent(runId, {
      stageId: "agent-swarm",
      title: "Browser launched",
      detail: "Playwright opened an isolated Chromium session for the target."
    });

    await context.tracing.start({
      screenshots: true,
      snapshots: true,
      sources: false
    });

    const page = await context.newPage();

    await context.route("**/*", async (route) => {
      const requestedUrl = route.request().url();
      const resourceType = route.request().resourceType();

      if (resourceType === "document" && !isUrlAllowed(requestedUrl, request.allowedDomains)) {
        signals.push({
          title: "External document navigation was blocked",
          detail: `Blocked navigation to ${requestedUrl}`,
          severity: "medium",
          dedupeKey: `external-navigation:${requestedUrl}`,
          evidence: [`Blocked document request: ${requestedUrl}`]
        });
        await route.abort();
        return;
      }

      await route.continue();
    });

    page.on("console", (message) => {
      if (message.type() !== "error") {
        return;
      }

      signals.push({
        title: "Browser console error detected",
        detail: message.text().slice(0, 220),
        severity: "medium",
        dedupeKey: `console-error:${message.text().slice(0, 120)}`,
        evidence: [`Console ${message.type()}: ${message.text()}`]
      });
    });

    page.on("requestfailed", (requestFailure) => {
      signals.push({
        title: "Network request failed in browser",
        detail: requestFailure.url(),
        severity: "medium",
        dedupeKey: `request-failed:${requestFailure.url()}`,
        evidence: [`${requestFailure.method()} ${requestFailure.url()} failed: ${requestFailure.failure()?.errorText ?? "unknown"}`]
      });
    });

    page.on("response", (response) => {
      const status = response.status();
      if (status < 400) {
        return;
      }

      signals.push({
        title: status >= 500 ? "Server error response observed" : "Client error response observed",
        detail: `${status} ${response.url()}`,
        severity: status >= 500 ? "high" : "medium",
        dedupeKey: `response-error:${status}:${response.url()}`,
        evidence: [`${status} response from ${response.url()}`]
      });
    });

    const response = await page.goto(request.baseUrl, {
      waitUntil: "domcontentloaded",
      timeout: 30_000
    });

    const status = response?.status();
    addRunEvent(runId, {
      stageId: "agent-swarm",
      title: "Target loaded",
      detail: status ? `Main document responded with HTTP ${status}.` : "Main document loaded without a response object."
    });

    await page.waitForLoadState("networkidle", { timeout: 8_000 }).catch(() => {
      addRunEvent(runId, {
        stageId: "agent-swarm",
        title: "Network did not fully settle",
        detail: "Continuing with captured browser state after the network-idle budget expired.",
        severity: "medium"
      });
    });

    const pageTitle = await page.title();
    const bodyText = (await page.locator("body").innerText({ timeout: 4_000 }).catch(() => "")).trim();
    const formCount = await page.locator("form").count().catch(() => 0);
    const linkCount = await page.locator("a[href]").count().catch(() => 0);
    const inputCount = await page.locator("input, textarea, select").count().catch(() => 0);

    addRunEvent(runId, {
      stageId: "agent-swarm",
      title: "Surface mapped",
      detail: `${linkCount} links, ${formCount} forms, and ${inputCount} inputs discovered on the landing state.`
    });

    if (!pageTitle.trim()) {
      signals.push({
        title: "Page loaded without a document title",
        detail: "The target did not expose a title in the browser smoke run.",
        severity: "low",
        dedupeKey: "page:title-missing",
        evidence: ["document.title was empty"]
      });
    }

    if (bodyText.length < 16) {
      signals.push({
        title: "Page appears blank or nearly blank",
        detail: "The target body had too little visible text after load.",
        severity: "medium",
        dedupeKey: "page:blank-body",
        evidence: [`Visible body text length: ${bodyText.length}`]
      });
    }

    setStageStatus(runId, "evidence-capture", "running");
    const screenshotPath = path.join(artifactDir, "landing-state.png");
    await page.screenshot({
      path: screenshotPath,
      fullPage: true
    });
    screenshotArtifact = addArtifact(runId, {
      type: "screenshot",
      label: "landing-state.png",
      url: `/artifacts/${runId}/landing-state.png`,
      producedBy: "evidence-capture"
    });

    const tracePath = path.join(artifactDir, "trace.zip");
    await context.tracing.stop({ path: tracePath });
    traceArtifact = addArtifact(runId, {
      type: "trace",
      label: "trace.zip",
      url: `/artifacts/${runId}/trace.zip`,
      producedBy: "evidence-capture"
    });

    addRunEvent(runId, {
      stageId: "evidence-capture",
      title: "Evidence captured",
      detail: "Screenshot and Playwright trace were attached to the run."
    });

    const artifacts = [screenshotArtifact, traceArtifact].filter(Boolean) as Artifact[];
    for (const signal of dedupeSignals(signals)) {
      addFinding(runId, signalToFinding(signal, artifacts));
    }

    setStageActivity(runId, "agent-swarm", 0);
    setStageStatus(runId, "agent-swarm", "complete");
    setStageStatus(runId, "evidence-capture", "complete");
    setStageStatus(runId, "findings", "complete");
    setRunStatus(runId, "complete");
    addRunEvent(runId, {
      stageId: "findings",
      title: "Run complete",
      detail: `${dedupeSignals(signals).length} browser-visible findings generated from the first real execution.`
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Unknown Playwright failure";
    const artifacts = [screenshotArtifact, traceArtifact].filter(Boolean) as Artifact[];
    addFinding(
      runId,
      signalToFinding(
        {
          title: "Target could not complete the browser smoke run",
          detail: message,
          severity: "high",
          dedupeKey: "runner:target-smoke-failed",
          evidence: [message]
        },
        artifacts
      )
    );
    setStageActivity(runId, "agent-swarm", 0);
    setStageStatus(runId, "agent-swarm", "blocked", message);
    setStageStatus(runId, "evidence-capture", artifacts.length > 0 ? "complete" : "blocked", artifacts.length > 0 ? undefined : message);
    setStageStatus(runId, "findings", "complete");
    setRunStatus(runId, "failed");
    addRunEvent(runId, {
      stageId: "agent-swarm",
      title: "Browser smoke run failed",
      detail: message,
      severity: "high"
    });
  } finally {
    await browser.close();
  }
}

function dedupeSignals(signals: Signal[]) {
  const seen = new Map<string, Signal>();
  for (const signal of signals) {
    if (!seen.has(signal.dedupeKey)) {
      seen.set(signal.dedupeKey, signal);
    }
  }

  return [...seen.values()].slice(0, 12);
}

function signalToFinding(signal: Signal, artifacts: Artifact[]): Finding {
  return {
    id: `finding_${randomUUID()}`,
    title: signal.title,
    severity: signal.severity,
    confidence: "confirmed",
    affectedFlow: "Initial browser smoke",
    moduleId: signal.severity === "high" ? "rate-limits-apis" : "confused-user-flows",
    personaId: signal.severity === "high" ? "guarded-malicious-actor" : "confused-user",
    impact: signal.detail,
    reproSteps: ["Start a guarded run for the target URL.", "Wait for the Playwright browser smoke stage.", "Open the attached screenshot or trace evidence."],
    evidence: signal.evidence,
    artifacts,
    tags: ["playwright-smoke", "real-target"],
    dedupeKey: signal.dedupeKey,
    suggestedFix: "Inspect the attached trace and browser signal, then harden the failing page state before enabling deeper persona playbooks."
  };
}

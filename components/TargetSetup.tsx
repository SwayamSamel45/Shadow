"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Bot, CheckCircle2, ClipboardList, Flame, Globe2, KeyRound, Loader2, Lock, MessageSquareText, Play, Radar, ShieldCheck, Sparkles } from "lucide-react";
import { AppHeader } from "./AppHeader";
import { personas } from "@/lib/personas";
import { playbookModules } from "@/lib/playbook";
import { buildTestBrief, focusAreaCatalog } from "@/lib/test-brief";
import type { AuthMode, BriefInterpretationResult, FocusArea, PlaybookModuleId, RunProfile, StartRunRequest, TestBrief } from "@/lib/types";

function getDomain(value: string) {
  try {
    return new URL(value).hostname;
  } catch {
    return "";
  }
}

function createBrowserId(prefix: string) {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}_${crypto.randomUUID()}`;
  }

  return `${prefix}_${Date.now()}`;
}

export function TargetSetup() {
  const router = useRouter();
  const [targetUrl, setTargetUrl] = useState("");
  const [authMode] = useState<AuthMode>("none");
  const [runProfile, setRunProfile] = useState<RunProfile>("code-red-guarded");
  const [selectedModules, setSelectedModules] = useState<PlaybookModuleId[]>(playbookModules.map((module) => module.id));
  const [productDescription, setProductDescription] = useState("");
  const [userGoal, setUserGoal] = useState("");
  const [selectedFocusAreaIds, setSelectedFocusAreaIds] = useState<string[]>([]);
  const [priorityRoutes, setPriorityRoutes] = useState("");
  const [avoidAreas, setAvoidAreas] = useState("");
  const [riskConcerns, setRiskConcerns] = useState("");
  const [customInstructions, setCustomInstructions] = useState("");
  const [briefResult, setBriefResult] = useState<BriefInterpretationResult | null>(null);
  const [clarificationAnswer, setClarificationAnswer] = useState("");
  const [isInterpretingBrief, setIsInterpretingBrief] = useState(false);
  const [stagingConfirmed, setStagingConfirmed] = useState(false);
  const [authorizationConfirmed, setAuthorizationConfirmed] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const allowedDomain = useMemo(() => getDomain(targetUrl), [targetUrl]);
  const canSubmit = Boolean(allowedDomain && stagingConfirmed && authorizationConfirmed && selectedModules.length > 0 && !isSubmitting);

  async function startRun() {
    setError(null);
    setIsSubmitting(true);

    const currentBrief = briefResult?.interpretedBrief ?? buildCurrentBrief();
    const payload: StartRunRequest = {
      targetId: createBrowserId("target"),
      baseUrl: targetUrl,
      allowedDomains: [allowedDomain],
      loginRecipeId: "login_no_auth_smoke",
      authMode,
      stagingConfirmed,
      authorizationConfirmed,
      mode: runProfile === "code-red-guarded" ? "code-red-guarded" : "guarded-adversarial",
      runProfile,
      personas: personas.map((persona) => persona.id),
      playbookModules: selectedModules,
      maxDurationMinutes: runProfile === "code-red-guarded" ? 15 : 8,
      maxSteps: runProfile === "code-red-guarded" ? 700 : 250,
      testBrief: currentBrief
    };

    try {
      const response = await fetch("/api/runs", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
      });

      const body = await response.json();

      if (!response.ok) {
        setError(body.errors?.join(" ") ?? "Shadow could not start this run.");
        return;
      }

      router.push(`/runs/${body.run.id}/live`);
    } catch (runError) {
      setError(runError instanceof Error ? runError.message : "Shadow could not start this run.");
    } finally {
      setIsSubmitting(false);
    }
  }

  function toggleModule(moduleId: PlaybookModuleId) {
    setSelectedModules((current) =>
      current.includes(moduleId) ? current.filter((item) => item !== moduleId) : [...current, moduleId]
    );
  }

  function toggleFocusArea(focusAreaId: string) {
    setSelectedFocusAreaIds((current) =>
      current.includes(focusAreaId) ? current.filter((item) => item !== focusAreaId) : [...current, focusAreaId]
    );
  }

  function buildCurrentBrief(extraInstructions?: string): TestBrief | undefined {
    return buildTestBrief({
      productDescription,
      userGoal,
      focusAreas: focusAreaCatalog.filter((focusArea) => selectedFocusAreaIds.includes(focusArea.id)).map(stripFocusTemplate),
      avoidAreas: splitLinesOrCommas(avoidAreas),
      priorityRoutes: splitLinesOrCommas(priorityRoutes),
      riskConcerns: splitLinesOrCommas(riskConcerns),
      customInstructions: [customInstructions, extraInstructions].filter(Boolean).join("\n\n")
    });
  }

  async function generateStrategy(extraInstructions?: string) {
    setError(null);
    setIsInterpretingBrief(true);

    try {
      const response = await fetch("/api/briefs/interpret", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(buildCurrentBrief(extraInstructions) ?? {})
      });
      const body = (await response.json()) as { ok: boolean; result?: BriefInterpretationResult; errors?: string[] };
      if (!response.ok || !body.result) {
        setError(body.errors?.join(" ") ?? "Shadow could not interpret this brief.");
        return;
      }
      setBriefResult(body.result);
      setClarificationAnswer("");
    } catch (briefError) {
      setError(briefError instanceof Error ? briefError.message : "Shadow could not interpret this brief.");
    } finally {
      setIsInterpretingBrief(false);
    }
  }

  return (
    <main className="app-shell setup-page">
      <AppHeader />

      <section className="target-stage" aria-labelledby="setup-title">
        <div className="target-window">
          <div className="window-chrome">
            <span />
            <span />
            <span />
            <strong>target</strong>
          </div>
          <div className="target-entry">
            <p className="eyebrow">
              <Radar size={16} />
              New guarded run
            </p>
            <h2 id="setup-title">Enter the staging URL Shadow should test.</h2>
            <p>
              Shadow opens the site in Playwright, streams backend events, captures step evidence, and groups real
              browser-visible failures into a root-cause inbox.
            </p>

            <label className="url-label" htmlFor="target-url">
              Target URL
            </label>
            <div className="url-row">
              <Globe2 size={20} />
              <input
                id="target-url"
                placeholder="https://staging.yourapp.com"
                type="url"
                value={targetUrl}
                onChange={(event) => setTargetUrl(event.target.value)}
              />
              <button className="button primary" type="button" disabled={!canSubmit} onClick={startRun}>
                <Play size={16} />
                {isSubmitting ? "Starting" : "Run"}
              </button>
            </div>

            <div className="domain-preview">
              <span>Allowed domain</span>
              <strong>{allowedDomain || "Waiting for URL"}</strong>
            </div>

            {error ? <p className="inline-error">{error}</p> : null}
          </div>
        </div>

        <div className="setup-options" aria-label="Run setup options">
          <article className="option-panel wide">
            <h3>
              <Flame size={18} />
              Run profile
            </h3>
            <div className="profile-picker" role="tablist" aria-label="Run profile">
              <button
                className={`profile-card ${runProfile === "standard" ? "selected" : ""}`}
                type="button"
                onClick={() => setRunProfile("standard")}
              >
                <span>Standard</span>
                <strong>Fast guarded crawl</strong>
                <small>Smaller budget for quick checks.</small>
              </button>
              <button
                className={`profile-card ${runProfile === "code-red-guarded" ? "selected" : ""}`}
                type="button"
                onClick={() => setRunProfile("code-red-guarded")}
              >
                <span>Code Red</span>
                <strong>All personas, all probes</strong>
                <small>Deep staging-safe adversarial run.</small>
              </button>
            </div>
          </article>

          <article className="option-panel">
            <h3>
              <ShieldCheck size={18} />
              Safety confirmation
            </h3>
            <label className="check-row">
              <input
                type="checkbox"
                checked={stagingConfirmed}
                onChange={(event) => setStagingConfirmed(event.target.checked)}
              />
              <span>This is a staging, preview, localhost, or otherwise owned test target.</span>
            </label>
            <label className="check-row">
              <input
                type="checkbox"
                checked={authorizationConfirmed}
                onChange={(event) => setAuthorizationConfirmed(event.target.checked)}
              />
              <span>I am authorized to run guarded browser testing against this target.</span>
            </label>
          </article>

          <article className="option-panel">
            <h3>
              <KeyRound size={18} />
              Auth mode
            </h3>
            <div className="auth-choice active">
              <Lock size={16} />
              <span>
                <strong>No-auth guarded run</strong>
                Credential vault support is still a later backend slice.
              </span>
            </div>
          </article>

          <article className="option-panel wide">
            <h3>
              <MessageSquareText size={18} />
              Product test brief
            </h3>
            <div className="brief-grid">
              <label>
                <span>What does this product do?</span>
                <textarea
                  value={productDescription}
                  onChange={(event) => setProductDescription(event.target.value)}
                  placeholder="Example: B2B SaaS dashboard for teams to manage subscriptions, invoices, and customer seats."
                  rows={3}
                />
              </label>
              <label>
                <span>What should Shadow optimize for?</span>
                <textarea
                  value={userGoal}
                  onChange={(event) => setUserGoal(event.target.value)}
                  placeholder="Example: Test the whole website, but spend extra time on login and pricing."
                  rows={3}
                />
              </label>
            </div>
            <div className="brief-chip-grid" aria-label="Brief focus areas">
              {focusAreaCatalog.map((focusArea) => (
                <button
                  className={`brief-chip ${selectedFocusAreaIds.includes(focusArea.id) ? "selected" : ""}`}
                  key={focusArea.id}
                  type="button"
                  onClick={() => toggleFocusArea(focusArea.id)}
                >
                  <CheckCircle2 size={14} />
                  {focusArea.label}
                </button>
              ))}
            </div>
            <div className="brief-grid three">
              <label>
                <span>Priority routes</span>
                <input
                  value={priorityRoutes}
                  onChange={(event) => setPriorityRoutes(event.target.value)}
                  placeholder="/login, /pricing, /checkout"
                />
              </label>
              <label>
                <span>Avoid or deprioritize</span>
                <input
                  value={avoidAreas}
                  onChange={(event) => setAvoidAreas(event.target.value)}
                  placeholder="checkout, billing, destructive flows"
                />
              </label>
              <label>
                <span>Risk concerns</span>
                <input
                  value={riskConcerns}
                  onChange={(event) => setRiskConcerns(event.target.value)}
                  placeholder="duplicate submits, stale sessions"
                />
              </label>
            </div>
            <label className="brief-full">
              <span>Custom agent instructions</span>
              <textarea
                value={customInstructions}
                onChange={(event) => setCustomInstructions(event.target.value)}
                placeholder="Test everything, but focus more on login and pricing. Try broken inputs, refresh/back button, duplicate submits, and mobile layout."
                rows={4}
              />
            </label>
            <div className="brief-actions">
              <button className="button secondary" type="button" disabled={isInterpretingBrief} onClick={() => generateStrategy()}>
                {isInterpretingBrief ? <Loader2 className="spin" size={16} /> : <Sparkles size={16} />}
                {isInterpretingBrief ? "Generating" : "Generate strategy"}
              </button>
              {briefResult ? <BriefStatus result={briefResult} /> : null}
            </div>
            {briefResult ? (
              <StrategyPreview
                result={briefResult}
                clarificationAnswer={clarificationAnswer}
                onClarificationAnswer={setClarificationAnswer}
                onApplyClarification={() => generateStrategy(`Clarification answers: ${clarificationAnswer}`)}
                isInterpreting={isInterpretingBrief}
              />
            ) : null}
          </article>

          <article className="option-panel wide">
            <h3>
              <ClipboardList size={18} />
              V3 playbook modules
            </h3>
            <div className="playbook-picker">
              {playbookModules.map((module) => (
                <button
                  className={`playbook-toggle ${selectedModules.includes(module.id) ? "selected" : ""}`}
                  key={module.id}
                  type="button"
                  onClick={() => toggleModule(module.id)}
                >
                  <CheckCircle2 size={16} />
                  <span>
                    <strong>{module.shortName}</strong>
                    {module.summary}
                  </span>
                </button>
              ))}
            </div>
          </article>

          <article className="option-panel">
            <h3>
              <Bot size={18} />
              Personas queued
            </h3>
            <ul className="compact-list">
              {personas.map((persona) => (
                <li key={persona.id}>{persona.name}</li>
              ))}
            </ul>
          </article>
        </div>
      </section>
    </main>
  );
}

function splitLinesOrCommas(value: string) {
  return value
    .split(/[\n,]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function stripFocusTemplate(focusArea: FocusArea): FocusArea {
  return {
    id: focusArea.id,
    label: focusArea.label,
    routeHints: focusArea.routeHints,
    moduleBoosts: focusArea.moduleBoosts,
    personaBoosts: focusArea.personaBoosts,
    intensity: focusArea.intensity
  };
}

function BriefStatus({ result }: { result: BriefInterpretationResult }) {
  const label = result.fallbackUsed
    ? "Rule-based fallback"
    : result.status === "needs_clarification"
      ? "Needs clarification"
      : result.confidence < 0.6
        ? "Low confidence"
        : "AI interpreted";
  return (
    <span className={`brief-status ${result.fallbackUsed ? "fallback" : result.status}`}>
      {label} / {Math.round(result.confidence * 100)}%
    </span>
  );
}

function StrategyPreview({
  result,
  clarificationAnswer,
  onClarificationAnswer,
  onApplyClarification,
  isInterpreting
}: {
  result: BriefInterpretationResult;
  clarificationAnswer: string;
  onClarificationAnswer: (value: string) => void;
  onApplyClarification: () => void;
  isInterpreting: boolean;
}) {
  const brief = result.interpretedBrief;
  const strategy = brief?.generatedStrategy;
  return (
    <div className="strategy-preview">
      <div>
        <span>Strategy preview</span>
        <strong>{strategy?.summary ?? result.reasoningSummary}</strong>
        <p>{strategy?.reasoningSummary ?? result.reasoningSummary}</p>
      </div>
      <div className="strategy-preview-grid">
        <PreviewList title="Focus areas" values={brief?.focusAreas.map((focusArea) => focusArea.label) ?? []} />
        <PreviewList title="Boosted modules" values={strategy?.boostedModules ?? []} />
        <PreviewList title="Boosted personas" values={strategy?.boostedPersonas ?? []} />
        <PreviewList title="Priority routes" values={strategy?.preferredRoutePatterns ?? []} />
        <PreviewList title="Avoid/deprioritize" values={strategy?.excludedRoutePatterns ?? []} />
      </div>
      {result.clarifyingQuestions.length > 0 ? (
        <div className="clarification-panel">
          <strong>Clarifying questions</strong>
          <ul>
            {result.clarifyingQuestions.map((question) => (
              <li key={question}>{question}</li>
            ))}
          </ul>
          <textarea
            value={clarificationAnswer}
            onChange={(event) => onClarificationAnswer(event.target.value)}
            placeholder="Answer any questions here, then regenerate the strategy."
            rows={3}
          />
          <button className="button secondary" type="button" disabled={!clarificationAnswer.trim() || isInterpreting} onClick={onApplyClarification}>
            {isInterpreting ? <Loader2 className="spin" size={16} /> : <Sparkles size={16} />}
            Apply answers
          </button>
        </div>
      ) : null}
    </div>
  );
}

function PreviewList({ title, values }: { title: string; values: string[] }) {
  return (
    <div>
      <span>{title}</span>
      <strong>{values.length > 0 ? values.slice(0, 5).join(", ") : "None"}</strong>
    </div>
  );
}

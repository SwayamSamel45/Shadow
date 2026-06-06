"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, MessageSquareText, Play, Sparkles } from "lucide-react";
import { ShadowAppShell } from "./ShadowAppShell";
import { buildTestBrief, focusAreaCatalog } from "@/lib/test-brief";
import { personas } from "@/lib/personas";
import { playbookModules } from "@/lib/playbook";
import { readPendingRunSetup, writePendingRunSetup } from "@/lib/pending-run-setup";
import type { BriefInterpretationResult, FocusArea, PersonaId, PlaybookModuleId, StartRunRequest, TestBrief } from "@/lib/types";

function createBrowserId(prefix: string) {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}_${crypto.randomUUID()}`;
  }

  return `${prefix}_${Date.now()}`;
}

export function ProductBriefStep() {
  const router = useRouter();
  const [setup, setSetup] = useState<ReturnType<typeof readPendingRunSetup>>(null);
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
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const pendingSetup = readPendingRunSetup();
    if (!pendingSetup) {
      router.replace("/");
      return;
    }
    setSetup(pendingSetup);
  }, [router]);

  if (!setup) {
    return (
      <ShadowAppShell activeStep="brief" runStatus="loading setup">
        <section className="empty-state">
          <Loader2 className="spin" size={24} />
          <h2>Loading setup</h2>
          <p>Shadow is checking the target setup before opening the brief.</p>
        </section>
      </ShadowAppShell>
    );
  }

  const currentSetup = setup;

  function toggleFocusArea(focusAreaId: string) {
    setSelectedFocusAreaIds((current) =>
      current.includes(focusAreaId) ? current.filter((item) => item !== focusAreaId) : [...current, focusAreaId]
    );
  }

  function toggleModule(moduleId: PlaybookModuleId) {
    const updated = currentSetup.selectedModules.includes(moduleId)
      ? currentSetup.selectedModules.filter((item) => item !== moduleId)
      : [...currentSetup.selectedModules, moduleId];
    const nextSetup = { ...currentSetup, selectedModules: updated };
    setSetup(nextSetup);
    writePendingRunSetup(nextSetup);
  }

  function togglePersona(personaId: PersonaId) {
    const updated = currentSetup.selectedPersonas.includes(personaId)
      ? currentSetup.selectedPersonas.filter((item) => item !== personaId)
      : [...currentSetup.selectedPersonas, personaId];
    const nextSetup = { ...currentSetup, selectedPersonas: updated };
    setSetup(nextSetup);
    writePendingRunSetup(nextSetup);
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

  async function startRun() {
    setError(null);
    setIsSubmitting(true);

    const currentBrief = briefResult?.interpretedBrief ?? buildCurrentBrief();
    const payload: StartRunRequest = {
      targetId: createBrowserId("target"),
      baseUrl: currentSetup.targetUrl,
      allowedDomains: [currentSetup.allowedDomain],
      loginRecipeId: "login_no_auth_smoke",
      authMode: "none",
      stagingConfirmed: currentSetup.stagingConfirmed,
      authorizationConfirmed: currentSetup.authorizationConfirmed,
      mode: currentSetup.runProfile === "code-red-guarded" ? "code-red-guarded" : "guarded-adversarial",
      runProfile: currentSetup.runProfile,
      personas: safeSelectedPersonas,
      playbookModules: safeSelectedModules,
      maxDurationMinutes: currentSetup.runProfile === "code-red-guarded" ? 15 : 8,
      maxSteps: currentSetup.runProfile === "code-red-guarded" ? 700 : 250,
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

  const safeSelectedModules = currentSetup.selectedModules.filter((moduleId) => playbookModules.some((module) => module.id === moduleId));
  const safeSelectedPersonas = currentSetup.selectedPersonas.filter((personaId) => personas.some((persona) => persona.id === personaId));
  const canStart = safeSelectedModules.length > 0 && safeSelectedPersonas.length > 0 && !isSubmitting;

  return (
    <ShadowAppShell
      activeStep="brief"
      eyebrow={currentSetup.targetUrl}
      sidebar={{
        selectedModules: currentSetup.selectedModules,
        selectedPersonas: currentSetup.selectedPersonas,
        onToggleModule: toggleModule,
        onTogglePersona: togglePersona,
        runProfile: currentSetup.runProfile,
        targetUrl: currentSetup.targetUrl,
        allowedDomain: currentSetup.allowedDomain
      }}
    >
      <section className="brief-page" aria-labelledby="brief-title">
        <div className="brief-header-panel">
          <p className="eyebrow">
            <MessageSquareText size={16} />
            Product test brief
          </p>
          <h2 id="brief-title">Point the agents toward the product risks that matter.</h2>
          <p>
            The brief steers route priority, module pressure, mission labels, and finding context while preserving full
            selected playbook coverage.
          </p>
        </div>

        <article className="option-panel wide brief-workspace">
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
          {error ? <p className="inline-error">{error}</p> : null}
        </article>

        <div className="setup-action-bar">
          <div>
            <strong>{currentSetup.selectedModules.length} modules / {currentSetup.selectedPersonas.length} personas</strong>
            <span>{briefResult ? "Strategy is ready for launch" : "Strategy generation is optional"}</span>
          </div>
          <button className="button primary" type="button" disabled={!canStart} onClick={startRun}>
            {isSubmitting ? <Loader2 className="spin" size={16} /> : <Play size={16} />}
            {isSubmitting ? "Starting run" : "Start final run"}
          </button>
        </div>
      </section>
    </ShadowAppShell>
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

"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Bot, CheckCircle2, ClipboardList, Globe2, KeyRound, Lock, Play, Radar, ShieldCheck } from "lucide-react";
import { AppHeader } from "./AppHeader";
import { personas } from "@/lib/personas";
import { playbookModules } from "@/lib/playbook";
import type { AuthMode, PlaybookModuleId, StartRunRequest } from "@/lib/types";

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
  const [selectedModules, setSelectedModules] = useState<PlaybookModuleId[]>(playbookModules.map((module) => module.id));
  const [stagingConfirmed, setStagingConfirmed] = useState(false);
  const [authorizationConfirmed, setAuthorizationConfirmed] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const allowedDomain = useMemo(() => getDomain(targetUrl), [targetUrl]);
  const canSubmit = Boolean(allowedDomain && stagingConfirmed && authorizationConfirmed && selectedModules.length > 0 && !isSubmitting);

  async function startRun() {
    setError(null);
    setIsSubmitting(true);

    const payload: StartRunRequest = {
      targetId: createBrowserId("target"),
      baseUrl: targetUrl,
      allowedDomains: [allowedDomain],
      loginRecipeId: "login_no_auth_smoke",
      authMode,
      stagingConfirmed,
      authorizationConfirmed,
      mode: "guarded-adversarial",
      personas: personas.map((persona) => persona.id),
      playbookModules: selectedModules,
      maxDurationMinutes: 10,
      maxSteps: 250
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
              This first live runner opens the site in Playwright, streams backend events, captures evidence, and creates
              browser-visible findings. Deeper persona actions come after this loop is stable.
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
                <strong>No-auth smoke run</strong>
                Credential vault support is the next backend slice.
              </span>
            </div>
          </article>

          <article className="option-panel wide">
            <h3>
              <ClipboardList size={18} />
              V1 playbook modules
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

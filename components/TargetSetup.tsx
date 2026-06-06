"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Flame, Globe2, Play, ShieldCheck } from "lucide-react";
import { ShadowAppShell } from "./ShadowAppShell";
import { personas } from "@/lib/personas";
import { playbookModules } from "@/lib/playbook";
import { getDomain, writePendingRunSetup } from "@/lib/pending-run-setup";
import type { PersonaId, PlaybookModuleId, RunProfile } from "@/lib/types";

export function TargetSetup() {
  const router = useRouter();
  const [targetUrl, setTargetUrl] = useState("");
  const [runProfile, setRunProfile] = useState<RunProfile>("code-red-guarded");
  const [selectedModules, setSelectedModules] = useState<PlaybookModuleId[]>(playbookModules.map((module) => module.id));
  const [selectedPersonas, setSelectedPersonas] = useState<PersonaId[]>(personas.map((persona) => persona.id));
  const [stagingConfirmed, setStagingConfirmed] = useState(false);
  const [authorizationConfirmed, setAuthorizationConfirmed] = useState(false);

  const allowedDomain = useMemo(() => getDomain(targetUrl), [targetUrl]);
  const canContinue = Boolean(
    allowedDomain &&
      stagingConfirmed &&
      authorizationConfirmed &&
      selectedModules.length > 0 &&
      selectedPersonas.length > 0
  );

  function toggleModule(moduleId: PlaybookModuleId) {
    setSelectedModules((current) =>
      current.includes(moduleId) ? current.filter((item) => item !== moduleId) : [...current, moduleId]
    );
  }

  function togglePersona(personaId: PersonaId) {
    setSelectedPersonas((current) =>
      current.includes(personaId) ? current.filter((item) => item !== personaId) : [...current, personaId]
    );
  }

  function continueToBrief() {
    if (!canContinue) {
      return;
    }

    writePendingRunSetup({
      targetUrl,
      allowedDomain,
      runProfile,
      selectedModules,
      selectedPersonas,
      stagingConfirmed,
      authorizationConfirmed
    });
    router.push("/brief");
  }

  return (
    <ShadowAppShell
      activeStep="target"
      sidebar={{
        selectedModules,
        selectedPersonas,
        onToggleModule: toggleModule,
        onTogglePersona: togglePersona,
        runProfile,
        targetUrl,
        allowedDomain
      }}
    >
      <section className="setup-focus-page" aria-labelledby="setup-title">
        <div className="setup-focus-panel">
          <h2 id="setup-title">Begin with the surface.</h2>
          <p>Shadow studies the product from the outside in. Provide the staging entry point and define the boundary.</p>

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
          </div>

          <div className="domain-preview">
            <span>Allowed domain</span>
            <strong>{allowedDomain || "Waiting for a valid URL"}</strong>
          </div>
        </div>

        <div className="setup-two-column">
          <article className="option-panel">
            <h3>
              <Flame size={18} />
              Run profile
            </h3>
            <div className="profile-picker" role="radiogroup" aria-label="Run profile">
              <button
                className={`profile-card ${runProfile === "standard" ? "selected" : ""}`}
                type="button"
                onClick={() => setRunProfile("standard")}
                aria-pressed={runProfile === "standard"}
              >
                <span>Standard</span>
                <strong>Focused pass</strong>
                <small>A concise read on visible risk.</small>
              </button>
              <button
                className={`profile-card ${runProfile === "code-red-guarded" ? "selected" : ""}`}
                type="button"
                onClick={() => setRunProfile("code-red-guarded")}
                aria-pressed={runProfile === "code-red-guarded"}
              >
                <span>Code Red</span>
                <strong>Deep pass</strong>
                <small>Broader pressure across selected agents.</small>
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
              <span>This target is owned, isolated, and safe to inspect.</span>
            </label>
            <label className="check-row">
              <input
                type="checkbox"
                checked={authorizationConfirmed}
                onChange={(event) => setAuthorizationConfirmed(event.target.checked)}
              />
              <span>I have permission to run this evaluation.</span>
            </label>
          </article>
        </div>

        <div className="setup-action-bar">
          <div>
            <strong>{selectedModules.length} modules</strong>
            <span>{selectedPersonas.length} agents selected</span>
          </div>
          <button className="button primary" type="button" disabled={!canContinue} onClick={continueToBrief}>
            <Play size={16} />
            Continue to brief
          </button>
        </div>

        {!canContinue ? (
          <div className="readiness-list" aria-label="Setup readiness">
            <span className={allowedDomain ? "ready" : ""}>
              <CheckCircle2 size={15} />
              Valid target URL
            </span>
            <span className={stagingConfirmed ? "ready" : ""}>
              <CheckCircle2 size={15} />
              Staging confirmed
            </span>
            <span className={authorizationConfirmed ? "ready" : ""}>
              <CheckCircle2 size={15} />
              Authorization confirmed
            </span>
            <span className={selectedModules.length > 0 && selectedPersonas.length > 0 ? "ready" : ""}>
              <CheckCircle2 size={15} />
              Modules and personas selected
            </span>
          </div>
        ) : null}
      </section>
    </ShadowAppShell>
  );
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ComponentType, ReactNode } from "react";
import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Archive,
  Bot,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Crosshair,
  FileArchive,
  FileSearch,
  Globe2,
  Image as ImageIcon,
  Layers3,
  Menu,
  MessageSquareText,
  Radio,
  Route,
  ShieldCheck,
  Sparkles,
  Target,
  X
} from "lucide-react";
import { focusAreaCatalog } from "@/lib/test-brief";
import { guardrails, playbookModules } from "@/lib/playbook";
import { personas } from "@/lib/personas";
import type { PersonaId, PlaybookModuleId, Run, RunProfile } from "@/lib/types";

type WorkflowStep = "target" | "brief" | "run";

type SidebarSelection = {
  selectedModules?: PlaybookModuleId[];
  selectedPersonas?: PersonaId[];
  onToggleModule?: (moduleId: PlaybookModuleId) => void;
  onTogglePersona?: (personaId: PersonaId) => void;
  runProfile?: RunProfile;
  targetUrl?: string;
  allowedDomain?: string;
  run?: Run;
};

const workflowSteps: Array<{
  id: WorkflowStep;
  label: string;
  href: string;
  icon: ComponentType<{ size?: number }>;
}> = [
  { id: "target", label: "Target", href: "/", icon: Target },
  { id: "brief", label: "Brief", href: "/brief", icon: MessageSquareText },
  { id: "run", label: "Run", href: "#run", icon: Bot }
];

const profileCopy: Record<RunProfile, string> = {
  standard: "Fast guarded crawl with a smaller action budget for quick confidence.",
  "code-red-guarded": "Deep staging-safe run across all selected personas and probes."
};

export function ShadowAppShell({
  children,
  activeStep,
  runStatus,
  className,
  sidebar
}: {
  children?: ReactNode;
  activeStep: WorkflowStep;
  eyebrow?: string;
  runStatus?: string;
  className?: string;
  sidebar?: SidebarSelection;
}) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const activeIndex = workflowSteps.findIndex((step) => step.id === activeStep);
  const progressValue = activeIndex < 0 ? 0 : ((activeIndex + 1) / workflowSteps.length) * 100;

  useEffect(() => {
    if (!sidebarOpen) {
      return;
    }

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setSidebarOpen(false);
      }
    }

    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [sidebarOpen]);

  return (
    <main className={`product-shell ${className ?? ""}`}>
      <div className={`sidebar-scrim ${sidebarOpen ? "open" : ""}`} onClick={() => setSidebarOpen(false)} />
      <ShadowSidebar {...sidebar} isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <section className="product-main">
        <header className="product-topbar">
          <button className="icon-button sidebar-trigger" type="button" onClick={() => setSidebarOpen(true)} aria-label="Open sidebar">
            <Menu size={18} />
          </button>
          <div className="brand topbar-brand">
            <h1 className="brand-name">Shadow</h1>
          </div>
          {runStatus ? (
            <span className="status-pill">
              <Activity size={16} />
              {runStatus}
            </span>
          ) : null}
        </header>
        <nav className="step-nav" aria-label="Run workflow">
          <div className="step-track">
            <span style={{ width: `${progressValue}%` }} />
          </div>
          {workflowSteps.map((step, index) => {
            const Icon = step.icon;
            const state = index < activeIndex ? "complete" : index === activeIndex ? "current" : "locked";
            const href = step.id === "run" && sidebar?.run ? `/runs/${sidebar.run.id}/live` : step.href;
            const content = (
              <>
                <span className={`step-dot ${state}`}>
                  {state === "complete" ? <CheckCircle2 size={16} /> : <Icon size={16} />}
                </span>
                <span>
                  <strong>{step.label}</strong>
                  <small>{state}</small>
                </span>
              </>
            );
            return href.startsWith("#") ? (
              <span className={`step-link ${state}`} key={step.id}>
                {content}
              </span>
            ) : (
              <Link className={`step-link ${state}`} href={href} key={step.id}>
                {content}
              </Link>
            );
          })}
        </nav>
        {children}
      </section>
    </main>
  );
}

function ShadowSidebar({
  isOpen,
  onClose,
  selectedModules,
  selectedPersonas,
  onToggleModule,
  onTogglePersona,
  runProfile = "code-red-guarded",
  targetUrl,
  allowedDomain,
  run
}: SidebarSelection & {
  isOpen: boolean;
  onClose: () => void;
}) {
  const pathname = usePathname();
  const moduleSet = useMemo(() => new Set(selectedModules ?? run?.playbook.modules.map((module) => module.id) ?? playbookModules.map((module) => module.id)), [selectedModules, run]);
  const personaSet = useMemo(() => new Set(selectedPersonas ?? run?.personas.map((persona) => persona.id) ?? personas.map((persona) => persona.id)), [selectedPersonas, run]);

  return (
    <aside className={`shadow-sidebar ${isOpen ? "open" : ""}`} aria-label="Shadow product navigation">
      <div className="sidebar-brand">
        <Link href="/" className="sidebar-logo">
          <ShieldCheck size={18} />
          <span>
            <strong>Shadow</strong>
            <small>Operator console</small>
          </span>
        </Link>
        <button className="icon-button sidebar-close" type="button" onClick={onClose} aria-label="Close sidebar">
          <X size={18} />
        </button>
      </div>

      <div className="sidebar-scroll">
        <SidebarSection title="Run Workflow" icon={Route} defaultOpen>
          <SidebarNavLink active={pathname === "/"} href="/" icon={Target} label="Target Setup" />
          <SidebarNavLink active={pathname === "/brief"} href="/brief" icon={MessageSquareText} label="Product Brief" />
          <SidebarNavLink active={pathname.includes("/live")} href={run ? `/runs/${run.id}/live` : "#"} icon={Radio} label="Live Run" />
          <SidebarNavLink active={pathname.includes("/findings")} href={run ? `/runs/${run.id}/findings` : "#"} icon={AlertTriangle} label="Findings" />
        </SidebarSection>

        <SidebarSection title="Run Context" icon={Crosshair} defaultOpen>
          <div className="sidebar-context-card">
            <span>Target</span>
            <strong>{targetUrl ?? run?.target.baseUrl ?? "Waiting for setup"}</strong>
          </div>
          <div className="sidebar-context-grid">
            <div>
              <span>Domain</span>
              <strong>{allowedDomain ?? run?.target.allowedDomains[0] ?? "Unset"}</strong>
            </div>
            <div>
              <span>Profile</span>
              <strong>{run?.profile === "code-red-guarded" || runProfile === "code-red-guarded" ? "Code Red" : "Standard"}</strong>
            </div>
          </div>
          <p className="sidebar-note">{profileCopy[run?.profile ?? runProfile]}</p>
        </SidebarSection>

        <SidebarSection title="Playbook Modules" icon={ClipboardList} defaultOpen>
          <div className="sidebar-check-list">
            {playbookModules.map((module) => (
              <label className="sidebar-check-item" key={module.id}>
                <input
                  type="checkbox"
                  checked={moduleSet.has(module.id)}
                  disabled={!onToggleModule}
                  onChange={() => onToggleModule?.(module.id)}
                />
                <span>
                  <strong>{module.shortName}</strong>
                  {module.summary}
                </span>
              </label>
            ))}
          </div>
        </SidebarSection>

        <SidebarSection title="Agent Personas" icon={Bot}>
          <div className="sidebar-check-list">
            {personas.map((persona) => (
              <label className="sidebar-check-item" key={persona.id}>
                <input
                  type="checkbox"
                  checked={personaSet.has(persona.id)}
                  disabled={!onTogglePersona}
                  onChange={() => onTogglePersona?.(persona.id)}
                />
                <span>
                  <strong>{persona.name}</strong>
                  {persona.operatingStyle}
                </span>
              </label>
            ))}
          </div>
        </SidebarSection>

        <SidebarSection title="Focus Areas" icon={Sparkles}>
          <div className="sidebar-token-grid">
            {focusAreaCatalog.map((focusArea) => (
              <span key={focusArea.id}>{focusArea.label}</span>
            ))}
          </div>
        </SidebarSection>

        <SidebarSection title="Safety Guardrails" icon={ShieldCheck}>
          <ul className="sidebar-mini-list">
            {guardrails.map((guardrail) => (
              <li key={guardrail}>{guardrail}</li>
            ))}
          </ul>
        </SidebarSection>

        <SidebarSection title="Evidence Captured" icon={FileSearch}>
          <div className="sidebar-token-grid">
            {["Screenshots", "Trace", "Console", "Network", "Repro steps"].map((item) => (
              <span key={item}>{item}</span>
            ))}
          </div>
        </SidebarSection>

        <SidebarSection title="Finding Lifecycle" icon={Layers3}>
          <div className="sidebar-token-grid">
            {["New", "Triaged", "Confirmed", "Fixed", "Ignored"].map((item) => (
              <span key={item}>{item}</span>
            ))}
          </div>
        </SidebarSection>

        <SidebarSection title="Artifact Library" icon={Archive}>
          <div className="artifact-sidebar-list">
            <span>
              <ImageIcon size={14} />
              Screenshots
            </span>
            <span>
              <FileArchive size={14} />
              Playwright traces
            </span>
            <span>
              <Globe2 size={14} />
              HAR and video later
            </span>
          </div>
        </SidebarSection>
      </div>
    </aside>
  );
}

function SidebarSection({
  title,
  icon: Icon,
  children,
  defaultOpen = false
}: {
  title: string;
  icon: ComponentType<{ size?: number }>;
  children: ReactNode;
  defaultOpen?: boolean;
}) {
  return (
    <details className="sidebar-section" open={defaultOpen}>
      <summary>
        <span>
          <Icon size={15} />
          {title}
        </span>
        <ChevronDown size={15} />
      </summary>
      <div className="sidebar-section-body">{children}</div>
    </details>
  );
}

function SidebarNavLink({
  active,
  href,
  icon: Icon,
  label
}: {
  active: boolean;
  href: string;
  icon: ComponentType<{ size?: number }>;
  label: string;
}) {
  const className = `sidebar-nav-link ${active ? "active" : ""} ${href === "#" ? "disabled" : ""}`;
  const content = (
    <>
      <Icon size={15} />
      {label}
    </>
  );

  return href === "#" ? (
    <span className={className}>{content}</span>
  ) : (
    <Link className={className} href={href}>
      {content}
    </Link>
  );
}

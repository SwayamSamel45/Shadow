import { personas } from "./personas";
import { v1Playbook } from "./playbook";
import { dedupeFindings, summarizeSeverity } from "./scoring";
import type { Artifact, Finding, Run, RunEvent, WorkflowStage } from "./types";

const artifacts: Artifact[] = [
  {
    id: "artifact-recording-dup-submit",
    type: "recording",
    label: "checkout-duplicate-submit.mp4",
    url: "/artifacts/checkout-duplicate-submit.mp4",
    producedBy: "evidence-capture"
  },
  {
    id: "artifact-trace-dup-submit",
    type: "trace",
    label: "checkout-duplicate-submit.trace.zip",
    url: "/artifacts/checkout-duplicate-submit.trace.zip",
    producedBy: "evidence-capture"
  },
  {
    id: "artifact-har-rate-limit",
    type: "har",
    label: "visible-api-retry-loop.har",
    url: "/artifacts/visible-api-retry-loop.har",
    producedBy: "evidence-capture"
  },
  {
    id: "artifact-console-unicode",
    type: "console",
    label: "profile-unicode-console.log",
    url: "/artifacts/profile-unicode-console.log",
    producedBy: "evidence-capture"
  }
];

const rawFindings: Finding[] = [
  {
    id: "finding-duplicate-checkout-submit",
    title: "Checkout accepts duplicate purchase submits before the button disables",
    severity: "critical",
    confidence: "confirmed",
    affectedFlow: "Checkout / Pay",
    moduleId: "payments-checkout",
    personaId: "impatient-power-user",
    impact: "A fast user can create two order intents from one cart, risking duplicate charges or fulfillment drift.",
    reproSteps: [
      "Log in as the scoped staging buyer.",
      "Add the sample plan to cart and continue to checkout.",
      "Click Pay twice within 600ms before the button disables.",
      "Observe two order-intent API calls and two order confirmation states."
    ],
    evidence: ["Two POST /api/orders calls with the same cart id", "Recording shows the button remains active between submits"],
    artifacts: [artifacts[0], artifacts[1]],
    tags: ["checkout", "duplicate-submit", "race-window"],
    dedupeKey: "checkout:duplicate-submit:cart-order-intent",
    suggestedFix: "Add idempotency keys per cart checkout attempt, disable the action on first submit, and reject duplicate order-intent creation server-side."
  },
  {
    id: "finding-visible-api-retry-loop",
    title: "Profile save retries continue after a 429 and multiply the request burst",
    severity: "high",
    confidence: "likely",
    affectedFlow: "Profile / Save",
    moduleId: "rate-limits-apis",
    personaId: "guarded-malicious-actor",
    impact: "A browser-visible retry loop can turn one impatient save action into sustained API pressure.",
    reproSteps: [
      "Open profile settings in two tabs.",
      "Rapidly alternate Save across both tabs.",
      "Trigger a 429 from the profile endpoint.",
      "Observe the client continuing retries without backoff or stop conditions."
    ],
    evidence: ["HAR includes repeated PATCH /api/profile calls after 429", "Console warning repeats without user action"],
    artifacts: [artifacts[2]],
    tags: ["rate-limit", "retry-loop", "api"],
    dedupeKey: "rate-limit:profile-save:retry-loop",
    suggestedFix: "Stop automatic retries on 429, respect Retry-After, add jittered backoff, and show a clear inline recovery state."
  },
  {
    id: "finding-referral-stack",
    title: "Referral reward preview stacks with a checkout coupon after refresh",
    severity: "high",
    confidence: "confirmed",
    affectedFlow: "Referral invite / Checkout",
    moduleId: "referrals-incentives",
    personaId: "guarded-malicious-actor",
    impact: "A user can combine incentive states that should be mutually exclusive, overstating rewards and discounts.",
    reproSteps: [
      "Apply a referral invite code as a new test account.",
      "Proceed to checkout and apply the staging coupon SHADOW10.",
      "Refresh the order summary page.",
      "Observe both reward preview and coupon discount applied to the same order."
    ],
    evidence: ["Order summary shows both incentive rows", "Network payload contains referralRewardPreview and couponDiscount"],
    artifacts: [artifacts[1]],
    tags: ["referrals", "coupon-stacking", "business-logic"],
    dedupeKey: "referrals:checkout:stacked-incentives",
    suggestedFix: "Centralize incentive eligibility on the server and recompute mutually exclusive discount state after refresh."
  },
  {
    id: "finding-unicode-profile-crash",
    title: "Unicode display name breaks profile preview but still saves",
    severity: "medium",
    confidence: "confirmed",
    affectedFlow: "Profile / Display name",
    moduleId: "data-encoding",
    personaId: "edge-case-abuser",
    impact: "Users can save a profile value that causes the preview component to crash on reload.",
    reproSteps: [
      "Open profile settings.",
      "Paste a long unicode display name into the name field.",
      "Save and refresh the profile page.",
      "Observe the preview panel throwing a client-side render error."
    ],
    evidence: ["Console includes RangeError from profile preview", "Recording shows save succeeds before crash"],
    artifacts: [artifacts[3]],
    tags: ["unicode", "profile", "client-crash"],
    dedupeKey: "data-encoding:profile-name:unicode-crash",
    suggestedFix: "Normalize and length-limit display names server-side, then harden preview rendering for grapheme-heavy strings."
  }
];

const findings = dedupeFindings(rawFindings);

const stages: WorkflowStage[] = [
  {
    id: "target-setup",
    name: "Target Setup",
    description: "Target URL, staging confirmation, allowed domains, and run budgets are verified before agents launch.",
    status: "complete",
    activeAgents: 0,
    artifactCount: 0,
    findingCount: 0
  },
  {
    id: "auth-access",
    name: "Auth & Access",
    description: "Credential vault and login recipe create scoped authenticated state for repeatable persona sessions.",
    status: "complete",
    activeAgents: 0,
    artifactCount: 1,
    findingCount: 0
  },
  {
    id: "playbook-modules",
    name: "Playbook Modules",
    description: "Six V1 attack modules are selected and mapped to the target surface.",
    status: "complete",
    activeAgents: 0,
    artifactCount: 0,
    findingCount: 0
  },
  {
    id: "agent-swarm",
    name: "Agent Swarm",
    description: "Persona missions exercise checkout, referral, profile, and API-visible browser flows.",
    status: "running",
    activeAgents: 4,
    artifactCount: 2,
    findingCount: 2
  },
  {
    id: "evidence-capture",
    name: "Evidence Capture",
    description: "Recordings, traces, HAR, console logs, and screenshots are attached to confirmed failures.",
    status: "running",
    activeAgents: 2,
    artifactCount: artifacts.length,
    findingCount: findings.length
  },
  {
    id: "findings",
    name: "Findings",
    description: "Breakage is deduped, severity scored, and packaged into repro-ready evidence.",
    status: "queued",
    activeAgents: 0,
    artifactCount: artifacts.length,
    findingCount: findings.length
  }
];

const events: RunEvent[] = [
  {
    id: "event-target-verified",
    stageId: "target-setup",
    timestamp: "10:42:11",
    title: "Target verified",
    detail: "staging.shadow-demo.test matched the allowed-domain policy."
  },
  {
    id: "event-auth-recipe",
    stageId: "auth-access",
    timestamp: "10:43:02",
    title: "Login recipe replayed",
    detail: "Scoped buyer and admin sessions were created from encrypted vault credentials."
  },
  {
    id: "event-modules-expanded",
    stageId: "playbook-modules",
    timestamp: "10:44:18",
    title: "Playbook expanded",
    detail: "18 probes generated across auth, checkout, referrals, rate limits, confused flows, and encoding."
  },
  {
    id: "event-duplicate-submit",
    stageId: "agent-swarm",
    timestamp: "10:47:31",
    title: "Duplicate submit reproduced",
    detail: "Impatient Power User produced two order intents from one cart.",
    severity: "critical"
  },
  {
    id: "event-har-attached",
    stageId: "evidence-capture",
    timestamp: "10:48:07",
    title: "HAR and trace attached",
    detail: "Network evidence and replay trace linked to checkout duplicate-submit finding.",
    severity: "critical"
  },
  {
    id: "event-referral-stack",
    stageId: "agent-swarm",
    timestamp: "10:50:16",
    title: "Incentive stacking confirmed",
    detail: "Referral reward preview and checkout coupon survived refresh together.",
    severity: "high"
  }
];

export function buildSeedRun(): Run {
  return {
    id: "run_shadow_v1_seed",
    profile: "standard",
    project: {
      id: "project_shadow_demo",
      name: "Shadow Demo Store"
    },
    target: {
      id: "target_staging_shadow_demo",
      projectId: "project_shadow_demo",
      name: "Staging storefront",
      baseUrl: "https://staging.shadow-demo.test",
      environment: "staging",
      allowedDomains: ["staging.shadow-demo.test", "api.staging.shadow-demo.test"],
      maxDurationMinutes: 25,
      maxSteps: 600,
      stagingConfirmed: true
    },
    credentialSet: {
      id: "credential_scoped_staging",
      targetId: "target_staging_shadow_demo",
      label: "Scoped staging buyers and admin",
      accountCount: 4,
      storage: "encrypted-vault",
      redactionEnabled: true
    },
    loginRecipe: {
      id: "login_recipe_password",
      credentialSetId: "credential_scoped_staging",
      name: "Email/password login with session-state reuse",
      sessionReuse: true,
      steps: ["Open /login", "Fill scoped email and password", "Submit", "Wait for dashboard", "Persist browser state"]
    },
    playbook: v1Playbook,
    personas,
    personaRuns: personas.map((persona, index) => ({
      id: `persona_run_${persona.id}`,
      personaId: persona.id,
      moduleIds: v1Playbook.modules
        .filter((module) => module.defaultPersonas.includes(persona.id))
        .map((module) => module.id),
      status: index < 3 ? "running" : "complete",
      stepsAttempted: [91, 84, 73, 68][index] ?? 40,
      findingsRaised: findings.filter((finding) => finding.personaId === persona.id).length
    })),
    stages,
    findings,
    events,
    artifacts,
    budget: {
      maxDurationMs: 8 * 60 * 1000,
      maxPages: 40,
      maxActions: 300,
      maxModulePasses: 6,
      maxRouteDepth: 2,
      maxBrowserContexts: 1,
      maxTabs: 1
    },
    crawlGraph: [],
    actionCandidates: [],
    probeExecutions: [],
    personaMissions: [],
    steps: [],
    snapshots: [],
    findingSignals: [],
    streamEvents: [],
    progress: {
      pagesVisited: 1,
      actionsRun: 0,
      modulesCompleted: 0,
      totalModules: v1Playbook.modules.length,
      percent: 12
    },
    severitySummary: summarizeSeverity(findings),
    startedAt: new Date("2026-06-04T10:42:00+05:30").toISOString(),
    status: "running"
  };
}

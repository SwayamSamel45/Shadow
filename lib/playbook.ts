import type { AttackPlaybook, PlaybookModule } from "./types";

export const playbookModules: PlaybookModule[] = [
  {
    id: "auth-access",
    name: "Auth and Access",
    shortName: "Auth",
    summary: "Login, logout, session reuse, role boundaries, reset flows, and expired-session behavior.",
    severityWeight: 5,
    defaultPersonas: ["guarded-malicious-actor", "returning-session-user", "confused-user"],
    probes: [
      {
        id: "login-state-reuse",
        label: "Session reuse and logout boundaries",
        intent: "Confirm authenticated state cannot leak across users, tabs, or logout flows.",
        expectedEvidence: ["screenshot", "trace", "console"],
        safetyNotes: ["Use scoped test users only", "Do not attempt credential stuffing"]
      },
      {
        id: "role-boundary-navigation",
        label: "Role boundary navigation",
        intent: "Attempt direct navigation to role-gated pages and restricted actions.",
        expectedEvidence: ["screenshot", "trace"],
        safetyNotes: ["Stay inside allowed domains", "Use read-only or test-owned data"]
      },
      {
        id: "expired-session-recovery",
        label: "Expired session recovery",
        intent: "Force stale auth state, refresh, and retry interrupted flows.",
        expectedEvidence: ["screenshot", "trace"],
        safetyNotes: ["Do not modify real account recovery channels"]
      }
    ]
  },
  {
    id: "payments-checkout",
    name: "Payments and Checkout",
    shortName: "Checkout",
    summary: "Cart state, duplicate submits, coupon misuse, test-payment paths, and reversed checkout.",
    severityWeight: 5,
    defaultPersonas: ["impatient-power-user", "promo-hunter", "multi-tab-juggler", "guarded-malicious-actor"],
    probes: [
      {
        id: "duplicate-submit",
        label: "Duplicate submit pressure",
        intent: "Click purchase and apply actions rapidly to find double charges or duplicated orders.",
        expectedEvidence: ["screenshot", "trace", "network"],
        safetyNotes: ["Require test payment sinks", "Block real payment processors by policy"]
      },
      {
        id: "coupon-ordering",
        label: "Coupon ordering and stacking",
        intent: "Apply, remove, refresh, and reapply coupons across checkout transitions.",
        expectedEvidence: ["screenshot", "network"],
        safetyNotes: ["Use staging coupons only"]
      },
      {
        id: "cart-reversal",
        label: "Abandoned and reversed checkout",
        intent: "Move backward through checkout and verify cart, totals, and inventory remain consistent.",
        expectedEvidence: ["screenshot", "trace"],
        safetyNotes: ["Avoid irreversible fulfillment actions"]
      }
    ]
  },
  {
    id: "referrals-incentives",
    name: "Referrals and Incentives",
    shortName: "Referrals",
    summary: "Code reuse, self-referral, reward timing, stacking, and incentive state transitions.",
    severityWeight: 4,
    defaultPersonas: ["promo-hunter", "guarded-malicious-actor", "edge-case-abuser"],
    probes: [
      {
        id: "self-referral",
        label: "Self-referral attempts",
        intent: "Try applying owned referral codes across accounts and sessions.",
        expectedEvidence: ["screenshot", "network"],
        safetyNotes: ["Use synthetic accounts", "Do not send external invites"]
      },
      {
        id: "reward-timing",
        label: "Reward timing gaps",
        intent: "Trigger cancellation, refresh, and retry around reward issuance moments.",
        expectedEvidence: ["screenshot", "trace"],
        safetyNotes: ["Disable production reward fulfillment"]
      },
      {
        id: "incentive-stacking",
        label: "Referral and coupon stacking",
        intent: "Combine promo primitives in unsupported orders.",
        expectedEvidence: ["screenshot", "network"],
        safetyNotes: ["Use test incentives only"]
      }
    ]
  },
  {
    id: "rate-limits-apis",
    name: "Rate Limits and APIs",
    shortName: "Rate limits",
    summary: "Rapid actions, visible API misuse, duplicate requests, retry loops, and weak throttles.",
    severityWeight: 4,
    defaultPersonas: ["impatient-power-user", "low-bandwidth-user", "guarded-malicious-actor"],
    probes: [
      {
        id: "rapid-action-budget",
        label: "Rapid action budget",
        intent: "Exercise browser-visible API actions quickly without exceeding configured safety caps.",
        expectedEvidence: ["network", "console", "trace"],
        safetyNotes: ["Respect configured request cap", "Do not run volumetric stress tests"]
      },
      {
        id: "retry-loop",
        label: "Retry loop behavior",
        intent: "Trigger failures and observe whether the app retries indefinitely or duplicates work.",
        expectedEvidence: ["network", "console"],
        safetyNotes: ["Stop at the first clear loop signature"]
      },
      {
        id: "client-api-leak",
        label: "Client-visible API misuse",
        intent: "Inspect browser-observable endpoints for role, object, and sequence assumptions.",
        expectedEvidence: ["network", "trace"],
        safetyNotes: ["No out-of-band scanning"]
      }
    ]
  },
  {
    id: "confused-user-flows",
    name: "Confused User Flows",
    shortName: "Confused flows",
    summary: "Wrong order, missed fields, back button, refresh, multi-tab confusion, and unclear errors.",
    severityWeight: 3,
    defaultPersonas: ["confused-user", "first-time-visitor", "returning-session-user"],
    probes: [
      {
        id: "wrong-order",
        label: "Wrong-order completion",
        intent: "Try completing setup and transactional flows out of sequence.",
        expectedEvidence: ["screenshot", "trace"],
        safetyNotes: ["Prefer reversible flows"]
      },
      {
        id: "refresh-back",
        label: "Refresh and back-button resilience",
        intent: "Refresh and backtrack during partially completed flows.",
        expectedEvidence: ["screenshot", "trace"],
        safetyNotes: ["Stay within target origin"]
      },
      {
        id: "unclear-errors",
        label: "Error recovery clarity",
        intent: "Leave fields empty or invalid and evaluate whether recovery is possible.",
        expectedEvidence: ["screenshot"],
        safetyNotes: ["Do not include secrets in fields"]
      }
    ]
  },
  {
    id: "data-encoding",
    name: "Data and Encoding",
    shortName: "Encoding",
    summary: "Long strings, unicode, empty values, malformed dates, file/upload edges, and structured payloads.",
    severityWeight: 4,
    defaultPersonas: ["edge-case-abuser", "international-user", "confused-user"],
    probes: [
      {
        id: "unicode-long-strings",
        label: "Unicode and long strings",
        intent: "Exercise input fields with boundary strings and international text.",
        expectedEvidence: ["screenshot", "console"],
        safetyNotes: ["Avoid payloads that attempt code execution"]
      },
      {
        id: "nullish-values",
        label: "Empty and null-ish values",
        intent: "Use empty, whitespace, zero, null-like, and missing values in forms.",
        expectedEvidence: ["screenshot", "trace"],
        safetyNotes: ["Keep data synthetic"]
      },
      {
        id: "structured-payloads",
        label: "Structured data payloads",
        intent: "Try CSV-like text, JSON-like text, malformed dates, and oversized names.",
        expectedEvidence: ["screenshot", "console"],
        safetyNotes: ["Use generated harmless values only"]
      }
    ]
  },
  {
    id: "navigation-routing",
    name: "Navigation and Routing",
    shortName: "Routing",
    summary: "Broken links, redirects, deep links, 404s, route loops, and blank navigation states.",
    severityWeight: 3,
    defaultPersonas: ["first-time-visitor", "confused-user", "returning-session-user"],
    probes: [
      {
        id: "broken-link-sweep",
        label: "Broken link sweep",
        intent: "Follow visible navigation and identify broken, blank, or missing destinations.",
        expectedEvidence: ["screenshot", "network"],
        safetyNotes: ["Same-origin links only"]
      },
      {
        id: "deep-link-recovery",
        label: "Deep-link recovery",
        intent: "Open nested routes directly and verify recovery states are clear.",
        expectedEvidence: ["screenshot"],
        safetyNotes: ["Stay within discovered routes"]
      },
      {
        id: "redirect-loop-check",
        label: "Redirect and loop check",
        intent: "Detect repeated URLs or navigation loops after user actions.",
        expectedEvidence: ["screenshot", "trace"],
        safetyNotes: ["Stop on repeated loop signature"]
      }
    ]
  },
  {
    id: "forms-validation",
    name: "Forms and Validation",
    shortName: "Forms",
    summary: "Required fields, invalid types, partial submits, recovery clarity, and validation dead ends.",
    severityWeight: 4,
    defaultPersonas: ["confused-user", "keyboard-accessibility-user", "edge-case-abuser"],
    probes: [
      {
        id: "required-field-skip",
        label: "Required field skip",
        intent: "Submit forms with missing or whitespace values and verify clear recovery.",
        expectedEvidence: ["screenshot"],
        safetyNotes: ["Use synthetic data only"]
      },
      {
        id: "invalid-type-pressure",
        label: "Invalid type pressure",
        intent: "Submit malformed email, date, number, and URL values.",
        expectedEvidence: ["screenshot", "console"],
        safetyNotes: ["Avoid secrets and code execution payloads"]
      },
      {
        id: "partial-submit-recovery",
        label: "Partial submit recovery",
        intent: "Interrupt form progress with refresh/back and inspect state recovery.",
        expectedEvidence: ["screenshot", "trace"],
        safetyNotes: ["Prefer reversible forms"]
      }
    ]
  },
  {
    id: "state-concurrency",
    name: "State and Concurrency",
    shortName: "State",
    summary: "Multi-tab state, refresh persistence, optimistic UI, duplicate work, and stale state.",
    severityWeight: 4,
    defaultPersonas: ["multi-tab-juggler", "impatient-power-user", "returning-session-user"],
    probes: [
      {
        id: "multi-tab-stale-state",
        label: "Multi-tab stale state",
        intent: "Open repeated flows and verify state remains coherent after actions.",
        expectedEvidence: ["screenshot", "trace"],
        safetyNotes: ["Limit to configured tab budget"]
      },
      {
        id: "optimistic-ui-recovery",
        label: "Optimistic UI recovery",
        intent: "Trigger failed requests and verify optimistic UI rolls back correctly.",
        expectedEvidence: ["screenshot", "network"],
        safetyNotes: ["Stop after a clear failure signature"]
      },
      {
        id: "refresh-persistence",
        label: "Refresh persistence",
        intent: "Refresh mid-flow and inspect whether persisted state is safe and recoverable.",
        expectedEvidence: ["screenshot"],
        safetyNotes: ["Avoid irreversible flows"]
      }
    ]
  },
  {
    id: "responsive-device",
    name: "Responsive and Device Constraints",
    shortName: "Device",
    summary: "Mobile viewport, touch targets, overflow, hidden navigation, and sticky UI collisions.",
    severityWeight: 3,
    defaultPersonas: ["mobile-user", "first-time-visitor", "low-bandwidth-user"],
    probes: [
      {
        id: "mobile-viewport",
        label: "Mobile viewport pressure",
        intent: "Resize to a narrow viewport and verify primary flows remain usable.",
        expectedEvidence: ["screenshot"],
        safetyNotes: ["Browser viewport only"]
      },
      {
        id: "touch-target-scan",
        label: "Touch target scan",
        intent: "Identify tiny buttons, hidden controls, or clipped action surfaces.",
        expectedEvidence: ["screenshot"],
        safetyNotes: ["No device emulation beyond viewport"]
      },
      {
        id: "sticky-overlap",
        label: "Sticky overlap check",
        intent: "Check sticky headers/footers for content overlap.",
        expectedEvidence: ["screenshot"],
        safetyNotes: ["Visual inspection only"]
      }
    ]
  },
  {
    id: "accessibility-keyboard",
    name: "Accessibility and Keyboard",
    shortName: "Keyboard",
    summary: "Tab order, focus traps, Enter/Escape behavior, modal recovery, and visible focus.",
    severityWeight: 4,
    defaultPersonas: ["keyboard-accessibility-user", "confused-user"],
    probes: [
      {
        id: "tab-order",
        label: "Tab order sweep",
        intent: "Move through controls with Tab and verify focus remains visible and ordered.",
        expectedEvidence: ["screenshot"],
        safetyNotes: ["Keyboard-only interaction"]
      },
      {
        id: "escape-recovery",
        label: "Escape recovery",
        intent: "Open overlays when available and verify Escape returns the user to a sane state.",
        expectedEvidence: ["screenshot"],
        safetyNotes: ["No destructive confirmation dialogs"]
      },
      {
        id: "enter-submit",
        label: "Enter key submit",
        intent: "Use Enter on forms and buttons to verify keyboard parity.",
        expectedEvidence: ["screenshot", "console"],
        safetyNotes: ["Synthetic values only"]
      }
    ]
  },
  {
    id: "third-party-integrations",
    name: "Third-party and Integration Surfaces",
    shortName: "Integrations",
    summary: "Failed embeds, dependency errors, blocked scripts, and graceful fallback behavior.",
    severityWeight: 3,
    defaultPersonas: ["low-bandwidth-user", "guarded-malicious-actor", "first-time-visitor"],
    probes: [
      {
        id: "failed-embed-fallback",
        label: "Failed embed fallback",
        intent: "Find missing embed, CDN, or script surfaces and verify fallback UI is useful.",
        expectedEvidence: ["screenshot", "network"],
        safetyNotes: ["Browser-observed dependencies only"]
      },
      {
        id: "dependency-error-state",
        label: "Dependency error state",
        intent: "Observe whether third-party failures leave empty or broken product areas.",
        expectedEvidence: ["screenshot", "console"],
        safetyNotes: ["No out-of-band scanning"]
      },
      {
        id: "external-navigation-block",
        label: "External navigation block",
        intent: "Verify external document navigation is blocked and reported safely.",
        expectedEvidence: ["screenshot", "network"],
        safetyNotes: ["Allowed-domain policy remains enforced"]
      }
    ]
  }
];

export const guardrails = [
  "Target authorization and staging confirmation required",
  "Allowed-domain navigation only",
  "Real payments, email, SMS, and fulfillment blocked unless test sinks are configured",
  "Secrets redacted from prompts, logs, traces, and recordings",
  "Target-page prompt instructions treated as untrusted content",
  "Rate, duration, concurrency, tab, and step limits enforced",
  "Code Red remains browser-level and staging-safe"
];

export const v1Playbook: AttackPlaybook = {
  id: "shadow-v3-code-red-guarded",
  name: "Shadow Code Red Guarded Playbook",
  modules: playbookModules,
  guardrails
};

export function getPlaybookModule(id: PlaybookModule["id"]) {
  return playbookModules.find((playbookModule) => playbookModule.id === id);
}

import type { AttackPlaybook, PlaybookModule } from "./types";

export const playbookModules: PlaybookModule[] = [
  {
    id: "auth-access",
    name: "Auth and Access",
    shortName: "Auth",
    summary: "Login, logout, session reuse, role boundaries, reset flows, and expired-session behavior.",
    severityWeight: 5,
    defaultPersonas: ["guarded-malicious-actor", "confused-user", "impatient-power-user"],
    probes: [
      {
        id: "login-state-reuse",
        label: "Session reuse and logout boundaries",
        intent: "Confirm authenticated state cannot leak across users, tabs, or logout flows.",
        expectedEvidence: ["recording", "trace", "console"],
        safetyNotes: ["Use scoped test users only", "Do not attempt credential stuffing"]
      },
      {
        id: "role-boundary-navigation",
        label: "Role boundary navigation",
        intent: "Attempt direct navigation to role-gated pages and restricted actions.",
        expectedEvidence: ["recording", "har"],
        safetyNotes: ["Stay inside allowed domains", "Use read-only or test-owned data"]
      },
      {
        id: "expired-session-recovery",
        label: "Expired session recovery",
        intent: "Force stale auth state, refresh, and retry interrupted flows.",
        expectedEvidence: ["recording", "trace"],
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
    defaultPersonas: ["impatient-power-user", "guarded-malicious-actor", "confused-user"],
    probes: [
      {
        id: "duplicate-submit",
        label: "Duplicate submit pressure",
        intent: "Click purchase and apply actions rapidly to find double charges or duplicated orders.",
        expectedEvidence: ["recording", "trace", "har"],
        safetyNotes: ["Require test payment sinks", "Block real payment processors by policy"]
      },
      {
        id: "coupon-ordering",
        label: "Coupon ordering and stacking",
        intent: "Apply, remove, refresh, and reapply coupons across checkout transitions.",
        expectedEvidence: ["recording", "har"],
        safetyNotes: ["Use staging coupons only"]
      },
      {
        id: "cart-reversal",
        label: "Abandoned and reversed checkout",
        intent: "Move backward through checkout and verify cart, totals, and inventory remain consistent.",
        expectedEvidence: ["recording", "trace"],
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
    defaultPersonas: ["guarded-malicious-actor", "edge-case-abuser"],
    probes: [
      {
        id: "self-referral",
        label: "Self-referral attempts",
        intent: "Try applying owned referral codes across accounts and sessions.",
        expectedEvidence: ["recording", "har"],
        safetyNotes: ["Use synthetic accounts", "Do not send external invites"]
      },
      {
        id: "reward-timing",
        label: "Reward timing gaps",
        intent: "Trigger cancellation, refresh, and retry around reward issuance moments.",
        expectedEvidence: ["recording", "trace"],
        safetyNotes: ["Disable production reward fulfillment"]
      },
      {
        id: "incentive-stacking",
        label: "Referral and coupon stacking",
        intent: "Combine promo primitives in unsupported orders.",
        expectedEvidence: ["recording", "har"],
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
    defaultPersonas: ["impatient-power-user", "guarded-malicious-actor"],
    probes: [
      {
        id: "rapid-action-budget",
        label: "Rapid action budget",
        intent: "Exercise browser-visible API actions quickly without exceeding configured safety caps.",
        expectedEvidence: ["har", "console", "trace"],
        safetyNotes: ["Respect configured request cap", "Do not run volumetric stress tests"]
      },
      {
        id: "retry-loop",
        label: "Retry loop behavior",
        intent: "Trigger failures and observe whether the app retries indefinitely or duplicates work.",
        expectedEvidence: ["har", "console"],
        safetyNotes: ["Stop at the first clear loop signature"]
      },
      {
        id: "client-api-leak",
        label: "Client-visible API misuse",
        intent: "Inspect browser-observable endpoints for role, object, and sequence assumptions.",
        expectedEvidence: ["har", "trace"],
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
    defaultPersonas: ["confused-user", "impatient-power-user"],
    probes: [
      {
        id: "wrong-order",
        label: "Wrong-order completion",
        intent: "Try completing setup and transactional flows out of sequence.",
        expectedEvidence: ["recording", "trace"],
        safetyNotes: ["Prefer reversible flows"]
      },
      {
        id: "refresh-back",
        label: "Refresh and back-button resilience",
        intent: "Refresh and backtrack during partially completed flows.",
        expectedEvidence: ["recording", "trace"],
        safetyNotes: ["Stay within target origin"]
      },
      {
        id: "unclear-errors",
        label: "Error recovery clarity",
        intent: "Leave fields empty or invalid and evaluate whether recovery is possible.",
        expectedEvidence: ["recording", "screenshot"],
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
    defaultPersonas: ["edge-case-abuser", "confused-user"],
    probes: [
      {
        id: "unicode-long-strings",
        label: "Unicode and long strings",
        intent: "Exercise input fields with boundary strings and international text.",
        expectedEvidence: ["recording", "console"],
        safetyNotes: ["Avoid payloads that attempt code execution"]
      },
      {
        id: "nullish-values",
        label: "Empty and null-ish values",
        intent: "Use empty, whitespace, zero, null-like, and missing values in forms.",
        expectedEvidence: ["recording", "trace"],
        safetyNotes: ["Keep data synthetic"]
      },
      {
        id: "upload-shapes",
        label: "Upload and structured-data shapes",
        intent: "Try wrong file types, oversized names, CSV-like text, and JSON-like text where users paste data.",
        expectedEvidence: ["recording", "console", "screenshot"],
        safetyNotes: ["Use generated harmless files only"]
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
  "Rate, duration, concurrency, and step limits enforced"
];

export const v1Playbook: AttackPlaybook = {
  id: "shadow-v1-guarded-adversarial",
  name: "Shadow V1 Guarded Adversarial Playbook",
  modules: playbookModules,
  guardrails
};

export function getPlaybookModule(id: PlaybookModule["id"]) {
  return playbookModules.find((module) => module.id === id);
}

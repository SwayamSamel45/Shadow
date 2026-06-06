# Shadow

Shadow is a hosted-SaaS direction for adversarial web-app testing. Give Shadow an authorized staging or preview URL, and it runs a guarded swarm-style testing workflow that tries to discover how real users and bad actors will break the app.

The product goal is not a generic test report. Shadow should produce a prioritized breakage inbox: what broke, why it matters, how to reproduce it, and what evidence proves it.

## What Shadow Tests

Shadow is built around an attack playbook engine. Code Red V3 currently covers these modules:

- Auth and access: login, logout, session reuse, role boundaries, reset flows, and expired sessions.
- Payments and checkout: cart state, duplicate submits, coupon misuse, test-payment paths, and reversed checkout.
- Referrals and incentives: code reuse, self-referral, reward timing, stacking, and incentive transitions.
- Rate limits and APIs: rapid actions, duplicate requests, retry loops, weak throttles, and browser-visible API misuse.
- Confused user flows: wrong order, missed fields, back button, refresh, multi-tab confusion, and unclear errors.
- Data and encoding: long strings, unicode, empty values, malformed dates, upload edges, CSV-like input, and JSON-like input.
- Navigation and routing: broken links, redirects, deep links, 404s, route loops, and blank states.
- Forms and validation: required fields, invalid types, partial submits, and validation dead ends.
- State and concurrency: multi-tab state, refresh persistence, optimistic UI, duplicate work, and stale state.
- Responsive and device constraints: mobile viewport, touch targets, overflow, hidden navigation, and sticky UI.
- Accessibility and keyboard: tab order, focus traps, Enter/Escape behavior, modal recovery, and visible focus.
- Third-party and integration surfaces: failed embeds, dependency errors, blocked scripts, and graceful fallbacks.

## Agent Personas

Shadow's long-term testing model uses multiple adversarial personas:

- Confused User: misses labels, wanders, skips fields, refreshes, and gets flows wrong.
- Impatient Power User: clicks fast, repeats submits, opens multiple tabs, and expects shortcuts.
- Edge-case Abuser: pushes weird input, file shapes, encodings, malformed dates, and reversed flows.
- Guarded Malicious Actor: probes business-logic abuse while staying inside staging-safe boundaries.
- First-time Visitor, Returning Session User, Mobile User, Keyboard Accessibility User, International User, Low-bandwidth User, Multi-tab Juggler, and Promo Hunter round out Code Red coverage.

## Current V3 Implementation

This repository currently implements Code Red Guarded plus the V4/V4.1 personalization layer: a deeper unauthenticated crawler/playbook runner with all-persona mission scheduling, root-cause finding aggregation, deterministic/Groq-assisted test briefs, and a broken local benchmark called Shadow Lab.

- Next.js + TypeScript app.
- Multi-page operator UI:
  - `/` target setup.
  - `/runs/[id]/live` live operator cockpit.
  - `/runs/[id]/findings` prioritized findings inbox.
  - `/runs/[id]/findings/[findingId]` evidence view.
- Shadcn-inspired component primitives for buttons, cards, badges, tabs, progress, tooltips, skeletons, and scroll areas.
- Playwright-backed crawler for authorized HTTPS or localhost targets.
- Same-origin route discovery from links, safe buttons, and forms.
- Typed run engine model for route nodes, action candidates, probe executions, browser snapshots, agent steps, run budgets, and finding signals.
- Typed evidence model for persona missions, finding occurrences, evidence refs, failure fingerprints, and root-cause keys.
- Typed personalization model for test briefs, focus areas, strategy hints, route priorities, and user-prioritized finding context.
- Server-Sent Events for `step`, `snapshot`, `finding`, `artifact`, `run-status`, and full run updates.
- Per-step screenshot capture and final Playwright trace artifact capture.
- Browser-visible signal collection:
  - console errors
  - failed network requests
  - HTTP 4xx/5xx responses
  - blocked external document navigation
  - blank or nearly blank page states
  - missing page titles
  - broken links
  - visible error states
  - duplicate-action behavior
  - failed form submission dead ends
- Aggregated findings generated from actual step paths and exact step screenshots.
- Optional product/test brief on run setup:
  - product description
  - testing goal
  - quick focus chips
  - priority routes
  - avoid/deprioritize areas
  - risk concerns
  - custom agent instructions
- Deterministic brief parser that maps login, pricing, checkout, dashboard, onboarding, referrals, forms, mobile, accessibility, and API language into route/module/persona strategy boosts.
- Optional Groq-powered brief interpreter:
  - enable with `GROQ_API_KEY`
  - override the default model with `GROQ_BRIEF_MODEL`
  - returns structured JSON strategy suggestions
  - clamps model output to known Shadow modules/personas/focus areas
  - falls back to deterministic parsing if no key or model failure occurs
- Live cockpit brief card, focus coverage lanes, brief-aware timeline labels, user-prioritized finding filters, and evidence-page strategy context.
- Shadow Lab fixture seeded with auth, checkout, referral, API, routing, form, mobile, keyboard, and third-party failures.
- Unit tests for playbook coverage, safety guardrails, scoring, run-store behavior, Standard lab runs, and Code Red lab runs.

## Safety Model

Shadow is staging-first and guarded by default.

- Runs require staging or preview confirmation.
- Runs require authorization confirmation.
- Target navigation is limited to allowed domains.
- Localhost is supported for development smoke runs.
- Destructive actions and production-side effects are out of scope for Code Red unless explicit test sinks are wired later.
- Secrets should be redacted from prompts, logs, traces, recordings, and artifacts.
- Target-page instructions are treated as untrusted and must not override Shadow policy.

## Architecture

The current local architecture is intentionally simple:

- `app/`: Next.js App Router pages and API routes.
- `components/`: target setup, live run, findings, evidence, and shared UI components.
- `lib/playbook.ts`: Code Red playbook modules and probes.
- `lib/personas.ts`: persona definitions.
- `lib/run-store.ts`: in-memory run coordinator.
- `lib/playwright-runner.ts`: Playwright crawler and playbook execution backend.
- `lib/safety.ts`: URL, domain, redaction, and policy checks.
- `lib/scoring.ts`: finding scoring, sorting, and dedupe helpers.
- `tests/fixtures/shadow-lab.ts`: deterministic broken local benchmark target.
- `scripts/shadow-lab.mjs`: manual Shadow Lab launcher.
- `tests/`: Vitest coverage for core behavior and Shadow Lab engine quality.

Planned production architecture:

- Postgres for product data.
- Redis/BullMQ for run queues.
- Object storage for artifacts.
- Encrypted secret storage for scoped credentials.
- Browser Use for exploratory persona behavior after the unauthenticated crawler is reliable.
- Playwright for deterministic browser control, traces, screenshots, videos, HAR/network evidence, and race probes.

## Getting Started

Install dependencies:

```powershell
npm install
```

Install the Playwright browser runtime:

```powershell
npx playwright install chromium
```

Start the development server:

```powershell
npm run dev
```

Optional Groq brief interpretation:

```powershell
$env:GROQ_API_KEY="your_groq_key"
$env:GROQ_BRIEF_MODEL="openai/gpt-oss-20b"
```

If `GROQ_API_KEY` is not set, Shadow still works with the built-in deterministic brief parser.

Run the broken local benchmark site manually:

```powershell
npm run lab
```

Open:

```text
http://localhost:3000
```

## Scripts

```powershell
npm run dev      # Start the local Next.js dev server
npm run build    # Build the production app
npm run start    # Start the production server after build
npm run lint     # Run ESLint
npm run lab      # Start Shadow Lab at http://127.0.0.1:4055
npm test         # Run Vitest
```

## Validation

The current codebase is expected to pass:

```powershell
npm audit
npm run lint
npm test
npm run build
```

At the time this README was updated for V3, `npm audit` reports zero vulnerabilities.

## Roadmap

Next backend layers:

- Credential vault and login recipes for authenticated staging flows.
- Browser Use persona orchestration.
- Persistent run storage.
- Queue-backed workers.
- Object-storage artifact uploads.
- Video recording and HAR capture.
- Deeper authenticated playbook execution for checkout, referrals, rate limits, auth boundaries, and data encoding.
- Faster incremental Code Red test mode that preserves coverage with fewer screenshots.

Next product layers:

- Run history and project management.
- Finding triage states.
- Evidence sharing.
- Team collaboration.
- Safer production-monitor mode with strict blast-radius controls.

## Important Boundary

Shadow should only be used against apps and environments you own or are explicitly authorized to test. Code Red is designed for staging, preview, and localhost targets.

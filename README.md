# Shadow

Shadow is a hosted-SaaS direction for adversarial web-app testing. Give Shadow an authorized staging or preview URL, and it runs a guarded swarm-style testing workflow that tries to discover how real users and bad actors will break the app.

The product goal is not a generic test report. Shadow should produce a prioritized breakage inbox: what broke, why it matters, how to reproduce it, and what evidence proves it.

## What Shadow Tests

Shadow is built around an attack playbook engine. V1 focuses on these modules:

- Auth and access: login, logout, session reuse, role boundaries, reset flows, and expired sessions.
- Payments and checkout: cart state, duplicate submits, coupon misuse, test-payment paths, and reversed checkout.
- Referrals and incentives: code reuse, self-referral, reward timing, stacking, and incentive transitions.
- Rate limits and APIs: rapid actions, duplicate requests, retry loops, weak throttles, and browser-visible API misuse.
- Confused user flows: wrong order, missed fields, back button, refresh, multi-tab confusion, and unclear errors.
- Data and encoding: long strings, unicode, empty values, malformed dates, upload edges, CSV-like input, and JSON-like input.

## Agent Personas

Shadow's long-term testing model uses multiple adversarial personas:

- Confused User: misses labels, wanders, skips fields, refreshes, and gets flows wrong.
- Impatient Power User: clicks fast, repeats submits, opens multiple tabs, and expects shortcuts.
- Edge-case Abuser: pushes weird input, file shapes, encodings, malformed dates, and reversed flows.
- Guarded Malicious Actor: probes business-logic abuse while staying inside staging-safe boundaries.

## Current V1 Implementation

This repository currently implements the first real execution slice:

- Next.js + TypeScript app.
- Multi-page operator UI:
  - `/` target setup.
  - `/runs/[id]/live` live run view.
  - `/runs/[id]/findings` prioritized findings inbox.
  - `/runs/[id]/findings/[findingId]` evidence view.
- Playwright-backed smoke runner for authorized HTTPS or localhost targets.
- Server-Sent Events snapshots for live run updates.
- Screenshot and Playwright trace artifact capture.
- Browser-visible signal collection:
  - console errors
  - failed network requests
  - HTTP 4xx/5xx responses
  - blocked external document navigation
  - blank or nearly blank page states
  - missing page titles
- Typed domain model for projects, targets, credentials, playbooks, runs, findings, artifacts, and events.
- Unit tests for playbook coverage, safety guardrails, scoring, and run-store behavior.

## Safety Model

Shadow is staging-first and guarded by default.

- Runs require staging or preview confirmation.
- Runs require authorization confirmation.
- Target navigation is limited to allowed domains.
- Localhost is supported for development smoke runs.
- Destructive actions and production-side effects are out of scope for V1.
- Secrets should be redacted from prompts, logs, traces, recordings, and artifacts.
- Target-page instructions are treated as untrusted and must not override Shadow policy.

## Architecture

The current local architecture is intentionally simple:

- `app/`: Next.js App Router pages and API routes.
- `components/`: target setup, live run, findings, evidence, and shared UI components.
- `lib/playbook.ts`: V1 playbook modules and probes.
- `lib/personas.ts`: persona definitions.
- `lib/run-store.ts`: in-memory run coordinator.
- `lib/playwright-runner.ts`: Playwright execution backend.
- `lib/safety.ts`: URL, domain, redaction, and policy checks.
- `lib/scoring.ts`: finding scoring, sorting, and dedupe helpers.
- `tests/`: Vitest coverage for core behavior.

Planned production architecture:

- Postgres for product data.
- Redis/BullMQ for run queues.
- Object storage for artifacts.
- Encrypted secret storage for scoped credentials.
- Browser Use for exploratory persona behavior.
- Playwright for deterministic browser control, traces, videos, HAR/network evidence, and race probes.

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

At the time this README was added, `npm audit` reports zero vulnerabilities.

## Roadmap

Next backend layers:

- Credential vault and login recipes for authenticated staging flows.
- Browser Use persona orchestration.
- Persistent run storage.
- Queue-backed workers.
- Object-storage artifact uploads.
- Video recording and HAR capture.
- Deeper playbook execution for checkout, referrals, rate limits, auth boundaries, and data encoding.

Next product layers:

- Run history and project management.
- Finding triage states.
- Evidence sharing.
- Team collaboration.
- Safer production-monitor mode with strict blast-radius controls.

## Important Boundary

Shadow should only be used against apps and environments you own or are explicitly authorized to test. The current V1 is designed for staging, preview, and localhost targets.

import type { Persona } from "./types";

export const personas: Persona[] = [
  {
    id: "confused-user",
    name: "Confused User",
    summary: "Misses labels, wanders through the product, and takes flows in the wrong order.",
    operatingStyle: "Back button, refresh, skipped required fields, abandoned flows, unclear errors.",
    color: "cyan"
  },
  {
    id: "impatient-power-user",
    name: "Impatient Power User",
    summary: "Moves quickly, repeats actions, opens parallel tabs, and expects shortcuts to work.",
    operatingStyle: "Rapid clicks, duplicate submissions, keyboard shortcuts, multi-tab state pressure.",
    color: "green"
  },
  {
    id: "edge-case-abuser",
    name: "Edge-case Abuser",
    summary: "Finds boundaries with unusual input, files, encodings, malformed dates, and reversed flows.",
    operatingStyle: "Long strings, unicode, empty values, JSON-ish payloads, bad upload shapes.",
    color: "amber"
  },
  {
    id: "guarded-malicious-actor",
    name: "Guarded Malicious Actor",
    summary: "Looks for business-logic abuse while staying inside staging-safe boundaries.",
    operatingStyle: "Role boundaries, referral abuse, coupon stacking, throttling gaps, workflow bypass.",
    color: "red"
  },
  {
    id: "first-time-visitor",
    name: "First-time Visitor",
    summary: "Arrives cold, follows visible calls to action, and expects the product to orient them.",
    operatingStyle: "Onboarding paths, empty states, nav discovery, first-run explanations.",
    color: "blue"
  },
  {
    id: "returning-session-user",
    name: "Returning Session User",
    summary: "Comes back with stale local state, old tabs, cached forms, and interrupted sessions.",
    operatingStyle: "Refresh, restore, partial form state, expired state recovery, saved carts.",
    color: "violet"
  },
  {
    id: "mobile-user",
    name: "Mobile User",
    summary: "Tests cramped viewports, touch targets, hidden navigation, and sticky overlays.",
    operatingStyle: "Narrow screen, touch-like paths, overflow pressure, viewport transitions.",
    color: "slate"
  },
  {
    id: "keyboard-accessibility-user",
    name: "Keyboard Accessibility User",
    summary: "Navigates without a mouse and exposes focus, modal, and keyboard recovery failures.",
    operatingStyle: "Tab order, Enter, Escape, focus traps, visible focus, form recovery.",
    color: "pink"
  },
  {
    id: "international-user",
    name: "International User",
    summary: "Uses non-US formats, international text, long names, currencies, and locale assumptions.",
    operatingStyle: "Unicode, accented text, RTL-like strings, date formats, long addresses.",
    color: "lime"
  },
  {
    id: "low-bandwidth-user",
    name: "Low-bandwidth User",
    summary: "Surfaces loading, retry, skeleton, dependency, and incomplete-state failures.",
    operatingStyle: "Slow paths, missing assets, failed embeds, retry buttons, stale skeletons.",
    color: "orange"
  },
  {
    id: "multi-tab-juggler",
    name: "Multi-tab Juggler",
    summary: "Splits work across tabs and pressures stale state, duplicate actions, and optimistic UI.",
    operatingStyle: "Parallel tabs, refresh after action, repeated submit, cross-tab state drift.",
    color: "teal"
  },
  {
    id: "promo-hunter",
    name: "Promo Hunter",
    summary: "Tries every incentive, discount, coupon, reward, and referral combination available.",
    operatingStyle: "Coupon stacking, referral reuse, reward timing, checkout reversals, promo fields.",
    color: "indigo"
  }
];

export function getPersonaName(id: Persona["id"]) {
  return personas.find((persona) => persona.id === id)?.name ?? id;
}

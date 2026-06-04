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
  }
];

export function getPersonaName(id: Persona["id"]) {
  return personas.find((persona) => persona.id === id)?.name ?? id;
}

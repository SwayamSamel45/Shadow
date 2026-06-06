import type { PersonaId, PlaybookModuleId, RunProfile } from "./types";

export const pendingRunSetupKey = "shadow.pendingRunSetup.v1";

export type PendingRunSetup = {
  targetUrl: string;
  allowedDomain: string;
  runProfile: RunProfile;
  selectedModules: PlaybookModuleId[];
  selectedPersonas: PersonaId[];
  stagingConfirmed: boolean;
  authorizationConfirmed: boolean;
};

export function getDomain(value: string) {
  try {
    return new URL(value).hostname;
  } catch {
    return "";
  }
}

export function readPendingRunSetup() {
  if (typeof window === "undefined") {
    return null;
  }

  const value = window.sessionStorage.getItem(pendingRunSetupKey);
  if (!value) {
    return null;
  }

  try {
    return JSON.parse(value) as PendingRunSetup;
  } catch {
    return null;
  }
}

export function writePendingRunSetup(setup: PendingRunSetup) {
  window.sessionStorage.setItem(pendingRunSetupKey, JSON.stringify(setup));
}

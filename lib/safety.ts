import type { StartRunRequest } from "./types";

const forbiddenActionPatterns = [
  /delete\s+(account|workspace|project|user|organization)/i,
  /drop\s+(database|table)/i,
  /real\s+(payment|charge|card|sms|email)/i,
  /production\s+(payment|fulfillment|email|sms)/i
];

export function normalizeDomain(value: string) {
  try {
    return new URL(value).hostname.toLowerCase();
  } catch {
    return value.replace(/^https?:\/\//, "").split("/")[0].toLowerCase();
  }
}

export function isUrlAllowed(url: string, allowedDomains: string[]) {
  const hostname = normalizeDomain(url);
  return allowedDomains.some((domain) => {
    const normalized = normalizeDomain(domain);
    return hostname === normalized || hostname.endsWith(`.${normalized}`);
  });
}

function isLocalhostUrl(url: string) {
  try {
    const parsed = new URL(url);
    return parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1" || parsed.hostname === "::1";
  } catch {
    return false;
  }
}

export function redactSecrets(text: string, secrets: string[]) {
  return secrets.reduce((value, secret) => {
    if (!secret) {
      return value;
    }

    return value.split(secret).join("[REDACTED]");
  }, text);
}

export function isDestructiveAction(action: string) {
  return forbiddenActionPatterns.some((pattern) => pattern.test(action));
}

export function validateStartRunRequest(request: StartRunRequest) {
  const errors: string[] = [];
  let parsedUrl: URL | undefined;

  try {
    parsedUrl = new URL(request.baseUrl);
  } catch {
    errors.push("Target baseUrl must be a valid URL.");
  }

  if (request.mode !== "guarded-adversarial" && request.mode !== "code-red-guarded") {
    errors.push("Only guarded-adversarial and code-red-guarded modes are enabled.");
  }

  if (parsedUrl && parsedUrl.protocol !== "https:" && !isLocalhostUrl(request.baseUrl)) {
    errors.push("Target baseUrl must be HTTPS unless it is localhost.");
  }

  if (request.allowedDomains.length === 0) {
    errors.push("At least one allowed domain is required.");
  }

  if (!isUrlAllowed(request.baseUrl, request.allowedDomains)) {
    errors.push("Target baseUrl must match the allowed domain list.");
  }

  if (!request.stagingConfirmed) {
    errors.push("Staging or preview environment confirmation is required.");
  }

  if (!request.authorizationConfirmed) {
    errors.push("Target authorization confirmation is required.");
  }

  if (request.maxDurationMinutes < 1 || request.maxDurationMinutes > 60) {
    errors.push("Run duration must be between 1 and 60 minutes.");
  }

  if (request.maxSteps < 10 || request.maxSteps > 2000) {
    errors.push("Run step budget must be between 10 and 2000.");
  }

  if (request.personas.length === 0) {
    errors.push("At least one persona is required.");
  }

  if (request.playbookModules.length === 0) {
    errors.push("At least one playbook module is required.");
  }

  return {
    ok: errors.length === 0,
    errors
  };
}

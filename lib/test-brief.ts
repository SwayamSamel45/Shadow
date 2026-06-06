import type {
  FocusArea,
  PersonaId,
  PlaybookModuleId,
  RunStrategy,
  StrategyHint,
  TestBrief
} from "./types";

type FocusTemplate = FocusArea & {
  keywords: string[];
  avoidKeywords?: string[];
};

export const focusAreaCatalog: FocusTemplate[] = [
  {
    id: "login-auth",
    label: "Login/Auth",
    routeHints: ["login", "signin", "sign-in", "auth", "account", "admin", "session"],
    moduleBoosts: ["auth-access", "forms-validation", "navigation-routing"],
    personaBoosts: ["guarded-malicious-actor", "confused-user", "returning-session-user"],
    intensity: "high",
    keywords: ["login", "sign in", "signin", "auth", "authentication", "password", "account", "session", "admin"]
  },
  {
    id: "pricing",
    label: "Pricing",
    routeHints: ["pricing", "plans", "billing", "subscription", "upgrade"],
    moduleBoosts: ["payments-checkout", "navigation-routing", "forms-validation"],
    personaBoosts: ["first-time-visitor", "promo-hunter", "impatient-power-user"],
    intensity: "high",
    keywords: ["pricing", "price", "plans", "billing", "subscription", "upgrade", "paywall"]
  },
  {
    id: "checkout",
    label: "Checkout",
    routeHints: ["checkout", "cart", "payment", "order", "billing"],
    moduleBoosts: ["payments-checkout", "state-concurrency", "rate-limits-apis"],
    personaBoosts: ["impatient-power-user", "multi-tab-juggler", "promo-hunter"],
    intensity: "extreme",
    keywords: ["checkout", "cart", "payment", "purchase", "order", "invoice"]
  },
  {
    id: "dashboard",
    label: "Dashboard",
    routeHints: ["dashboard", "home", "overview", "workspace", "app"],
    moduleBoosts: ["navigation-routing", "state-concurrency", "confused-user-flows"],
    personaBoosts: ["returning-session-user", "first-time-visitor", "confused-user"],
    intensity: "normal",
    keywords: ["dashboard", "workspace", "overview", "home page", "homepage", "app"]
  },
  {
    id: "onboarding",
    label: "Onboarding",
    routeHints: ["onboarding", "setup", "welcome", "invite", "start"],
    moduleBoosts: ["confused-user-flows", "forms-validation", "navigation-routing"],
    personaBoosts: ["first-time-visitor", "confused-user", "keyboard-accessibility-user"],
    intensity: "high",
    keywords: ["onboarding", "setup", "welcome", "invite", "first time", "first-time", "getting started"]
  },
  {
    id: "referrals",
    label: "Referrals",
    routeHints: ["referral", "refer", "reward", "promo", "coupon"],
    moduleBoosts: ["referrals-incentives", "rate-limits-apis", "state-concurrency"],
    personaBoosts: ["promo-hunter", "guarded-malicious-actor", "multi-tab-juggler"],
    intensity: "extreme",
    keywords: ["referral", "refer", "reward", "promo", "coupon", "discount", "incentive"]
  },
  {
    id: "forms",
    label: "Forms",
    routeHints: ["form", "profile", "settings", "contact", "signup"],
    moduleBoosts: ["forms-validation", "data-encoding", "accessibility-keyboard"],
    personaBoosts: ["edge-case-abuser", "international-user", "keyboard-accessibility-user"],
    intensity: "high",
    keywords: ["form", "forms", "input", "fields", "profile", "settings", "signup", "sign up"]
  },
  {
    id: "mobile",
    label: "Mobile",
    routeHints: ["mobile", "responsive", "device"],
    moduleBoosts: ["responsive-device", "navigation-routing", "confused-user-flows"],
    personaBoosts: ["mobile-user", "confused-user", "low-bandwidth-user"],
    intensity: "high",
    keywords: ["mobile", "phone", "responsive", "small screen", "viewport", "tap"]
  },
  {
    id: "accessibility",
    label: "Accessibility",
    routeHints: ["modal", "accessibility", "keyboard", "focus"],
    moduleBoosts: ["accessibility-keyboard", "forms-validation", "navigation-routing"],
    personaBoosts: ["keyboard-accessibility-user", "first-time-visitor", "confused-user"],
    intensity: "high",
    keywords: ["accessibility", "keyboard", "focus", "tab", "screen reader", "modal", "escape"]
  },
  {
    id: "apis",
    label: "APIs",
    routeHints: ["api", "retry", "rate", "webhook", "integration"],
    moduleBoosts: ["rate-limits-apis", "third-party-integrations", "state-concurrency"],
    personaBoosts: ["guarded-malicious-actor", "impatient-power-user", "low-bandwidth-user"],
    intensity: "extreme",
    keywords: ["api", "apis", "endpoint", "rate limit", "retry", "webhook", "integration", "server"]
  }
];

export function getFocusAreaLabel(testBrief: TestBrief | undefined, focusAreaId: string | undefined) {
  if (!testBrief || !focusAreaId) {
    return undefined;
  }
  return testBrief.focusAreas.find((focusArea) => focusArea.id === focusAreaId)?.label;
}

export function buildTestBrief(input?: Partial<TestBrief>): TestBrief | undefined {
  const normalized = normalizeBrief(input);
  if (!normalized) {
    return undefined;
  }

  const detectedFocusAreas = detectFocusAreas(normalized);
  const focusAreas = uniqueFocusAreas([...(normalized.focusAreas ?? []), ...detectedFocusAreas]);
  const avoidAreas = uniqueStrings([...(normalized.avoidAreas ?? []), ...detectAvoidAreas(normalized)]);
  const priorityRoutes = uniqueStrings([...(normalized.priorityRoutes ?? []), ...extractRouteHints(normalized)]);
  const riskConcerns = uniqueStrings(normalized.riskConcerns ?? []);
  const strategy = buildRunStrategy({
    ...normalized,
    focusAreas,
    avoidAreas,
    priorityRoutes,
    riskConcerns
  });

  return {
    productDescription: trimOptional(normalized.productDescription),
    userGoal: trimOptional(normalized.userGoal),
    focusAreas,
    avoidAreas,
    priorityRoutes,
    riskConcerns,
    customInstructions: trimOptional(normalized.customInstructions),
    generatedStrategy: strategy,
    source: input?.source ?? "deterministic",
    confidence: input?.confidence ?? (focusAreas.length > 0 || priorityRoutes.length > 0 ? 0.72 : 0.5),
    clarifyingQuestions: input?.clarifyingQuestions ?? [],
    interpretationStatus: input?.interpretationStatus ?? "fallback"
  };
}

export function buildRunStrategy(brief: Omit<TestBrief, "generatedStrategy">): RunStrategy {
  const fullText = briefText(brief);
  const fullSiteCoverage = /test\s+(everything|the whole|the entire|all)|entire website|whole website|full site|all pages/i.test(fullText);
  const boostedModules = uniqueStrings(brief.focusAreas.flatMap((focusArea) => focusArea.moduleBoosts)) as PlaybookModuleId[];
  const boostedPersonas = uniqueStrings(brief.focusAreas.flatMap((focusArea) => focusArea.personaBoosts)) as PersonaId[];
  const preferredRoutePatterns = uniqueStrings([
    ...brief.focusAreas.flatMap((focusArea) => focusArea.routeHints),
    ...brief.priorityRoutes.map((route) => route.replace(/^\//, ""))
  ]);
  const excludedRoutePatterns = uniqueStrings([
    ...brief.avoidAreas,
    ...brief.avoidAreas.flatMap((avoidArea) => focusAreaCatalog.find((item) => item.label.toLowerCase() === avoidArea.toLowerCase() || item.id === slugify(avoidArea))?.routeHints ?? [])
  ]);
  const highestIntensity = brief.focusAreas.some((item) => item.intensity === "extreme")
    ? "extreme"
    : brief.focusAreas.some((item) => item.intensity === "high")
      ? "high"
      : "normal";
  const extraMissionRepetitions = highestIntensity === "extreme" ? 2 : highestIntensity === "high" ? 1 : 0;
  const hints = buildStrategyHints(brief, boostedModules, boostedPersonas, preferredRoutePatterns, excludedRoutePatterns, fullSiteCoverage);

  return {
    summary: summarizeStrategy(brief, fullSiteCoverage),
    fullSiteCoverage,
    focusAreas: brief.focusAreas,
    boostedModules,
    boostedPersonas,
    preferredRoutePatterns,
    excludedRoutePatterns,
    extraMissionRepetitions,
    hints,
    createdAt: new Date().toISOString(),
    source: brief.source ?? "deterministic",
    confidence: brief.confidence,
    reasoningSummary: undefined
  };
}

function normalizeBrief(input?: Partial<TestBrief>) {
  if (!input) {
    return undefined;
  }

  const normalized = {
    productDescription: trimOptional(input.productDescription),
    userGoal: trimOptional(input.userGoal),
    focusAreas: input.focusAreas ?? [],
    avoidAreas: uniqueStrings(input.avoidAreas ?? []),
    priorityRoutes: uniqueStrings(input.priorityRoutes ?? []),
    riskConcerns: uniqueStrings(input.riskConcerns ?? []),
    customInstructions: trimOptional(input.customInstructions)
  };

  if (
    !normalized.productDescription &&
    !normalized.userGoal &&
    normalized.focusAreas.length === 0 &&
    normalized.avoidAreas.length === 0 &&
    normalized.priorityRoutes.length === 0 &&
    normalized.riskConcerns.length === 0 &&
    !normalized.customInstructions
  ) {
    return undefined;
  }

  return normalized;
}

function detectFocusAreas(brief: Omit<TestBrief, "generatedStrategy">) {
  const text = briefText(brief).toLowerCase();
  const avoided = new Set(detectAvoidAreas(brief).map((item) => item.toLowerCase()));
  return focusAreaCatalog.filter((focusArea) => {
    if (avoided.has(focusArea.label.toLowerCase()) || avoided.has(focusArea.id)) {
      return false;
    }
    return focusArea.keywords.some((keyword) => text.includes(keyword));
  });
}

function detectAvoidAreas(brief: Omit<TestBrief, "generatedStrategy">) {
  const text = briefText(brief);
  const avoidMatches = focusAreaCatalog.filter((focusArea) => {
    const keywordPattern = focusArea.keywords.map(escapeRegExp).join("|");
    return new RegExp(`(?:avoid|skip|do not|don't|never|exclude)[^.\\n]{0,80}(?:${keywordPattern})`, "i").test(text);
  });
  return avoidMatches.map((focusArea) => focusArea.label);
}

function extractRouteHints(brief: Omit<TestBrief, "generatedStrategy">) {
  const text = briefText(brief);
  const routeMatches = text.match(/\/[a-z0-9][a-z0-9/_-]*/gi) ?? [];
  return routeMatches.slice(0, 12);
}

function buildStrategyHints(
  brief: Omit<TestBrief, "generatedStrategy">,
  boostedModules: PlaybookModuleId[],
  boostedPersonas: PersonaId[],
  preferredRoutePatterns: string[],
  excludedRoutePatterns: string[],
  fullSiteCoverage: boolean
): StrategyHint[] {
  const hints: StrategyHint[] = [];
  if (fullSiteCoverage) {
    hints.push({
      id: "hint_full_site",
      kind: "coverage",
      label: "Full-site coverage",
      value: "enabled",
      reason: "The brief asks Shadow to test everything while preserving focus priorities."
    });
  }

  for (const focusArea of brief.focusAreas) {
    hints.push({
      id: `hint_focus_${focusArea.id}`,
      kind: "route",
      label: focusArea.label,
      value: focusArea.routeHints.join(", "),
      reason: `${focusArea.label} was selected or detected from the product brief.`,
      focusAreaId: focusArea.id
    });
  }

  for (const moduleId of boostedModules) {
    hints.push({
      id: `hint_module_${moduleId}`,
      kind: "module",
      label: "Boosted module",
      value: moduleId,
      reason: "A user-prioritized focus area maps to this playbook module."
    });
  }

  for (const personaId of boostedPersonas) {
    hints.push({
      id: `hint_persona_${personaId}`,
      kind: "persona",
      label: "Boosted persona",
      value: personaId,
      reason: "A user-prioritized focus area benefits from this persona."
    });
  }

  for (const pattern of excludedRoutePatterns) {
    hints.push({
      id: `hint_avoid_${slugify(pattern)}`,
      kind: "avoid",
      label: "Avoid area",
      value: pattern,
      reason: "The brief asks Shadow to avoid or deprioritize this area."
    });
  }

  for (const pattern of preferredRoutePatterns) {
    if (hints.some((hint) => hint.kind === "route" && hint.value.includes(pattern))) {
      continue;
    }
    hints.push({
      id: `hint_route_${slugify(pattern)}`,
      kind: "route",
      label: "Priority route",
      value: pattern,
      reason: "The brief includes this route or route-like hint."
    });
  }

  return hints;
}

function summarizeStrategy(brief: Omit<TestBrief, "generatedStrategy">, fullSiteCoverage: boolean) {
  if (brief.focusAreas.length === 0 && !fullSiteCoverage) {
    return "No personalized focus was provided; Shadow will run the selected playbook normally.";
  }

  const focusNames = brief.focusAreas.map((focusArea) => focusArea.label).join(", ");
  return `${fullSiteCoverage ? "Full-site coverage with" : "Personalized"} focus on ${focusNames || "the provided priority routes"}.`;
}

function briefText(brief: Partial<TestBrief>) {
  return [
    brief.productDescription,
    brief.userGoal,
    brief.customInstructions,
    ...(brief.avoidAreas ?? []),
    ...(brief.priorityRoutes ?? []),
    ...(brief.riskConcerns ?? []),
    ...(brief.focusAreas ?? []).flatMap((focusArea) => [focusArea.label, ...focusArea.routeHints])
  ]
    .filter(Boolean)
    .join("\n");
}

function uniqueFocusAreas(focusAreas: FocusArea[]) {
  const seen = new Set<string>();
  return focusAreas.filter((focusArea) => {
    if (seen.has(focusArea.id)) {
      return false;
    }
    seen.add(focusArea.id);
    return true;
  });
}

function uniqueStrings(values: string[]) {
  const seen = new Set<string>();
  return values
    .map((value) => value.trim())
    .filter(Boolean)
    .filter((value) => {
      const key = value.toLowerCase();
      if (seen.has(key)) {
        return false;
      }
      seen.add(key);
      return true;
    });
}

function trimOptional(value?: string) {
  return value?.trim() || undefined;
}

function slugify(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "area";
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

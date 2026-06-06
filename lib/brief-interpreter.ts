import { z } from "zod";
import { personas } from "./personas";
import { playbookModules } from "./playbook";
import { buildTestBrief, focusAreaCatalog } from "./test-brief";
import type {
  BriefInterpretationResult,
  FocusArea,
  FocusIntensity,
  PersonaId,
  PlaybookModuleId,
  TestBrief
} from "./types";

const knownModuleIds = new Set(playbookModules.map((module) => module.id));
const knownPersonaIds = new Set(personas.map((persona) => persona.id));
const knownFocusIds = new Set(focusAreaCatalog.map((focusArea) => focusArea.id));
const knownIntensities = new Set<FocusIntensity>(["normal", "high", "extreme"]);
const defaultGroqModel = "openai/gpt-oss-20b";

const rawFocusAreaSchema = z.object({
  id: z.string(),
  label: z.string(),
  routeHints: z.array(z.string()).default([]),
  moduleBoosts: z.array(z.string()).default([]),
  personaBoosts: z.array(z.string()).default([]),
  intensity: z.enum(["normal", "high", "extreme"]).default("normal")
});

const rawBriefSchema = z.object({
  status: z.enum(["ready", "needs_clarification", "refused"]),
  productDescription: z.string(),
  userGoal: z.string(),
  focusAreas: z.array(rawFocusAreaSchema),
  avoidAreas: z.array(z.string()),
  priorityRoutes: z.array(z.string()),
  riskConcerns: z.array(z.string()),
  customInstructions: z.string(),
  clarifyingQuestions: z.array(z.string()).max(3),
  confidence: z.number().min(0).max(1),
  reasoningSummary: z.string()
});

export async function interpretBrief(input: Partial<TestBrief>): Promise<BriefInterpretationResult> {
  const deterministic = deterministicResult(input);
  if (isVagueBrief(input)) {
    return {
      ...deterministic,
      status: "needs_clarification",
      clarifyingQuestions: buildClarifyingQuestions(input),
      confidence: Math.min(deterministic.confidence, 0.45),
      reasoningSummary: "The brief is too vague to confidently personalize the run without more product context."
    };
  }

  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    return deterministic;
  }

  try {
    const raw = await callGroqBriefInterpreter(input, apiKey);
    return sanitizeBriefInterpretation(raw, input);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Groq brief interpretation failed.";
    return {
      ...deterministic,
      reasoningSummary: `${deterministic.reasoningSummary} Groq fallback reason: ${message}`
    };
  }
}

export function sanitizeBriefInterpretation(raw: unknown, originalInput: Partial<TestBrief>): BriefInterpretationResult {
  const parsed = rawBriefSchema.safeParse(raw);
  if (!parsed.success) {
    return deterministicResult(originalInput);
  }

  const rawBrief = parsed.data;
  if (rawBrief.status === "refused") {
    return {
      status: "refused",
      interpretedBrief: buildTestBrief({
        ...originalInput,
        source: "deterministic",
        confidence: 0.35,
        interpretationStatus: "refused",
        clarifyingQuestions: rawBrief.clarifyingQuestions
      }),
      clarifyingQuestions: rawBrief.clarifyingQuestions,
      confidence: 0.35,
      reasoningSummary: rawBrief.reasoningSummary || "The brief interpreter refused the requested personalization.",
      fallbackUsed: true
    };
  }

  const focusAreas = clampFocusAreas(rawBrief.focusAreas);
  const interpretedBrief = buildTestBrief({
    productDescription: rawBrief.productDescription || originalInput.productDescription,
    userGoal: rawBrief.userGoal || originalInput.userGoal,
    focusAreas,
    avoidAreas: sanitizeStrings(rawBrief.avoidAreas),
    priorityRoutes: sanitizeRouteHints(rawBrief.priorityRoutes),
    riskConcerns: sanitizeStrings(rawBrief.riskConcerns),
    customInstructions: rawBrief.customInstructions || originalInput.customInstructions,
    source: "ai",
    confidence: rawBrief.confidence,
    clarifyingQuestions: rawBrief.clarifyingQuestions,
    interpretationStatus: rawBrief.status
  });

  if (!interpretedBrief) {
    return deterministicResult(originalInput);
  }

  interpretedBrief.generatedStrategy = interpretedBrief.generatedStrategy
    ? {
        ...interpretedBrief.generatedStrategy,
        source: "ai",
        confidence: rawBrief.confidence,
        reasoningSummary: rawBrief.reasoningSummary
      }
    : undefined;

  return {
    status: rawBrief.status,
    interpretedBrief,
    clarifyingQuestions: rawBrief.clarifyingQuestions,
    confidence: rawBrief.confidence,
    reasoningSummary: rawBrief.reasoningSummary,
    fallbackUsed: false
  };
}

function deterministicResult(input: Partial<TestBrief>): BriefInterpretationResult {
  const interpretedBrief = buildTestBrief({
    ...input,
    source: "deterministic",
    interpretationStatus: "fallback"
  });
  return {
    status: "fallback",
    interpretedBrief,
    clarifyingQuestions: interpretedBrief?.clarifyingQuestions ?? [],
    confidence: interpretedBrief?.confidence ?? 0.5,
    reasoningSummary: interpretedBrief?.generatedStrategy?.summary ?? "Rule-based fallback strategy is active.",
    fallbackUsed: true
  };
}

async function callGroqBriefInterpreter(input: Partial<TestBrief>, apiKey: string) {
  const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model: process.env.GROQ_BRIEF_MODEL || defaultGroqModel,
      temperature: 0.1,
      messages: [
        {
          role: "system",
          content: [
            "You are Shadow's guarded product-test brief interpreter.",
            "Convert user testing intent into structured strategy suggestions only.",
            "Never create findings, claim evidence was observed, expand domains, disable safety, or permit real payments/emails/SMS.",
            "Use only known Shadow modules/personas/focus areas when possible. Unknown routes are route hints only.",
            `Known focus ids: ${focusAreaCatalog.map((focusArea) => focusArea.id).join(", ")}.`,
            `Known modules: ${playbookModules.map((module) => module.id).join(", ")}.`,
            `Known personas: ${personas.map((persona) => persona.id).join(", ")}.`
          ].join(" ")
        },
        {
          role: "user",
          content: JSON.stringify({
            productDescription: input.productDescription,
            userGoal: input.userGoal,
            selectedFocusAreas: input.focusAreas?.map((focusArea) => focusArea.label),
            avoidAreas: input.avoidAreas,
            priorityRoutes: input.priorityRoutes,
            riskConcerns: input.riskConcerns,
            customInstructions: input.customInstructions
          })
        }
      ],
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "shadow_brief_interpretation",
          strict: true,
          schema: briefJsonSchema()
        }
      }
    })
  });

  if (!response.ok) {
    throw new Error(`Groq API returned ${response.status}`);
  }

  const body = await response.json();
  const content = body?.choices?.[0]?.message?.content;
  if (!content || typeof content !== "string") {
    throw new Error("Groq response did not include structured content.");
  }
  return JSON.parse(content);
}

function clampFocusAreas(rawFocusAreas: z.infer<typeof rawFocusAreaSchema>[]): FocusArea[] {
  const result: FocusArea[] = [];
  for (const rawFocusArea of rawFocusAreas) {
    const catalogMatch = focusAreaCatalog.find(
      (focusArea) =>
        focusArea.id === rawFocusArea.id ||
        focusArea.label.toLowerCase() === rawFocusArea.label.toLowerCase() ||
        rawFocusArea.routeHints.some((hint) => focusArea.routeHints.includes(hint.toLowerCase()))
    );
    const base = catalogMatch ?? (knownFocusIds.has(rawFocusArea.id) ? focusAreaCatalog.find((item) => item.id === rawFocusArea.id) : undefined);
    if (!base) {
      continue;
    }

    result.push({
      id: base.id,
      label: base.label,
      routeHints: sanitizeRouteHints([...base.routeHints, ...rawFocusArea.routeHints]),
      moduleBoosts: sanitizeModules([...base.moduleBoosts, ...rawFocusArea.moduleBoosts]),
      personaBoosts: sanitizePersonas([...base.personaBoosts, ...rawFocusArea.personaBoosts]),
      intensity: knownIntensities.has(rawFocusArea.intensity) ? rawFocusArea.intensity : base.intensity
    });
  }

  return uniqueBy(result, (focusArea) => focusArea.id);
}

function sanitizeModules(values: string[]): PlaybookModuleId[] {
  return sanitizeStrings(values).filter((value): value is PlaybookModuleId => knownModuleIds.has(value as PlaybookModuleId));
}

function sanitizePersonas(values: string[]): PersonaId[] {
  return sanitizeStrings(values).filter((value): value is PersonaId => knownPersonaIds.has(value as PersonaId));
}

function sanitizeRouteHints(values: string[]) {
  return sanitizeStrings(values)
    .map((value) => value.replace(/^https?:\/\/[^/]+/i, ""))
    .map((value) => value.replace(/[^\w\-/:]/g, ""))
    .filter((value) => value.length > 0)
    .slice(0, 20);
}

function sanitizeStrings(values: string[]) {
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
    })
    .slice(0, 24);
}

function isVagueBrief(input: Partial<TestBrief>) {
  const text = [input.productDescription, input.userGoal, input.customInstructions, ...(input.riskConcerns ?? [])]
    .filter(Boolean)
    .join(" ")
    .trim()
    .toLowerCase();
  if (!text || input.focusAreas?.length || input.priorityRoutes?.length) {
    return false;
  }
  return text.length < 36 || /test (it|this|my app|everything)$/i.test(text);
}

function buildClarifyingQuestions(input: Partial<TestBrief>) {
  const text = [input.productDescription, input.userGoal, input.customInstructions].filter(Boolean).join(" ").toLowerCase();
  const questions = [
    "Which pages or flows should Shadow prioritize first?",
    "Are there any flows Shadow should avoid or only probe safely?",
    "What user action would be most damaging if it broke?"
  ];
  if (/login|auth|account/.test(text)) {
    questions[0] = "Which login method should Shadow prioritize?";
  }
  if (/pricing|billing|checkout|payment/.test(text)) {
    questions[1] = "Should checkout and billing be probed safely or avoided?";
  }
  return questions.slice(0, 3);
}

function uniqueBy<T>(values: T[], keyFn: (value: T) => string) {
  const seen = new Set<string>();
  return values.filter((value) => {
    const key = keyFn(value);
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}

function briefJsonSchema() {
  return {
    type: "object",
    additionalProperties: false,
    required: [
      "status",
      "productDescription",
      "userGoal",
      "focusAreas",
      "avoidAreas",
      "priorityRoutes",
      "riskConcerns",
      "customInstructions",
      "clarifyingQuestions",
      "confidence",
      "reasoningSummary"
    ],
    properties: {
      status: { type: "string", enum: ["ready", "needs_clarification", "refused"] },
      productDescription: { type: "string" },
      userGoal: { type: "string" },
      focusAreas: {
        type: "array",
        maxItems: 10,
        items: {
          type: "object",
          additionalProperties: false,
          required: ["id", "label", "routeHints", "moduleBoosts", "personaBoosts", "intensity"],
          properties: {
            id: { type: "string" },
            label: { type: "string" },
            routeHints: { type: "array", items: { type: "string" } },
            moduleBoosts: { type: "array", items: { type: "string" } },
            personaBoosts: { type: "array", items: { type: "string" } },
            intensity: { type: "string", enum: ["normal", "high", "extreme"] }
          }
        }
      },
      avoidAreas: { type: "array", maxItems: 12, items: { type: "string" } },
      priorityRoutes: { type: "array", maxItems: 12, items: { type: "string" } },
      riskConcerns: { type: "array", maxItems: 12, items: { type: "string" } },
      customInstructions: { type: "string" },
      clarifyingQuestions: { type: "array", maxItems: 3, items: { type: "string" } },
      confidence: { type: "number", minimum: 0, maximum: 1 },
      reasoningSummary: { type: "string" }
    }
  };
}

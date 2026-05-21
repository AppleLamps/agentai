import type {
  AgentAnalysis,
  ClarifierOutput,
  CrossExamination,
  JudgeOutput
} from "./types";

function extractJsonObject(text: string) {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced?.[1] || text;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");

  if (start === -1 || end === -1 || end <= start) {
    throw new Error("The model did not return a JSON object.");
  }

  return candidate.slice(start, end + 1);
}

export function parseJsonObject<T>(text: string): T {
  return JSON.parse(extractJsonObject(text)) as T;
}

function asStringArray(value: unknown) {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

function asToolRequests(value: unknown) {
  if (!Array.isArray(value)) return [];

  return value
    .filter((item): item is Record<string, unknown> => {
      return Boolean(item) && typeof item === "object";
    })
    .map((item) => ({
      toolName: typeof item.toolName === "string" ? item.toolName : "",
      args:
        item.args && typeof item.args === "object" && !Array.isArray(item.args)
          ? (item.args as Record<string, unknown>)
          : {},
      reason: typeof item.reason === "string" ? item.reason : ""
    }))
    .filter((item) => item.toolName && item.reason);
}

export function normalizeClarifier(value: Partial<ClarifierOutput>) {
  return {
    agentId: "clarifier" as const,
    role: "clarifier" as const,
    preciseQuestion:
      typeof value.preciseQuestion === "string"
        ? value.preciseQuestion
        : "Clarify the user's question and evaluate the strongest answer.",
    problemType: asStringArray(value.problemType),
    successCriteria: asStringArray(value.successCriteria),
    contextNeeded: asStringArray(value.contextNeeded),
    toolRequests: asToolRequests(value.toolRequests)
  };
}

export function normalizeAnalysis(
  value: Partial<AgentAnalysis>,
  fallbackAgentId: string,
  fallbackRole: string
): AgentAnalysis {
  const rawClaims = Array.isArray(value.coreClaims)
    ? (value.coreClaims as unknown[])
    : [];

  return {
    agentId:
      typeof value.agentId === "string" ? value.agentId : fallbackAgentId,
    role: typeof value.role === "string" ? value.role : fallbackRole,
    answer: typeof value.answer === "string" ? value.answer : "",
    coreClaims: rawClaims
      .filter((claim): claim is Record<string, unknown> => {
        return Boolean(claim) && typeof claim === "object";
      })
      .map((claim, index) => ({
        id: typeof claim.id === "string" ? claim.id : `${fallbackAgentId}-c${index + 1}`,
        claim: typeof claim.claim === "string" ? claim.claim : "",
        support: typeof claim.support === "string" ? claim.support : "",
        evidenceIds: asStringArray(claim.evidenceIds),
        confidence:
          typeof claim.confidence === "number"
            ? Math.max(0, Math.min(1, claim.confidence))
            : 0.5
      }))
      .filter((claim) => claim.claim),
    assumptions: asStringArray(value.assumptions),
    risks: asStringArray(value.risks),
    toolRequests: asToolRequests(value.toolRequests),
    uncertainties: asStringArray(value.uncertainties)
  };
}

export function normalizeCrossExamination(
  value: Partial<CrossExamination>,
  fallbackAgentId: string,
  fallbackTargetAgentId: string
): CrossExamination {
  const rawCritiques = Array.isArray(value.critiques)
    ? (value.critiques as unknown[])
    : [];

  return {
    agentId:
      typeof value.agentId === "string" ? value.agentId : fallbackAgentId,
    role: typeof value.role === "string" ? value.role : fallbackAgentId,
    targetAgentId:
      typeof value.targetAgentId === "string"
        ? value.targetAgentId
        : fallbackTargetAgentId,
    critiques: rawCritiques
      .filter((critique): critique is Record<string, unknown> => {
        return Boolean(critique) && typeof critique === "object";
      })
      .map((critique) => {
        const severity: "low" | "medium" | "high" =
          critique.severity === "low" ||
          critique.severity === "medium" ||
          critique.severity === "high"
            ? critique.severity
            : "medium";

        return {
          claimId:
            typeof critique.claimId === "string" ? critique.claimId : "unknown",
          critique:
            typeof critique.critique === "string" ? critique.critique : "",
          severity
        };
      })
      .filter((critique) => critique.critique),
    toolRequests: asToolRequests(value.toolRequests)
  };
}

export function normalizeJudge(value: Partial<JudgeOutput>): JudgeOutput {
  const rubric =
    value.rubricScores && typeof value.rubricScores === "object"
      ? (value.rubricScores as Record<string, unknown>)
      : {};

  return {
    finalAnswer:
      typeof value.finalAnswer === "string"
        ? value.finalAnswer
        : "The debate did not produce a final answer.",
    confidence:
      value.confidence === "low" ||
      value.confidence === "medium" ||
      value.confidence === "high"
        ? value.confidence
        : "low",
    confidenceScore:
      typeof value.confidenceScore === "number"
        ? Math.max(0, Math.min(1, value.confidenceScore))
        : 0.3,
    strongestObjection:
      typeof value.strongestObjection === "string"
        ? value.strongestObjection
        : "The strongest objection was not identified.",
    agentDisagreements: asStringArray(value.agentDisagreements),
    rubricScores: {
      factualAccuracy: typeof rubric.factualAccuracy === "number" ? rubric.factualAccuracy : 0,
      logicalConsistency: typeof rubric.logicalConsistency === "number" ? rubric.logicalConsistency : 0,
      evidenceQuality: typeof rubric.evidenceQuality === "number" ? rubric.evidenceQuality : 0,
      handlesObjections: typeof rubric.handlesObjections === "number" ? rubric.handlesObjections : 0,
      practicality: typeof rubric.practicality === "number" ? rubric.practicality : 0,
      riskAwareness: typeof rubric.riskAwareness === "number" ? rubric.riskAwareness : 0,
      overall: typeof rubric.overall === "number" ? rubric.overall : 0
    },
    evidenceUsed: asStringArray(value.evidenceUsed),
    whatWouldChangeTheAnswer: asStringArray(value.whatWouldChangeTheAnswer)
  };
}

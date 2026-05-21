import { DEFAULT_AGENT_MODELS } from "@/lib/defaults";
import type { AgentRole, DebateMode } from "./types";

export type AgentConfig = {
  id: AgentRole;
  name: string;
  model: string;
  temperature: number;
};

export const AGENT_CONFIGS: Record<AgentRole, AgentConfig> = {
  clarifier: {
    id: "clarifier",
    name: "Clarifier Agent",
    model: DEFAULT_AGENT_MODELS.clarifier,
    temperature: 0.2
  },
  advocate: {
    id: "advocate",
    name: "Advocate Agent",
    model: DEFAULT_AGENT_MODELS.advocate,
    temperature: 0.35
  },
  skeptic: {
    id: "skeptic",
    name: "Skeptic Agent",
    model: DEFAULT_AGENT_MODELS.skeptic,
    temperature: 0.35
  },
  alternative_framer: {
    id: "alternative_framer",
    name: "Alternative Framer Agent",
    model: DEFAULT_AGENT_MODELS.alternativeFramer,
    temperature: 0.4
  },
  judge: {
    id: "judge",
    name: "Judge Agent",
    model: DEFAULT_AGENT_MODELS.judge,
    temperature: 0.2
  }
};

export function applyModelOverrides(
  models: string[] | undefined,
  configs = AGENT_CONFIGS
) {
  if (!models?.length) return configs;

  const fallbackModel = models.find((model) => model.trim().length > 0);
  if (!fallbackModel) return configs;

  return Object.fromEntries(
    Object.entries(configs).map(([key, config], index) => [
      key,
      {
        ...config,
        model: models[index] || fallbackModel
      }
    ])
  ) as Record<AgentRole, AgentConfig>;
}

export function modeInstruction(mode: DebateMode) {
  const instructions: Record<DebateMode, string> = {
    truth:
      "Prioritize factual accuracy, calibrated uncertainty, and evidence quality.",
    strategy:
      "Prioritize practical tradeoffs, incentives, implementation risks, and decision quality.",
    policy:
      "Prioritize stakeholders, second-order effects, constraints, legitimacy, and enforceability.",
    devils_advocate:
      "Prioritize strong objections, hidden assumptions, and adversarial tests of the user's preferred answer.",
    consensus:
      "Prioritize a synthesis that preserves valid disagreements instead of forcing false agreement."
  };

  return instructions[mode];
}

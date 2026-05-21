export const DEFAULT_MODEL = "openai/gpt-5.4-nano";

export const DEFAULT_AGENT_MODELS = {
  clarifier: "openai/gpt-5.4-nano",
  advocate: "openai/gpt-5.4-nano",
  skeptic: "openai/gpt-5.4-nano",
  alternativeFramer: "openai/gpt-5.4-nano",
  judge: "openai/gpt-5.4-nano"
} as const;

export const SUGGESTED_PROMPTS = [
  "Help me decide whether to take this job offer.",
  "Stress-test this plan before I commit to it.",
  "What is the strongest argument against this idea?",
  "Compare two options and judge which one is better.",
  "Find the assumptions in this argument.",
  "Give me a final recommendation after debate."
];

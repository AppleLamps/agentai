export type ToolDefinition = {
  name: string;
  description: string;
  readOnly: boolean;
  enabled: boolean;
};

export const TOOL_CATALOG: Record<string, ToolDefinition> = {
  calculator: {
    name: "calculator",
    description: "Safely evaluates basic arithmetic expressions.",
    readOnly: true,
    enabled: true
  },
  web_search: {
    name: "web_search",
    description: "Runs OpenRouter's openrouter:web_search server tool for current web evidence.",
    readOnly: true,
    enabled: true
  },
  fetch_url: {
    name: "fetch_url",
    description: "Fetches a URL when implemented. Stubbed in the MVP.",
    readOnly: true,
    enabled: true
  },
  source_summarizer: {
    name: "source_summarizer",
    description: "Summarizes retrieved source text. Stubbed in the MVP.",
    readOnly: true,
    enabled: true
  },
  claim_extractor: {
    name: "claim_extractor",
    description: "Extracts claims from provided text with a lightweight helper.",
    readOnly: true,
    enabled: true
  },
  argument_mapper: {
    name: "argument_mapper",
    description: "Maps a short argument into claims, objections, and assumptions.",
    readOnly: true,
    enabled: true
  }
};

export function getToolDefinition(name: string) {
  return TOOL_CATALOG[name];
}

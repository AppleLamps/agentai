import { calculateExpression } from "./calculator";
import { getToolDefinition } from "./tool-catalog";
import { fetchUrl, runWebSearch } from "./web-search";
import type { EvidenceItem, ToolCallRecord, ToolRequestInput } from "@/lib/agents/types";

function stableArgs(args: Record<string, unknown>) {
  return JSON.stringify(
    Object.keys(args)
      .sort()
      .reduce<Record<string, unknown>>((result, key) => {
        result[key] = args[key];
        return result;
      }, {})
  );
}

export function toolRequestKey(request: ToolRequestInput) {
  return `${request.toolName}:${stableArgs(request.args)}`;
}

function summarizeResult(toolName: string, result: unknown) {
  if (toolName === "calculator") {
    return `Calculator result: ${String(result)}`;
  }

  if (result && typeof result === "object" && "summary" in result) {
    const summary = (result as { summary?: unknown }).summary;
    if (typeof summary === "string") return summary;
  }

  return `${toolName} returned structured data.`;
}

export async function runApprovedToolRequest({
  request,
  requestingAgentId,
  seenKeys
}: {
  request: ToolRequestInput;
  requestingAgentId: string;
  seenKeys: Set<string>;
}) {
  const timestamp = new Date().toISOString();
  const id = `tool-${timestamp}-${Math.random().toString(16).slice(2)}`;
  const definition = getToolDefinition(request.toolName);
  const duplicate = seenKeys.has(toolRequestKey(request));

  const baseRecord: ToolCallRecord = {
    id,
    requestingAgentId,
    toolName: request.toolName,
    args: request.args,
    reason: request.reason,
    approved: false,
    timestamp
  };

  if (!definition || !definition.enabled || !definition.readOnly) {
    return {
      record: {
        ...baseRecord,
        error: "Tool request rejected. The tool is unavailable or is not read-only."
      },
      evidence: null
    };
  }

  if (duplicate) {
    return {
      record: {
        ...baseRecord,
        error: "Tool request rejected as a duplicate within this debate run."
      },
      evidence: null
    };
  }

  seenKeys.add(toolRequestKey(request));

  try {
    let result: unknown;

    if (request.toolName === "calculator") {
      const expression =
        typeof request.args.expression === "string"
          ? request.args.expression
          : "";
      result = calculateExpression(expression);
    } else if (request.toolName === "web_search") {
      result = await runWebSearch(request.args);
    } else if (request.toolName === "fetch_url") {
      result = await fetchUrl(request.args);
    } else if (request.toolName === "source_summarizer") {
      result = {
        status: "not_implemented",
        summary:
          "source_summarizer is stubbed. Add retrieved text and a summarizer provider before using this as evidence."
      };
    } else if (request.toolName === "claim_extractor") {
      const text = typeof request.args.text === "string" ? request.args.text : "";
      result = {
        claims: text
          .split(/[.!?]\s+/)
          .map((claim) => claim.trim())
          .filter(Boolean)
          .slice(0, 8)
      };
    } else if (request.toolName === "argument_mapper") {
      const text = typeof request.args.text === "string" ? request.args.text : "";
      result = {
        summary: "Lightweight argument map generated from provided text.",
        claims: text
          .split(/[.!?]\s+/)
          .map((claim) => claim.trim())
          .filter(Boolean)
          .slice(0, 8),
        assumptions: [],
        objections: []
      };
    } else {
      throw new Error("Unknown tool.");
    }

    const record: ToolCallRecord = {
      ...baseRecord,
      approved: true,
      result
    };
    const evidence: EvidenceItem = {
      id: `ev-${id}`,
      source: request.toolName,
      summary: summarizeResult(request.toolName, result),
      content: JSON.stringify(result),
      toolCallId: id,
      timestamp
    };

    return { record, evidence };
  } catch (caught) {
    return {
      record: {
        ...baseRecord,
        approved: true,
        error: caught instanceof Error ? caught.message : "Tool execution failed."
      },
      evidence: null
    };
  }
}

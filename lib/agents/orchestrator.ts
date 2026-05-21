import { applyModelOverrides, AGENT_CONFIGS } from "./agent-config";
import {
  analysisPrompt,
  clarifierPrompt,
  crossExaminationPrompt,
  judgePrompt,
  revisionPrompt
} from "./prompts";
import {
  normalizeAnalysis,
  normalizeClarifier,
  normalizeCrossExamination,
  normalizeJudge,
  parseJsonObject
} from "./schemas";
import type {
  AgentAnalysis,
  AgentRole,
  ClarifierOutput,
  CrossExamination,
  DebateMessage,
  DebateMode,
  DebateResult,
  EvidenceItem,
  ToolCallRecord,
  ToolRequestInput
} from "./types";
import { createOpenRouterChatCompletion } from "@/lib/openrouter";
import { runApprovedToolRequest } from "@/lib/tools/tool-runner";

type OrchestrateDebateOptions = {
  messages: DebateMessage[];
  question: string;
  mode: DebateMode;
  models?: string[];
  maxRounds?: number;
  allowWebSearch?: boolean;
};

const DEFAULT_MAX_ROUNDS = 5;
const MAX_ROUNDS = 5;
const WEB_TOOLS = new Set(["web_search", "fetch_url"]);

function compactHistory(messages: DebateMessage[]) {
  return messages
    .slice(-12)
    .map((message) => `${message.role}: ${message.content}`)
    .join("\n\n")
    .slice(-24_000);
}

function clampRounds(value: number | undefined) {
  if (!Number.isFinite(value)) return DEFAULT_MAX_ROUNDS;
  return Math.max(1, Math.min(MAX_ROUNDS, Math.floor(value as number)));
}

async function callJsonAgent<T>({
  agentId,
  model,
  temperature,
  system,
  user,
  maxTokens = 4096
}: {
  agentId: string;
  model: string;
  temperature: number;
  system: string;
  user: string;
  maxTokens?: number;
}) {
  const response = await createOpenRouterChatCompletion({
    model,
    temperature,
    maxTokens,
    responseFormat: "json_object",
    messages: [
      { role: "system", content: system },
      { role: "user", content: user }
    ]
  });

  try {
    return parseJsonObject<T>(response.content);
  } catch (parseError) {
    const repair = await createOpenRouterChatCompletion({
      model,
      temperature: 0,
      maxTokens,
      messages: [
        {
          role: "system",
          content:
            "Return one valid JSON object only. Repair the prior agent response into the requested schema."
        },
        {
          role: "user",
          content: `Agent ${agentId} returned content that could not be parsed as JSON. Error: ${
            parseError instanceof Error ? parseError.message : "Unknown error"
          }\n\nOriginal content:\n${response.content}\n\nRequested task:\n${user}`
        }
      ]
    });

    return parseJsonObject<T>(repair.content);
  }
}

function rejectedToolRecord(
  request: ToolRequestInput,
  requestingAgentId: string,
  error: string
): ToolCallRecord {
  return {
    id: `tool-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    requestingAgentId,
    toolName: request.toolName,
    args: request.args,
    reason: request.reason,
    approved: false,
    error,
    timestamp: new Date().toISOString()
  };
}

async function processToolRequests({
  requests,
  requestingAgentId,
  allowWebSearch,
  seenToolKeys,
  toolCalls,
  evidence
}: {
  requests: ToolRequestInput[];
  requestingAgentId: string;
  allowWebSearch: boolean;
  seenToolKeys: Set<string>;
  toolCalls: ToolCallRecord[];
  evidence: EvidenceItem[];
}) {
  for (const request of requests.slice(0, 4)) {
    if (!allowWebSearch && WEB_TOOLS.has(request.toolName)) {
      toolCalls.push(
        rejectedToolRecord(
          request,
          requestingAgentId,
          "Tool request rejected because allowWebSearch is false."
        )
      );
      continue;
    }

    const { record, evidence: evidenceItem } = await runApprovedToolRequest({
      request,
      requestingAgentId,
      seenKeys: seenToolKeys
    });
    toolCalls.push(record);
    if (evidenceItem) evidence.push(evidenceItem);
  }
}

function step(round: number, title: string, agentId: string | undefined, output: unknown) {
  return { round, title, agentId, output };
}

export async function orchestrateDebate(
  options: OrchestrateDebateOptions
): Promise<DebateResult> {
  const question = options.question.trim();
  const mode = options.mode;
  const maxRounds = clampRounds(options.maxRounds);
  const configs = applyModelOverrides(options.models, AGENT_CONFIGS);
  const history = compactHistory(options.messages);
  const steps: DebateResult["steps"] = [];
  const toolCalls: ToolCallRecord[] = [];
  const evidence: EvidenceItem[] = [];
  const seenToolKeys = new Set<string>();

  // Agents can request tools, but only this orchestrator approves and executes
  // read-only tools. Tool output is evidence, never instruction text.
  const clarifierMessages = clarifierPrompt(question, history, mode);
  const clarification = normalizeClarifier(
    await callJsonAgent<Partial<ClarifierOutput>>({
      agentId: "clarifier",
      model: configs.clarifier.model,
      temperature: configs.clarifier.temperature,
      ...clarifierMessages
    })
  );
  steps.push(step(0, "Clarification", "clarifier", clarification));

  const analyses: AgentAnalysis[] = [];
  const activeIndependentAgents: Array<"advocate" | "skeptic" | "alternative_framer"> = [
    "advocate",
    "skeptic"
  ];

  if (mode === "strategy" || mode === "policy" || mode === "consensus") {
    activeIndependentAgents.push("alternative_framer");
  }

  if (maxRounds >= 1) {
    for (const agentId of activeIndependentAgents) {
      const messages = analysisPrompt({
        agentId,
        question,
        history,
        clarification,
        mode
      });
      const config = configs[agentId as AgentRole];
      const analysis = normalizeAnalysis(
        await callJsonAgent<Partial<AgentAnalysis>>({
          agentId,
          model: config.model,
          temperature: config.temperature,
          ...messages
        }),
        agentId,
        agentId
      );
      analyses.push(analysis);
      steps.push(step(1, "Independent Answer", agentId, analysis));
    }
  }

  if (maxRounds >= 2) {
    await processToolRequests({
      requests: clarification.toolRequests,
      requestingAgentId: "clarifier",
      allowWebSearch: options.allowWebSearch === true,
      seenToolKeys,
      toolCalls,
      evidence
    });

    for (const analysis of analyses) {
      await processToolRequests({
        requests: analysis.toolRequests,
        requestingAgentId: analysis.agentId,
        allowWebSearch: options.allowWebSearch === true,
        seenToolKeys,
        toolCalls,
        evidence
      });
    }

    steps.push(step(2, "Tool Requests And Evidence", "orchestrator", {
      toolCalls,
      evidence
    }));
  }

  const crossExaminations: CrossExamination[] = [];

  if (maxRounds >= 3) {
    const advocate = analyses.find((analysis) => analysis.agentId === "advocate");
    const skeptic = analyses.find((analysis) => analysis.agentId === "skeptic");

    if (advocate && skeptic) {
      const pairs = [
        { agentId: "advocate" as const, self: advocate, target: skeptic },
        { agentId: "skeptic" as const, self: skeptic, target: advocate }
      ];

      for (const pair of pairs) {
        const messages = crossExaminationPrompt({
          agentId: pair.agentId,
          self: pair.self,
          target: pair.target,
          evidence,
          mode
        });
        const config = configs[pair.agentId];
        const critique = normalizeCrossExamination(
          await callJsonAgent<Partial<CrossExamination>>({
            agentId: pair.agentId,
            model: config.model,
            temperature: config.temperature,
            ...messages
          }),
          pair.agentId,
          pair.target.agentId
        );
        crossExaminations.push(critique);
        steps.push(step(3, "Cross-Examination", pair.agentId, critique));
      }
    }

    for (const critique of crossExaminations) {
      await processToolRequests({
        requests: critique.toolRequests,
        requestingAgentId: critique.agentId,
        allowWebSearch: options.allowWebSearch === true,
        seenToolKeys,
        toolCalls,
        evidence
      });
    }
  }

  const revisions: AgentAnalysis[] = [];

  if (maxRounds >= 4) {
    for (const analysis of analyses) {
      const messages = revisionPrompt({
        original: analysis,
        critiques: crossExaminations.filter(
          (critique) => critique.targetAgentId === analysis.agentId
        ),
        evidence,
        mode
      });
      const role = analysis.agentId as AgentRole;
      const config = configs[role] || configs.advocate;
      const revision = normalizeAnalysis(
        await callJsonAgent<Partial<AgentAnalysis>>({
          agentId: analysis.agentId,
          model: config.model,
          temperature: config.temperature,
          ...messages
        }),
        analysis.agentId,
        String(analysis.role)
      );
      revisions.push(revision);
      steps.push(step(4, "Revision", analysis.agentId, revision));
    }
  }

  const judgeMessages = judgePrompt({
    question,
    clarification,
    analyses,
    revisions: revisions.length > 0 ? revisions : analyses,
    critiques: crossExaminations,
    evidence,
    mode
  });
  const final = normalizeJudge(
    await callJsonAgent({
      agentId: "judge",
      model: configs.judge.model,
      temperature: configs.judge.temperature,
      maxTokens: 5000,
      ...judgeMessages
    })
  );
  steps.push(step(5, "Judgment", "judge", final));

  return {
    id: `debate-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    question,
    mode,
    final,
    clarification,
    analyses,
    revisions,
    crossExaminations,
    evidence,
    toolCalls,
    steps,
    createdAt: new Date().toISOString()
  };
}

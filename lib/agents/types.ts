export type DebateMode =
  | "truth"
  | "strategy"
  | "policy"
  | "devils_advocate"
  | "consensus";

export type AgentRole =
  | "clarifier"
  | "advocate"
  | "skeptic"
  | "alternative_framer"
  | "judge";

export type DebateMessage = {
  role: "user" | "assistant" | "system";
  content: string;
};

export type ToolRequestInput = {
  toolName: string;
  args: Record<string, unknown>;
  reason: string;
};

export type ToolCallRecord = ToolRequestInput & {
  id: string;
  requestingAgentId: string;
  approved: boolean;
  result?: unknown;
  error?: string;
  timestamp: string;
};

export type EvidenceItem = {
  id: string;
  source: string;
  summary: string;
  content?: string;
  toolCallId?: string;
  timestamp: string;
};

export type AgentClaim = {
  id: string;
  claim: string;
  support: string;
  evidenceIds: string[];
  confidence: number;
};

export type AgentAnalysis = {
  agentId: string;
  role: AgentRole | string;
  answer: string;
  coreClaims: AgentClaim[];
  assumptions: string[];
  risks: string[];
  toolRequests: ToolRequestInput[];
  uncertainties: string[];
};

export type ClarifierOutput = {
  agentId: "clarifier";
  role: "clarifier";
  preciseQuestion: string;
  problemType: string[];
  successCriteria: string[];
  contextNeeded: string[];
  toolRequests: ToolRequestInput[];
};

export type CrossExamination = {
  agentId: string;
  role: AgentRole | string;
  targetAgentId: string;
  critiques: Array<{
    claimId: string;
    critique: string;
    severity: "low" | "medium" | "high";
  }>;
  toolRequests: ToolRequestInput[];
};

export type JudgeOutput = {
  finalAnswer: string;
  confidence: "low" | "medium" | "high";
  confidenceScore: number;
  strongestObjection: string;
  agentDisagreements: string[];
  rubricScores: {
    factualAccuracy: number;
    logicalConsistency: number;
    evidenceQuality: number;
    handlesObjections: number;
    practicality: number;
    riskAwareness: number;
    overall: number;
  };
  evidenceUsed: string[];
  whatWouldChangeTheAnswer: string[];
};

export type DebateStep = {
  round: number;
  title: string;
  agentId?: string;
  output: unknown;
};

export type DebateResult = {
  id: string;
  question: string;
  mode: DebateMode;
  final: JudgeOutput;
  clarification: ClarifierOutput;
  analyses: AgentAnalysis[];
  revisions: AgentAnalysis[];
  crossExaminations: CrossExamination[];
  evidence: EvidenceItem[];
  toolCalls: ToolCallRecord[];
  steps: DebateStep[];
  createdAt: string;
};

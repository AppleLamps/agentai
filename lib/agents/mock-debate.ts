import type { DebateMessage, DebateMode, DebateResult } from "./types";

function compactQuestion(question: string) {
  const trimmed = question.trim().replace(/\s+/g, " ");
  return trimmed.length > 120 ? `${trimmed.slice(0, 117)}...` : trimmed;
}

export function createMockDebateResult({
  messages,
  question,
  mode
}: {
  messages: DebateMessage[];
  question: string;
  mode: DebateMode;
}): DebateResult {
  const now = new Date().toISOString();
  const shortQuestion = compactQuestion(question);
  const clarification = {
    agentId: "clarifier" as const,
    role: "clarifier" as const,
    preciseQuestion: `What is the best supported answer to this test prompt: "${shortQuestion}"?`,
    problemType: ["mixed", mode],
    successCriteria: [
      "Separate claims from assumptions.",
      "Surface the strongest objection.",
      "Produce a clear recommendation with calibrated confidence."
    ],
    contextNeeded: [
      "This is mock data, so no real model or web evidence was consulted."
    ],
    toolRequests: [
      {
        toolName: "calculator",
        args: { expression: "2 + 2" },
        reason: "Demonstrate a read-only tool request in mock mode."
      }
    ]
  };
  const evidence = [
    {
      id: "ev-mock-calculator",
      source: "calculator",
      summary: "MOCK EVIDENCE: calculator returned 4 for a test expression.",
      content: JSON.stringify({ expression: "2 + 2", result: 4 }),
      toolCallId: "tool-mock-calculator",
      timestamp: now
    },
    {
      id: "ev-mock-context",
      source: "mock",
      summary:
        "MOCK EVIDENCE: generated locally because AGENTAI_MOCK_DEBATE=true.",
      content: JSON.stringify({
        messageCount: messages.length,
        note: "No OpenRouter request was made."
      }),
      timestamp: now
    }
  ];
  const analyses = [
    {
      agentId: "advocate",
      role: "advocate",
      answer:
        "MOCK TEST DATA: The strongest practical answer is to proceed only after naming the decision criteria and checking the highest-risk assumption.",
      coreClaims: [
        {
          id: "advocate-c1",
          claim:
            "A clear decision criterion reduces the chance of optimizing for the wrong outcome.",
          support: "The prompt is under-specified in mock mode, so criteria matter more than detail.",
          evidenceIds: ["ev-mock-context"],
          confidence: 0.72
        }
      ],
      assumptions: [
        "The user wants a reasoning workflow rather than a simple factual answer."
      ],
      risks: [
        "The mock answer may look polished despite containing no real model judgment."
      ],
      toolRequests: [
        {
          toolName: "calculator",
          args: { expression: "2 + 2" },
          reason: "Demonstrate tool plumbing."
        }
      ],
      uncertainties: [
        "The real answer could change with actual domain context or live evidence."
      ]
    },
    {
      agentId: "skeptic",
      role: "skeptic",
      answer:
        "MOCK TEST DATA: The main weakness is that the prompt may hide missing context, incentives, or constraints that would change the recommendation.",
      coreClaims: [
        {
          id: "skeptic-c1",
          claim:
            "A confident answer is premature when the inputs are incomplete.",
          support: "The mock debate has no real external evidence or follow-up context.",
          evidenceIds: ["ev-mock-context"],
          confidence: 0.8
        }
      ],
      assumptions: [
        "The user has not provided all relevant constraints."
      ],
      risks: [
        "A mock synthesis can overstate certainty."
      ],
      toolRequests: [],
      uncertainties: [
        "Which constraints matter most is unknown in mock mode."
      ]
    }
  ];
  const crossExaminations = [
    {
      agentId: "skeptic",
      role: "skeptic",
      targetAgentId: "advocate",
      critiques: [
        {
          claimId: "advocate-c1",
          critique:
            "The claim is directionally reasonable, but it is generic because mock mode does not inspect real evidence.",
          severity: "medium" as const
        }
      ],
      toolRequests: []
    },
    {
      agentId: "advocate",
      role: "advocate",
      targetAgentId: "skeptic",
      critiques: [
        {
          claimId: "skeptic-c1",
          critique:
            "The caution is valid, but it should still produce a usable next step.",
          severity: "low" as const
        }
      ],
      toolRequests: []
    }
  ];
  const revisions = [
    {
      ...analyses[0],
      answer:
        "MOCK TEST DATA: Proceed by turning the question into criteria, testing the riskiest assumption, then making a provisional recommendation."
    },
    {
      ...analyses[1],
      answer:
        "MOCK TEST DATA: Keep confidence moderate until real evidence or user context is available."
    }
  ];
  const final = {
    finalAnswer:
      "MOCK TEST DATA ONLY. AGENTAI_MOCK_DEBATE=true, so this response was generated locally without OpenRouter. The test synthesis is: define the success criteria, identify the riskiest assumption, gather evidence for that assumption, then make a provisional decision with medium confidence.",
    confidence: "medium" as const,
    confidenceScore: 0.58,
    strongestObjection:
      "Because this is mock data, it cannot validate facts, current conditions, or domain-specific constraints.",
    agentDisagreements: [
      "Advocate favored an actionable provisional recommendation.",
      "Skeptic emphasized missing context and weak evidence.",
      "Judge weighted usefulness and calibration over confidence."
    ],
    rubricScores: {
      factualAccuracy: 4,
      logicalConsistency: 7,
      evidenceQuality: 3,
      handlesObjections: 7,
      practicality: 7,
      riskAwareness: 8,
      overall: 6
    },
    evidenceUsed: ["ev-mock-calculator", "ev-mock-context"],
    whatWouldChangeTheAnswer: [
      "Real OpenRouter model output.",
      "Live web evidence when Web is enabled.",
      "More user context about constraints and stakes."
    ]
  };
  const toolCalls = [
    {
      id: "tool-mock-calculator",
      requestingAgentId: "advocate",
      toolName: "calculator",
      args: { expression: "2 + 2" },
      reason: "Demonstrate mock tool-call recording.",
      approved: true,
      result: 4,
      timestamp: now
    }
  ];
  const steps = [
    { round: 0, title: "Mock Clarification", agentId: "clarifier", output: clarification },
    { round: 1, title: "Mock Independent Answers", agentId: "advocate", output: analyses[0] },
    { round: 1, title: "Mock Independent Answers", agentId: "skeptic", output: analyses[1] },
    { round: 2, title: "Mock Evidence", agentId: "orchestrator", output: { toolCalls, evidence } },
    { round: 3, title: "Mock Cross-Examination", agentId: "skeptic", output: crossExaminations[0] },
    { round: 4, title: "Mock Revision", agentId: "advocate", output: revisions[0] },
    { round: 5, title: "Mock Judgment", agentId: "judge", output: final }
  ];

  return {
    id: `mock-debate-${Date.now()}`,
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
    createdAt: now
  };
}

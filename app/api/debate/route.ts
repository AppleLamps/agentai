import { NextResponse } from "next/server";
import { createMockDebateResult } from "@/lib/agents/mock-debate";
import { orchestrateDebate } from "@/lib/agents/orchestrator";
import type { DebateMessage, DebateMode } from "@/lib/agents/types";

type DebateRequest = {
  messages?: DebateMessage[];
  question?: string;
  mode?: DebateMode;
  models?: string[];
  maxRounds?: number;
  allowWebSearch?: boolean;
};

type RateLimitBucket = {
  windowStart: number;
  cost: number;
};

const MAX_REQUEST_BODY_CHARS = 2_000_000;
const MAX_MESSAGES = 512;
const MAX_MESSAGE_CHARS = 1_000_000;
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMIT_MAX_COST = 10;
const rateLimitBuckets = new Map<string, RateLimitBucket>();

function clientIp(request: Request) {
  const forwardedFor = request.headers.get("x-forwarded-for");
  const firstForwardedIp = forwardedFor?.split(",")[0]?.trim();

  return (
    firstForwardedIp ||
    request.headers.get("x-real-ip") ||
    request.headers.get("cf-connecting-ip") ||
    "unknown"
  );
}

function rateLimitError(key: string, cost: number) {
  const now = Date.now();
  const existing = rateLimitBuckets.get(key);

  for (const [bucketKey, bucket] of rateLimitBuckets) {
    if (now - bucket.windowStart >= RATE_LIMIT_WINDOW_MS) {
      rateLimitBuckets.delete(bucketKey);
    }
  }

  if (!existing || now - existing.windowStart >= RATE_LIMIT_WINDOW_MS) {
    rateLimitBuckets.set(key, { windowStart: now, cost });
    return null;
  }

  if (existing.cost + cost > RATE_LIMIT_MAX_COST) {
    return Math.ceil((RATE_LIMIT_WINDOW_MS - (now - existing.windowStart)) / 1000);
  }

  existing.cost += cost;
  return null;
}

function isDebateMode(value: unknown): value is DebateMode {
  return (
    value === "truth" ||
    value === "strategy" ||
    value === "policy" ||
    value === "devils_advocate" ||
    value === "consensus"
  );
}

function isDebateMessage(value: unknown): value is DebateMessage {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<DebateMessage>;

  return (
    (candidate.role === "user" ||
      candidate.role === "assistant" ||
      candidate.role === "system") &&
    typeof candidate.content === "string" &&
    candidate.content.trim().length > 0 &&
    candidate.content.length <= MAX_MESSAGE_CHARS
  );
}

function newestUserQuestion(messages: DebateMessage[]) {
  return [...messages]
    .reverse()
    .find((message) => message.role === "user")
    ?.content.trim();
}

function isMockDebateMode() {
  return process.env.AGENTAI_MOCK_DEBATE === "true";
}

function readableError(value: unknown) {
  if (value instanceof Error) return value.message;
  if (typeof value === "string") return value;

  if (value && typeof value === "object") {
    const candidate = value as {
      message?: unknown;
      error?: unknown;
      detail?: unknown;
    };

    if (typeof candidate.message === "string") return candidate.message;
    if (typeof candidate.error === "string") return candidate.error;
    if (typeof candidate.detail === "string") return candidate.detail;

    try {
      return JSON.stringify(value);
    } catch {
      return "The debate request failed with an unreadable error object.";
    }
  }

  return "The debate request failed.";
}

export async function POST(request: Request) {
  let body: DebateRequest;

  try {
    const contentLength = Number(request.headers.get("content-length") || "0");

    if (contentLength > MAX_REQUEST_BODY_CHARS) {
      return NextResponse.json(
        {
          error: `Request body is too large. Keep it under ${MAX_REQUEST_BODY_CHARS.toLocaleString()} characters.`
        },
        { status: 413 }
      );
    }

    const rawBody = await request.text();

    if (rawBody.length > MAX_REQUEST_BODY_CHARS) {
      return NextResponse.json(
        {
          error: `Request body is too large. Keep it under ${MAX_REQUEST_BODY_CHARS.toLocaleString()} characters.`
        },
        { status: 413 }
      );
    }

    body = JSON.parse(rawBody) as DebateRequest;
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const messages = Array.isArray(body.messages)
    ? body.messages.filter(isDebateMessage).slice(-MAX_MESSAGES)
    : [];
  const question =
    typeof body.question === "string" && body.question.trim()
      ? body.question.trim()
      : newestUserQuestion(messages);

  if (!question) {
    return NextResponse.json(
      { error: "A question or at least one user message is required." },
      { status: 400 }
    );
  }

  const mode = isDebateMode(body.mode) ? body.mode : "truth";
  const mockDebateMode = isMockDebateMode();

  if (!mockDebateMode && !process.env.OPENROUTER_API_KEY) {
    return NextResponse.json(
      {
        error:
          "Missing OPENROUTER_API_KEY. Add it to .env.local and restart the dev server, or set AGENTAI_MOCK_DEBATE=true for local mock responses."
      },
      { status: 500 }
    );
  }

  const retryAfterSeconds = rateLimitError(clientIp(request), 2);

  if (retryAfterSeconds) {
    return NextResponse.json(
      { error: "Too many debate requests. Wait a moment, then retry." },
      {
        status: 429,
        headers: { "Retry-After": String(retryAfterSeconds) }
      }
    );
  }

  if (mockDebateMode) {
    return NextResponse.json({
      debate: createMockDebateResult({
        messages,
        question,
        mode
      })
    });
  }

  try {
    const result = await orchestrateDebate({
      messages,
      question,
      mode,
      models: Array.isArray(body.models)
        ? body.models.filter((model): model is string => typeof model === "string")
        : undefined,
      maxRounds: body.maxRounds,
      allowWebSearch: body.allowWebSearch === true
    });

    return NextResponse.json({ debate: result });
  } catch (caught) {
    return NextResponse.json(
      {
        error: readableError(caught)
      },
      { status: 502 }
    );
  }
}

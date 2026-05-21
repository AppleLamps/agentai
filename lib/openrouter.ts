type ChatRole = "system" | "user" | "assistant";

export type OpenRouterTextMessage = {
  role: ChatRole;
  content: string;
};

export type OpenRouterChatOptions = {
  model: string;
  messages: OpenRouterTextMessage[];
  temperature?: number;
  maxTokens?: number;
  responseFormat?: "json_object";
  tools?: unknown[];
};

type OpenRouterResponse = {
  choices?: Array<{
    message?: {
      content?: string;
      annotations?: unknown[];
    };
  }>;
  error?: unknown;
};

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";

export function openRouterErrorMessage(status: number, fallback?: string) {
  if (status === 400) {
    return fallback || "OpenRouter rejected the request. Check the model, messages, or response format.";
  }
  if (status === 401) {
    return "OpenRouter authentication failed. Check OPENROUTER_API_KEY in .env.local.";
  }
  if (status === 429) {
    return "OpenRouter rate limit reached. Wait a moment, then retry.";
  }
  if (status >= 500) {
    return "OpenRouter is having trouble right now. Please retry in a moment.";
  }
  return fallback || "The OpenRouter request failed.";
}

function openRouterErrorDetail(error: unknown) {
  if (typeof error === "string") return error;

  if (error && typeof error === "object") {
    const candidate = error as {
      message?: unknown;
      error?: unknown;
      detail?: unknown;
    };

    if (typeof candidate.message === "string") return candidate.message;
    if (typeof candidate.error === "string") return candidate.error;
    if (typeof candidate.detail === "string") return candidate.detail;

    try {
      return JSON.stringify(error);
    } catch {
      return undefined;
    }
  }

  return undefined;
}

function attributionHeaders() {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
    "Content-Type": "application/json",
    "X-OpenRouter-Cache": "true",
    "X-OpenRouter-Cache-TTL": process.env.OPENROUTER_CACHE_TTL_SECONDS || "300"
  };

  headers["HTTP-Referer"] =
    process.env.OPENROUTER_SITE_URL || "http://localhost:3000";
  headers["X-OpenRouter-Title"] =
    process.env.OPENROUTER_APP_TITLE || "AgentAI";

  return headers;
}

export async function createOpenRouterChatCompletion(
  options: OpenRouterChatOptions
) {
  if (!process.env.OPENROUTER_API_KEY) {
    throw new Error(
      "Missing OPENROUTER_API_KEY. Add it to .env.local and restart the dev server."
    );
  }

  const body: Record<string, unknown> = {
    model: options.model,
    messages: options.messages,
    temperature: options.temperature ?? 0.35,
    max_tokens: options.maxTokens ?? 4096,
    stream: false
  };

  if (options.responseFormat === "json_object") {
    body.response_format = { type: "json_object" };
  }

  if (options.tools) {
    body.tools = options.tools;
  }

  const response = await fetch(OPENROUTER_URL, {
    method: "POST",
    headers: attributionHeaders(),
    body: JSON.stringify(body)
  });

  const data = (await response.json().catch(() => ({}))) as OpenRouterResponse;

  if (!response.ok) {
    throw new Error(
      openRouterErrorMessage(response.status, openRouterErrorDetail(data.error))
    );
  }

  const content = data.choices?.[0]?.message?.content?.trim();

  if (!content) {
    throw new Error("OpenRouter returned no assistant content.");
  }

  return {
    content,
    annotations: data.choices?.[0]?.message?.annotations,
    cache: {
      status: response.headers.get("X-OpenRouter-Cache-Status"),
      age: response.headers.get("X-OpenRouter-Cache-Age"),
      ttl: response.headers.get("X-OpenRouter-Cache-TTL"),
      generationId: response.headers.get("X-Generation-Id")
    }
  };
}

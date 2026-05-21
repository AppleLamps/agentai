# AgentAI

AgentAI is a polished Next.js app for adversarial multi-agent reasoning powered
by OpenRouter. A user enters a question, decision, topic, or problem, then the
backend runs a small debate between specialized agents and returns a judged
synthesis.

The app was repurposed from the previous chatbot UI. The familiar chat layout,
sidebar, local conversation history, markdown rendering, attachments, copy,
retry, share/export, voice input, and mobile behavior are preserved where
practical.

## What AgentAI Does

AgentAI is designed to surface assumptions, objections, tradeoffs, and evidence.
It should not be treated as unbiased truth or as a majority vote machine.

Default MVP flow:

1. Clarifier Agent turns the prompt into a precise question and success criteria.
2. Advocate Agent produces the strongest practical answer.
3. Skeptic Agent challenges assumptions, weak evidence, bias, and missing context.
4. Agents can request read-only tools.
5. The orchestrator validates, deduplicates, and executes approved tool requests.
6. Agents cross-examine each other and revise their positions.
7. Judge Agent scores the positions and writes the final synthesis.

The final answer includes confidence, strongest objection, disagreements,
agent trace, and evidence used. Advanced trace details are hidden behind
expandable sections in the UI.

## Architecture

```text
app/
  api/chat/route.ts       Legacy compatibility OpenRouter chat route
  api/debate/route.ts     Main AgentAI debate route
  layout.tsx              App metadata
  page.tsx                App entry page
components/
  ChatApp.tsx             Main chat UI and debate renderer
lib/
  agents/
    agent-config.ts       Agent roles, models, mode guidance
    orchestrator.ts       Multi-agent debate flow and tool approval
    prompts.ts            Agent prompts and safety rules
    schemas.ts            JSON parsing and normalization
    types.ts              Shared debate types
  tools/
    calculator.ts         Safe arithmetic evaluator
    tool-catalog.ts       Read-only tool registry
    tool-runner.ts        Tool validation, execution, records, evidence
    web-search.ts         OpenRouter web_search runner and fetch_url stub
  defaults.ts             Default model and suggested prompts
  openrouter.ts           Server-side OpenRouter helper
  system-prompt.ts        Legacy chat route system prompt
```

## API

Main route:

```text
POST /api/debate
```

Request shape:

```json
{
  "messages": [],
  "question": "Should I launch this product now?",
  "mode": "truth",
  "models": ["openai/gpt-5.4-nano"],
  "maxRounds": 5,
  "allowWebSearch": true
}
```

Supported modes:

- `truth`
- `strategy`
- `policy`
- `devils_advocate`
- `consensus`

The browser calls `/api/debate`. The OpenRouter API key is read only on the
server from `process.env.OPENROUTER_API_KEY` and is never exposed to the client.

## Tools

MVP tool catalog:

- `calculator`, implemented with a small safe arithmetic parser.
- `web_search`, implemented through OpenRouter's `openrouter:web_search` server tool.
- `fetch_url`, currently a read-only stub.
- `source_summarizer`, currently a stub.
- `claim_extractor`, lightweight local helper.
- `argument_mapper`, lightweight local helper.

Agents do not execute tools directly. They request tool calls. The orchestrator
approves, rejects, deduplicates, executes approved read-only tools, stores
results as evidence, and feeds evidence back into the debate.

Write/action tools are not part of the MVP. There is no email sending,
posting, purchasing, database mutation, file deletion, or other external side
effect tool.

## Environment Variables

Create a local env file:

```bash
cp .env.example .env.local
```

Required:

```bash
OPENROUTER_API_KEY=sk-or-v1-your-key-here
```

For local UI testing without an OpenRouter key:

```bash
AGENTAI_MOCK_DEBATE=true
```

Optional:

```bash
OPENROUTER_SITE_URL=http://localhost:3000
OPENROUTER_APP_TITLE=AgentAI
OPENROUTER_CACHE_TTL_SECONDS=300
AGENTAI_MOCK_DEBATE=false
OPENROUTER_WEB_SEARCH_MODEL=openai/gpt-5.4-nano
OPENROUTER_WEB_SEARCH_ENGINE=auto
OPENROUTER_WEB_SEARCH_MAX_RESULTS=5
OPENROUTER_WEB_SEARCH_MAX_TOTAL_RESULTS=10
OPENROUTER_WEB_SEARCH_CONTEXT_SIZE=medium
```

`OPENROUTER_SITE_URL` and `OPENROUTER_APP_TITLE` are sent as OpenRouter
attribution headers. `OPENROUTER_CACHE_TTL_SECONDS` controls requested
OpenRouter response caching and defaults to `300` seconds.

Do not commit `.env` or `.env.local`. They are ignored by Git and should be
configured in Vercel project settings for production.

## Development

Requirements:

- Node.js 20
- npm
- OpenRouter API key

Install dependencies:

```bash
npm install
```

Start the development server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Build for production:

```bash
npm run build
```

Start the production server after building:

```bash
npm run start
```

## Deployment To Vercel

The app is ready for Vercel with `vercel.json` and a standard Next.js setup.
The project pins Node to `20.x` in `package.json`.

1. Push the repository to GitHub.
2. Import the project in Vercel.
3. Add `OPENROUTER_API_KEY` in Vercel project environment variables.
4. Set `OPENROUTER_SITE_URL` to your deployed AgentAI URL.
5. Set `OPENROUTER_APP_TITLE` to `AgentAI`.
6. Optionally set `OPENROUTER_CACHE_TTL_SECONDS`.
7. Deploy.

## MVP Limitations

- `/api/debate` returns a single JSON response. It does not stream progress yet.
- Progress text in the UI is client-side staged status while the request runs.
- `AGENTAI_MOCK_DEBATE=true` returns local test data and makes that visible in
  the answer.
- `web_search` uses OpenRouter server tools and may incur OpenRouter web search costs.
- `fetch_url` and `source_summarizer` are still stubs.
- Image and PDF attachment UI is preserved, but the debate route currently uses
  text content for agent reasoning. Text attachments are inserted into the prompt.
- Debate quality depends heavily on the configured OpenRouter models.

## Moving This Folder To The New GitHub Repo

This folder is not currently a git repository. After initializing or restoring
Git metadata, set the target remote with:

```bash
git remote remove origin
git remote add origin https://github.com/AppleLamps/agentai.git
git branch -M main
git push -u origin main
```

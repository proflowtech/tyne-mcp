# Tyne PM MCP Server (`tyne-pm-mcp`)

[![CI](https://github.com/proflowtech/tyne-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/proflowtech/tyne-mcp/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

Universal open-source [Model Context Protocol (MCP)](https://modelcontextprotocol.io) server and Agent Plugin for **[Tyne PM](https://app.tyne.in)**.

Connect **Claude Code**, **Claude Desktop**, **Claude Web**, **Cursor**, **OpenAI Codex**, **ChatGPT**, and **Windsurf** directly to your Tyne PM workspaces, boards, tasks, Gantt timelines, documents, and autonomous AI Scrum Master workflows.

---

## Features

### 14 MCP Tools
- **Workspaces & Projects**: `list_workspaces`, `list_projects`
- **Tasks**: `list_tasks`, `create_task`, `update_task`, `delete_task`
- **Gantt Timelines & Dependencies**: `get_project_timeline`, `reschedule_tasks` (supports `startDate`, `dueDate`, `progress`, and `dependencies`)
- **Documents (TipTap & Markdown)**: `list_docs`, `read_doc`, `create_doc`, `update_doc`
- **AI Scrum Master & Workflows**: `trigger_agent_workflow`, `list_proposed_actions`

### MCP Resources & Prompts
- **Resources**:
  - `tyne://workspaces` — Active workspaces accessible to your API key
  - `tyne://project/{projectId}/timeline` — Live Gantt timeline, date range, progress, and dependency graph
- **Prompts**:
  - `prd-to-tasks` — Decompose a PRD/spec into dependent Tyne PM tasks with Gantt dates
  - `sprint-standup` — Summarize active sprint progress, blockers, drift, and pending AI proposals

### Dual Transport
- **Stdio (`--stdio`, default)** — For local desktop & IDE MCP clients (Claude Code, Claude Desktop, Cursor, OpenAI Codex, Windsurf).
- **Streamable HTTP (`--http`)** — For remote/cloud deployments (Claude Web, ChatGPT Connectors, Railway, Fly.io, Cloud Run) on `PORT` (default `3333`) at `/mcp` with `/health`.

---

## Prerequisites

1. **Node.js 20+**
2. A **Tyne PM API Key**:
   - Open [https://app.tyne.in](https://app.tyne.in) → **Settings → API Keys** → create a key with the scopes you need.
   - Self-hosting Tyne PM? Also set `TYNE_API_URL=https://your-tyne-host.com` (defaults to `https://app.tyne.in`).

---

## Setup by Client

### Claude Code

Add directly via the CLI:

```bash
claude mcp add tyne \
  -e TYNE_API_KEY="tyne_your_api_key_here" \
  -e TYNE_API_URL="https://app.tyne.in" \
  -- npx -y tyne-pm-mcp
```

Or install this repository natively as a **Claude Code Plugin** (includes `.claude-plugin/plugin.json`, `.mcp.json`, and the `prd-to-tasks` & `sprint-drift-check` skills).

---

### Claude Desktop

Add to `~/Library/Application Support/Claude/claude_desktop_config.json` (macOS) or `%APPDATA%\Claude\claude_desktop_config.json` (Windows):

```json
{
  "mcpServers": {
    "tyne": {
      "command": "npx",
      "args": ["-y", "tyne-pm-mcp"],
      "env": {
        "TYNE_API_KEY": "tyne_your_api_key_here",
        "TYNE_API_URL": "https://app.tyne.in"
      }
    }
  }
}
```

---

### Cursor

Add to `~/.cursor/mcp.json` (global) or `.cursor/mcp.json` (per-project):

```json
{
  "mcpServers": {
    "tyne": {
      "command": "npx",
      "args": ["-y", "tyne-pm-mcp"],
      "env": {
        "TYNE_API_KEY": "tyne_your_api_key_here",
        "TYNE_API_URL": "https://app.tyne.in"
      }
    }
  }
}
```

This repository also includes `.cursor-plugin/plugin.json` and bundled `skills/` for native Cursor plugin installation.

---

### OpenAI Codex

Add to `~/.codex/config.toml`:

```toml
[mcp_servers.tyne]
command = "npx"
args = ["-y", "tyne-pm-mcp"]

[mcp_servers.tyne.env]
TYNE_API_KEY = "tyne_your_api_key_here"
TYNE_API_URL = "https://app.tyne.in"
```

---

### Windsurf

Add to `~/.codeium/windsurf/mcp_config.json`:

```json
{
  "mcpServers": {
    "tyne": {
      "command": "npx",
      "args": ["-y", "tyne-pm-mcp"],
      "env": {
        "TYNE_API_KEY": "tyne_your_api_key_here",
        "TYNE_API_URL": "https://app.tyne.in"
      }
    }
  }
}
```

---

### Remote Streamable HTTP Mode (Claude Web, ChatGPT & Cloud Hosting)

Run the server over Streamable HTTP on port `3333` (or `PORT`):

```bash
TYNE_API_KEY="tyne_your_api_key_here" PORT=3333 npx -y tyne-pm-mcp --http
```

- **MCP endpoint**: `POST /mcp` (also supports passing per-request `Authorization: Bearer <TYNE_API_KEY>` header for multi-tenant cloud deployments)
- **Health check**: `GET /health`

---

## Environment Variables

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `TYNE_API_KEY` | Yes (stdio) | — | Tyne PM API key sent as `Authorization: Bearer <TYNE_API_KEY>` |
| `TYNE_API_URL` | No | `https://app.tyne.in` | Base URL of your Tyne PM instance (with or without `/api`) |
| `PORT` | No | `3333` | Port used when running with `--http` |
| `HOST` | No | `0.0.0.0` | Host interface bound when running with `--http` |

---

## Local Development

```bash
git clone https://github.com/proflowtech/tyne-mcp.git
cd tyne-mcp
npm install
npm run typecheck
npm run build
npm test
```

---

## Privacy & Security

- API keys are read only from environment variables (or the HTTP `Authorization` header in `--http` mode) and are never logged or persisted by this server.
- All authorization and workspace permission boundaries are enforced server-side by the Tyne PM API.
- See [PRIVACY.md](PRIVACY.md) and [https://tyne.in/privacy](https://tyne.in/privacy).

## License

MIT © Tyne PM

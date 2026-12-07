# Privacy Policy

`tyne-pm-mcp` is an open-source Model Context Protocol (MCP) adapter that forwards requests from your local or cloud AI client directly to your configured Tyne PM instance (`https://app.tyne.in` by default, or your self-hosted `TYNE_API_URL`).

## Data Handling

- **No Telemetry or Third-Party Storage**: This MCP server does not collect analytics, telemetry, crash reports, or copies of your workspace data.
- **Credentials**: Your `TYNE_API_KEY` is kept in memory solely to attach the `Authorization: Bearer <TYNE_API_KEY>` header on requests to `TYNE_API_URL`. It is never written to disk or stdout/stderr.
- **Upstream Processing**: All workspace, project, task, timeline, document, and AI agent data is stored and processed by the Tyne PM server you connect to.

For Tyne PM's full hosted privacy policy, see **[https://tyne.in/privacy](https://tyne.in/privacy)**.

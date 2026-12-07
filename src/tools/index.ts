import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { TyneApiClient } from "../client.js";
import { registerAgentTools } from "./agent.js";
import { registerDocTools } from "./docs.js";
import { registerTaskTools } from "./tasks.js";
import { registerTimelineTools } from "./timeline.js";
import { registerWorkspaceTools } from "./workspaces.js";

export function registerAllTools(
  server: McpServer,
  client: TyneApiClient,
): void {
  registerWorkspaceTools(server, client);
  registerTaskTools(server, client);
  registerTimelineTools(server, client);
  registerDocTools(server, client);
  registerAgentTools(server, client);
}

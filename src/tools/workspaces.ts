import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { TyneApiClient } from "../client.js";
import { runTool } from "./helpers.js";

export function registerWorkspaceTools(
  server: McpServer,
  client: TyneApiClient,
): void {
  server.registerTool(
    "list_workspaces",
    {
      title: "List Workspaces",
      description:
        "List all active Tyne PM workspaces accessible to the authenticated API key, including workspace IDs, names, slugs, and your role.",
      inputSchema: {},
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true,
      },
    },
    async () => runTool(() => client.request("GET", "/workspace")),
  );

  server.registerTool(
    "list_projects",
    {
      title: "List Projects",
      description:
        "List all projects in a Tyne PM workspace along with rollup task statistics. Set includeArchived=true to include archived projects.",
      inputSchema: {
        workspaceId: z
          .string()
          .min(1)
          .describe("The Tyne PM workspace ID (from list_workspaces)."),
        includeArchived: z
          .boolean()
          .optional()
          .describe("When true, include archived projects in the result."),
      },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true,
      },
    },
    async ({ workspaceId, includeArchived }) =>
      runTool(() =>
        client.request("GET", "/project", {
          query: {
            workspaceId,
            includeArchived: includeArchived ? "true" : undefined,
          },
        }),
      ),
  );
}

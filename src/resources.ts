import {
  type McpServer,
  ResourceTemplate,
} from "@modelcontextprotocol/sdk/server/mcp.js";
import type { TyneApiClient } from "./client.js";
import { fetchProjectTimeline } from "./tools/timeline.js";

export function registerResources(
  server: McpServer,
  client: TyneApiClient,
): void {
  server.registerResource(
    "workspaces",
    "tyne://workspaces",
    {
      title: "Tyne PM Workspaces",
      description:
        "JSON list of all active Tyne PM workspaces accessible to the configured API key.",
      mimeType: "application/json",
    },
    async (uri) => {
      const workspaces = await client.request("GET", "/workspace");
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "application/json",
            text: JSON.stringify(workspaces, null, 2),
          },
        ],
      };
    },
  );

  server.registerResource(
    "project-timeline",
    new ResourceTemplate("tyne://project/{projectId}/timeline", {
      list: undefined,
    }),
    {
      title: "Tyne PM Project Gantt Timeline",
      description:
        "Structured Gantt timeline for a Tyne PM project including scheduled tasks, date range, progress, and dependency edges.",
      mimeType: "application/json",
    },
    async (uri, variables) => {
      const rawProjectId = variables.projectId;
      const projectId = Array.isArray(rawProjectId)
        ? rawProjectId[0]
        : rawProjectId;
      if (!projectId) {
        throw new Error("Missing projectId in tyne://project/{projectId}/timeline");
      }
      const timeline = await fetchProjectTimeline(client, projectId, false);
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "application/json",
            text: JSON.stringify(timeline, null, 2),
          },
        ],
      };
    },
  );
}

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { TyneApiClient } from "../client.js";
import { runTool } from "./helpers.js";

const WORKFLOW_PRESETS = z.enum([
  "daily_standup",
  "sprint_planner",
  "prd_to_tasks",
  "weekly_report",
  "custom",
]);

interface AgentWorkflowRecord {
  id: string;
  name: string;
  preset: string;
  prompt: string;
}

interface ListWorkflowsResponse {
  workflows: AgentWorkflowRecord[];
  presets: Record<
    string,
    { name: string; cronExpression: string | null; prompt: string }
  >;
}

export function registerAgentTools(
  server: McpServer,
  client: TyneApiClient,
): void {
  server.registerTool(
    "trigger_agent_workflow",
    {
      title: "Trigger Agent Workflow",
      description:
        "Trigger a Tyne PM autonomous Scrum Master workflow immediately (by existing workflowId, or by preset such as 'prd_to_tasks', 'daily_standup', 'sprint_planner', 'weekly_report', or 'custom'). Returns the new agent sessionId where proposed actions can be reviewed.",
      inputSchema: {
        workspaceId: z
          .string()
          .min(1)
          .describe("The Tyne PM workspace ID."),
        workflowId: z
          .string()
          .min(1)
          .optional()
          .describe(
            "Existing agent workflow ID to run immediately. If omitted, preset (or custom prompt) is used to find or create an on-demand workflow and run it.",
          ),
        preset: WORKFLOW_PRESETS.optional().describe(
          "Workflow preset to trigger: daily_standup, sprint_planner, prd_to_tasks, weekly_report, or custom.",
        ),
        name: z
          .string()
          .max(120)
          .optional()
          .describe("Optional workflow name when creating an on-demand workflow."),
        prompt: z
          .string()
          .max(8000)
          .optional()
          .describe(
            "Optional custom instructions for the agent (required when preset is 'custom' and workflowId is not provided).",
          ),
        projectIds: z
          .array(z.string().min(1))
          .optional()
          .describe("Optional project IDs to focus the agent's knowledge context on."),
        documentIds: z
          .array(z.string().min(1))
          .optional()
          .describe("Optional document IDs (e.g. PRDs) for the agent to read."),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: true,
      },
    },
    async ({
      workspaceId,
      workflowId,
      preset,
      name,
      prompt,
      projectIds,
      documentIds,
    }) =>
      runTool(async () => {
        const ws = encodeURIComponent(workspaceId);

        if (workflowId) {
          return client.request(
            "POST",
            `/agent/${ws}/workflows/${encodeURIComponent(workflowId)}/run`,
          );
        }

        const effectivePreset = preset ?? (prompt ? "custom" : "sprint_planner");
        const catalog = await client.request<ListWorkflowsResponse>(
          "GET",
          `/agent/${ws}/workflows`,
        );

        const hasCustomOverrides = Boolean(
          prompt ||
            (projectIds && projectIds.length > 0) ||
            (documentIds && documentIds.length > 0),
        );

        if (!hasCustomOverrides && effectivePreset !== "custom") {
          const existing = catalog.workflows.find(
            (w) => w.preset === effectivePreset,
          );
          if (existing) {
            return client.request(
              "POST",
              `/agent/${ws}/workflows/${encodeURIComponent(existing.id)}/run`,
            );
          }
        }

        const presetDef = catalog.presets?.[effectivePreset];
        const resolvedPrompt = prompt?.trim() || presetDef?.prompt;
        if (!resolvedPrompt) {
          throw new Error(
            "A prompt is required when triggering a custom agent workflow without an existing workflowId.",
          );
        }

        const created = await client.request<AgentWorkflowRecord>(
          "POST",
          `/agent/${ws}/workflows`,
          {
            body: {
              name:
                name?.trim() ||
                presetDef?.name ||
                `On-Demand ${effectivePreset}`,
              preset: effectivePreset,
              prompt: resolvedPrompt,
              cronExpression: null,
              enabled: false,
              knowledgeSources: {
                includeDocs: true,
                includeTasks: true,
                projectIds: projectIds ?? [],
                documentIds: documentIds ?? [],
              },
            },
          },
        );

        const runResult = await client.request<{
          sessionId: string;
          workflowId: string;
        }>("POST", `/agent/${ws}/workflows/${encodeURIComponent(created.id)}/run`);

        return {
          ...runResult,
          workflowName: created.name,
          preset: effectivePreset,
        };
      }),
  );

  server.registerTool(
    "list_proposed_actions",
    {
      title: "List Proposed Actions",
      description:
        "List pending AI agent tool-call proposals awaiting human approval in a Tyne PM workspace, optionally including live sprint risk and drift insights per project.",
      inputSchema: {
        workspaceId: z
          .string()
          .min(1)
          .describe("The Tyne PM workspace ID."),
        includeInsights: z
          .boolean()
          .optional()
          .describe(
            "When true, also fetch live sprint risk, overdue, unassigned, and stale task insights per project.",
          ),
      },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true,
      },
    },
    async ({ workspaceId, includeInsights }) =>
      runTool(async () => {
        const ws = encodeURIComponent(workspaceId);
        const pending = await client.request<{ proposals: unknown[] }>(
          "GET",
          `/agent/${ws}/proposals/pending`,
        );

        if (!includeInsights) {
          return pending;
        }

        const insights = await client.request<{ projects: unknown[] }>(
          "GET",
          `/agent/${ws}/insights`,
        );

        return {
          proposals: pending.proposals,
          insights: insights.projects,
        };
      }),
  );
}

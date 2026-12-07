import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { TyneApiClient } from "../client.js";
import { runTool } from "./helpers.js";

const PRIORITY_ENUM = z.enum([
  "no-priority",
  "low",
  "medium",
  "high",
  "urgent",
]);

export function registerTaskTools(
  server: McpServer,
  client: TyneApiClient,
): void {
  server.registerTool(
    "list_tasks",
    {
      title: "List Tasks",
      description:
        "List tasks on a Tyne PM project board, with optional filtering by status, priority, assignee, due date range, sorting, and pagination.",
      inputSchema: {
        projectId: z
          .string()
          .min(1)
          .describe("The Tyne PM project ID (from list_projects)."),
        status: z
          .string()
          .optional()
          .describe("Filter by column slug (e.g. 'to-do', 'in-progress', 'done', 'planned')."),
        priority: PRIORITY_ENUM.optional().describe("Filter by task priority."),
        assigneeId: z
          .string()
          .optional()
          .describe("Filter by assigned user ID."),
        dueBefore: z
          .string()
          .optional()
          .describe("Filter tasks due before this ISO 8601 date/timestamp."),
        dueAfter: z
          .string()
          .optional()
          .describe("Filter tasks due after this ISO 8601 date/timestamp."),
        sortBy: z
          .enum(["createdAt", "priority", "dueDate", "position", "title", "number"])
          .optional()
          .describe("Field to sort tasks by."),
        sortOrder: z
          .enum(["asc", "desc"])
          .optional()
          .describe("Sort direction ('asc' or 'desc')."),
        page: z
          .number()
          .int()
          .min(1)
          .optional()
          .describe("Page number (1-indexed)."),
        limit: z
          .number()
          .int()
          .min(1)
          .max(100)
          .optional()
          .describe("Maximum number of tasks per page (1-100, default 50)."),
      },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true,
      },
    },
    async ({ projectId, ...query }) =>
      runTool(() =>
        client.request("GET", `/task/tasks/${encodeURIComponent(projectId)}`, {
          query,
        }),
      ),
  );

  server.registerTool(
    "create_task",
    {
      title: "Create Task",
      description:
        "Create a new task in a Tyne PM project with optional Gantt timeline dates, progress, predecessor dependencies, and assignee.",
      inputSchema: {
        projectId: z
          .string()
          .min(1)
          .describe("Target Tyne PM project ID."),
        title: z.string().min(1).describe("Task title."),
        description: z
          .string()
          .default("")
          .describe("Task description (Markdown supported)."),
        status: z
          .string()
          .min(1)
          .default("to-do")
          .describe("Target column slug (e.g. 'to-do', 'in-progress', 'planned')."),
        priority: PRIORITY_ENUM.default("medium").describe(
          "Task priority: no-priority, low, medium, high, or urgent.",
        ),
        startDate: z
          .string()
          .optional()
          .describe("Optional start date in ISO 8601 format (e.g. '2026-05-01' or ISO timestamp)."),
        dueDate: z
          .string()
          .optional()
          .describe("Optional due date in ISO 8601 format."),
        progress: z
          .number()
          .int()
          .min(0)
          .max(100)
          .optional()
          .describe("Completion percentage from 0 to 100."),
        dependencies: z
          .array(z.string().min(1))
          .max(50)
          .optional()
          .describe("IDs of predecessor tasks that this task depends on."),
        userId: z
          .string()
          .optional()
          .describe("Optional assignee user ID."),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: true,
      },
    },
    async ({ projectId, ...body }) =>
      runTool(() =>
        client.request("POST", `/task/${encodeURIComponent(projectId)}`, {
          body,
        }),
      ),
  );

  server.registerTool(
    "update_task",
    {
      title: "Update Task",
      description:
        "Partially update a Tyne PM task's title, description, status, priority, assignee, estimate, Gantt dates, progress, or dependencies. Pass null to clear nullable fields.",
      inputSchema: {
        taskId: z.string().min(1).describe("The Tyne PM task ID to update."),
        title: z.string().min(1).optional().describe("New task title."),
        description: z
          .string()
          .nullable()
          .optional()
          .describe("New task description, or null to clear."),
        status: z
          .string()
          .min(1)
          .optional()
          .describe("New column slug."),
        priority: PRIORITY_ENUM.optional().describe("New task priority."),
        startDate: z
          .string()
          .nullable()
          .optional()
          .describe("New start date (ISO 8601), or null to clear."),
        dueDate: z
          .string()
          .nullable()
          .optional()
          .describe("New due date (ISO 8601), or null to clear."),
        progress: z
          .number()
          .int()
          .min(0)
          .max(100)
          .optional()
          .describe("Completion percentage (0-100)."),
        dependencies: z
          .array(z.string().min(1))
          .max(50)
          .optional()
          .describe("Full list of predecessor task IDs."),
        userId: z
          .string()
          .nullable()
          .optional()
          .describe("Assignee user ID, or null to unassign."),
        estimate: z
          .number()
          .min(0)
          .max(999)
          .multipleOf(0.5)
          .nullable()
          .optional()
          .describe("Story points in steps of 0.5, or null to clear."),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true,
      },
    },
    async ({ taskId, ...changes }) =>
      runTool(() => {
        const body = Object.fromEntries(
          Object.entries(changes).filter(([, v]) => v !== undefined),
        );
        if (Object.keys(body).length === 0) {
          throw new Error(
            "Provide at least one field to update (title, description, status, priority, startDate, dueDate, progress, dependencies, userId, or estimate).",
          );
        }
        return client.request("PATCH", `/task/${encodeURIComponent(taskId)}`, {
          body,
        });
      }),
  );

  server.registerTool(
    "delete_task",
    {
      title: "Delete Task",
      description:
        "Permanently delete a Tyne PM task and its comments, labels, and time entries.",
      inputSchema: {
        taskId: z
          .string()
          .min(1)
          .describe("The Tyne PM task ID to permanently delete."),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: true,
        openWorldHint: true,
      },
    },
    async ({ taskId }) =>
      runTool(() =>
        client.request("DELETE", `/task/${encodeURIComponent(taskId)}`),
      ),
  );
}

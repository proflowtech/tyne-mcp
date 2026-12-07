import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { BoardTask, TyneApiClient } from "../client.js";
import { runTool } from "./helpers.js";

export interface ProjectTimelineResult {
  project: {
    id: string;
    name: string;
    slug: string;
    workspaceId: string;
  };
  dateRange: {
    earliestStart: string | null;
    latestDue: string | null;
  };
  summary: {
    totalTasks: number;
    scheduledTasks: number;
    unscheduledTasks: number;
    dependencyCount: number;
  };
  scheduledTasks: Array<{
    id: string;
    ticketKey: string | null;
    title: string;
    status: string;
    priority: string;
    startDate: string | null;
    dueDate: string | null;
    progress: number;
    dependencies: string[];
    assigneeName: string | null;
    estimate: number | null;
  }>;
  unscheduledTasks: Array<{
    id: string;
    ticketKey: string | null;
    title: string;
    status: string;
    priority: string;
    progress: number;
    dependencies: string[];
    assigneeName: string | null;
  }>;
  dependencies: Array<{
    fromTaskId: string;
    toTaskId: string;
  }>;
}

export async function fetchProjectTimeline(
  client: TyneApiClient,
  projectId: string,
  includeArchived = false,
): Promise<ProjectTimelineResult> {
  const { project, tasks } = await client.getAllProjectBoardTasks(projectId);
  const filteredTasks = includeArchived
    ? tasks
    : tasks.filter((task) => task.status !== "archived");

  const toTicketKey = (task: BoardTask) =>
    task.number != null ? `${project.slug}-${task.number}` : null;

  const scheduled: ProjectTimelineResult["scheduledTasks"] = [];
  const unscheduled: ProjectTimelineResult["unscheduledTasks"] = [];
  const dependencyEdges: ProjectTimelineResult["dependencies"] = [];

  let earliestStart: string | null = null;
  let latestDue: string | null = null;

  for (const task of filteredTasks) {
    const deps = Array.isArray(task.dependencies) ? task.dependencies : [];
    for (const predecessorId of deps) {
      dependencyEdges.push({ fromTaskId: predecessorId, toTaskId: task.id });
    }

    if (task.startDate || task.dueDate) {
      if (task.startDate && (!earliestStart || task.startDate < earliestStart)) {
        earliestStart = task.startDate;
      }
      if (task.dueDate && (!latestDue || task.dueDate > latestDue)) {
        latestDue = task.dueDate;
      }
      scheduled.push({
        id: task.id,
        ticketKey: toTicketKey(task),
        title: task.title,
        status: task.status,
        priority: task.priority,
        startDate: task.startDate,
        dueDate: task.dueDate,
        progress: task.progress ?? 0,
        dependencies: deps,
        assigneeName: task.assigneeName ?? null,
        estimate: task.estimate ?? null,
      });
    } else {
      unscheduled.push({
        id: task.id,
        ticketKey: toTicketKey(task),
        title: task.title,
        status: task.status,
        priority: task.priority,
        progress: task.progress ?? 0,
        dependencies: deps,
        assigneeName: task.assigneeName ?? null,
      });
    }
  }

  scheduled.sort((a, b) => {
    const aKey = a.startDate ?? a.dueDate ?? "";
    const bKey = b.startDate ?? b.dueDate ?? "";
    return aKey.localeCompare(bKey);
  });

  return {
    project: {
      id: project.id,
      name: project.name,
      slug: project.slug,
      workspaceId: project.workspaceId,
    },
    dateRange: {
      earliestStart,
      latestDue,
    },
    summary: {
      totalTasks: filteredTasks.length,
      scheduledTasks: scheduled.length,
      unscheduledTasks: unscheduled.length,
      dependencyCount: dependencyEdges.length,
    },
    scheduledTasks: scheduled,
    unscheduledTasks: unscheduled,
    dependencies: dependencyEdges,
  };
}

const rescheduleItemSchema = z.object({
  taskId: z.string().min(1).describe("The Tyne PM task ID to reschedule."),
  startDate: z
    .string()
    .nullable()
    .optional()
    .describe("New ISO 8601 start date, or null to clear."),
  dueDate: z
    .string()
    .nullable()
    .optional()
    .describe("New ISO 8601 due date, or null to clear."),
  progress: z
    .number()
    .int()
    .min(0)
    .max(100)
    .optional()
    .describe("Updated completion percentage (0-100)."),
  dependencies: z
    .array(z.string().min(1))
    .max(50)
    .optional()
    .describe("Updated predecessor task IDs for Gantt dependency lines."),
});

export function registerTimelineTools(
  server: McpServer,
  client: TyneApiClient,
): void {
  server.registerTool(
    "get_project_timeline",
    {
      title: "Get Project Timeline",
      description:
        "Retrieve a Tyne PM project's Gantt timeline: scheduled tasks sorted by date, unscheduled tasks, date span, progress percentages, and dependency edges.",
      inputSchema: {
        projectId: z
          .string()
          .min(1)
          .describe("The Tyne PM project ID."),
        includeArchived: z
          .boolean()
          .optional()
          .describe("Include archived tasks in the timeline (default false)."),
      },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true,
      },
    },
    async ({ projectId, includeArchived }) =>
      runTool(() => fetchProjectTimeline(client, projectId, includeArchived)),
  );

  server.registerTool(
    "reschedule_tasks",
    {
      title: "Reschedule Tasks",
      description:
        "Batch-update Gantt timeline fields (startDate, dueDate, progress, dependencies) across one or more Tyne PM tasks in a single tool call.",
      inputSchema: {
        updates: z
          .array(rescheduleItemSchema)
          .min(1)
          .max(50)
          .describe("List of task schedule updates to apply."),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true,
      },
    },
    async ({ updates }) =>
      runTool(async () => {
        const results: Array<{
          taskId: string;
          ok: boolean;
          task?: unknown;
          error?: string;
        }> = [];

        for (const item of updates) {
          const { taskId, ...fields } = item;
          const body = Object.fromEntries(
            Object.entries(fields).filter(([, v]) => v !== undefined),
          );
          if (Object.keys(body).length === 0) {
            results.push({
              taskId,
              ok: false,
              error:
                "No timeline fields supplied (provide startDate, dueDate, progress, or dependencies).",
            });
            continue;
          }

          try {
            const task = await client.request(
              "PATCH",
              `/task/${encodeURIComponent(taskId)}`,
              { body },
            );
            results.push({ taskId, ok: true, task });
          } catch (error) {
            results.push({
              taskId,
              ok: false,
              error: error instanceof Error ? error.message : String(error),
            });
          }
        }

        const succeeded = results.filter((r) => r.ok).length;
        return {
          total: results.length,
          succeeded,
          failed: results.length - succeeded,
          results,
        };
      }),
  );
}

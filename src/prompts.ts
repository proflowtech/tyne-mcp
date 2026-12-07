import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

export function registerPrompts(server: McpServer): void {
  server.registerPrompt(
    "prd-to-tasks",
    {
      title: "PRD to Dependent Tyne Tasks",
      description:
        "Decompose a Product Requirements Document (PRD) or technical spec into well-scoped Tyne PM tasks with realistic Gantt start/due dates and predecessor dependencies.",
      argsSchema: {
        projectId: z
          .string()
          .min(1)
          .describe("Target Tyne PM project ID where tasks will be created."),
        documentId: z
          .string()
          .optional()
          .describe(
            "Optional Tyne PM document ID containing the PRD (will be read via read_doc).",
          ),
        workspaceId: z
          .string()
          .optional()
          .describe("Workspace ID (required if reading a Tyne PM documentId)."),
        specText: z
          .string()
          .optional()
          .describe("Inline PRD or spec text if not stored in a Tyne PM doc."),
        startDate: z
          .string()
          .optional()
          .describe("Target kickoff date (YYYY-MM-DD) for Gantt scheduling."),
      },
    },
    ({ projectId, documentId, workspaceId, specText, startDate }) => {
      const sourceInstruction = documentId
        ? `1. Call \`read_doc\` with workspaceId="${workspaceId ?? "<workspaceId>"}" and documentId="${documentId}" to load the full PRD.`
        : specText
          ? `1. Analyze the specification below:\n\n${specText}`
          : "1. Call `list_docs` to locate the relevant PRD document and `read_doc` to load its contents.";

      const kickoffNote = startDate
        ? `Schedule the timeline starting on ${startDate}.`
        : "Schedule the timeline starting from the next business day.";

      return {
        messages: [
          {
            role: "user",
            content: {
              type: "text",
              text: [
                `You are an expert technical project manager decomposing a specification into executable Tyne PM tasks for project \`${projectId}\`.`,
                "",
                "Follow these steps:",
                sourceInstruction,
                `2. Call \`get_project_timeline\` for projectId="${projectId}" to inspect existing tasks, column statuses, and current schedule.`,
                "3. Break the spec into concrete, independently deliverable engineering tasks (1-5 days each) grouped by milestone.",
                `4. ${kickoffNote} Assign realistic sequential \`startDate\` and \`dueDate\` values (ISO YYYY-MM-DD), \`priority\`, and predecessor \`dependencies\`.`,
                "5. Present the proposed task breakdown and dependency graph to the user for confirmation, then create the tasks with `create_task` (creating predecessor tasks first so their returned IDs can be linked in `dependencies` via `create_task` or `reschedule_tasks`).",
              ].join("\n"),
            },
          },
        ],
      };
    },
  );

  server.registerPrompt(
    "sprint-standup",
    {
      title: "Sprint Standup & Blocker Summary",
      description:
        "Summarize active sprint progress, overdue or stalled tasks, dependency bottlenecks, and pending AI agent proposals for a Tyne PM workspace or project.",
      argsSchema: {
        workspaceId: z
          .string()
          .min(1)
          .describe("The Tyne PM workspace ID."),
        projectId: z
          .string()
          .optional()
          .describe(
            "Optional project ID to focus on. If omitted, summarizes across all active projects in the workspace.",
          ),
      },
    },
    ({ workspaceId, projectId }) => {
      const projectStep = projectId
        ? `1. Call \`get_project_timeline\` and \`list_tasks\` for projectId="${projectId}".`
        : `1. Call \`list_projects\` for workspaceId="${workspaceId}", then call \`get_project_timeline\` for each active project.`;

      return {
        messages: [
          {
            role: "user",
            content: {
              type: "text",
              text: [
                `Prepare a concise, actionable sprint standup briefing for Tyne PM workspace \`${workspaceId}\`.`,
                "",
                "Steps:",
                projectStep,
                `2. Call \`list_proposed_actions\` with workspaceId="${workspaceId}" and includeInsights=true to check sprint risk scores, stale/overdue counts, and pending AI Scrum Master proposals.`,
                "3. Produce a structured standup report with:",
                "   - **Completed & In Progress**: Key milestones moving forward.",
                "   - **At Risk / Overdue / Stale**: Specific ticket keys, owners, and due dates.",
                "   - **Dependency Bottlenecks**: Tasks blocking downstream Gantt items.",
                "   - **Pending AI Proposals**: Any proposed actions awaiting human review.",
                "   - **Recommended Next Actions**: Concrete schedule adjustments (offer to apply them via `reschedule_tasks` or `update_task`).",
              ].join("\n"),
            },
          },
        ],
      };
    },
  );
}

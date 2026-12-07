---
name: prd-to-tasks
description: Decompose a Product Requirements Document (PRD), technical spec, or feature brief into well-scoped Tyne PM tasks scheduled onto a project's Gantt timeline with realistic dates and predecessor dependencies.
---

# PRD to Dependent Tyne Tasks

Use this skill when the user wants to turn a PRD, spec document, or feature brief into executable tasks in Tyne PM.

## Workflow

1. **Locate Workspace & Project**
   - Call `list_workspaces` to find the target workspace ID (if not already provided).
   - Call `list_projects` to identify the target `projectId` and its slug.

2. **Load Source PRD & Current Schedule**
   - If the spec lives in Tyne PM Docs, call `list_docs` and `read_doc` to load its full `plainText` and linked tasks.
   - Call `get_project_timeline` for the target `projectId` to inspect existing tasks, valid column slugs, and current timeline dates so new work fits cleanly.

3. **Decompose into Dependent Tasks**
   - Break the PRD into concrete, independently shippable tasks (typically 1–5 days each).
   - Assign each task:
     - Clear imperative `title` and concise `description` with acceptance criteria.
     - Realistic sequential `startDate` and `dueDate` (`YYYY-MM-DD`).
     - Accurate `priority` (`low`, `medium`, `high`, `urgent`) and initial `status` column slug.
     - Predecessor `dependencies` forming a valid DAG (no cycles).

4. **Confirm & Write to Tyne PM**
   - Present the proposed task table (title, dates, priority, dependencies) to the user before writing unless they explicitly asked to create tasks immediately.
   - Create predecessor tasks first with `create_task`, then pass their returned IDs into downstream tasks' `dependencies` (or batch-wire schedules with `reschedule_tasks`).
   - Alternatively, if the user prefers Tyne's built-in approval queue, call `trigger_agent_workflow` with `preset: "prd_to_tasks"` and the source `documentIds` / `projectIds`.

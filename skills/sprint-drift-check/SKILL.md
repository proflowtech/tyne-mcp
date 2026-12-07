---
name: sprint-drift-check
description: Audit a Tyne PM workspace or project for sprint drift, overdue or stalled tasks, Gantt dependency bottlenecks, and pending AI Scrum Master proposals, then recommend or apply schedule adjustments.
---

# Sprint Drift Check

Use this skill when the user asks for a sprint health check, drift check, standup summary, or schedule audit in Tyne PM.

## Workflow

1. **Gather Live Project & Timeline State**
   - Call `list_workspaces` and `list_projects` (if workspace/project IDs are not already known).
   - Call `get_project_timeline` for each active project in scope to inspect scheduled dates, progress percentages, and dependency edges.
   - Call `list_proposed_actions` with `includeInsights: true` to fetch live sprint risk scores, overdue/unassigned/stale counts, and any pending AI agent proposals.

2. **Detect Drift & Bottlenecks**
   - Flag **overdue tasks** (past `dueDate` with `progress < 100` and not in a final column).
   - Flag **dependency slips** where a predecessor's `dueDate` now extends past a dependent task's `startDate`.
   - Flag **stalled or unassigned work** highlighted by `insights`.
   - Surface any **pending AI proposals** waiting for human approval.

3. **Report & Offer Remediation**
   - Deliver a concise briefing:
     - Sprint risk level & top risk factors.
     - Specific overdue/blocked ticket keys and owners.
     - Proposed Gantt date shifts to resolve dependency collisions.
   - Ask before mutating schedules; when approved, apply all date/progress/dependency updates in one batch using `reschedule_tasks`, or trigger a deeper workspace report with `trigger_agent_workflow` (`preset: "daily_standup"` or `"weekly_report"`).

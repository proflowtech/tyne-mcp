import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { TyneApiClient } from "../client.js";
import { markdownToTipTap } from "../tiptap.js";
import { runTool } from "./helpers.js";

export function registerDocTools(
  server: McpServer,
  client: TyneApiClient,
): void {
  server.registerTool(
    "list_docs",
    {
      title: "List Documents",
      description:
        "List workspace documents (PRDs, specs, meeting notes, standup reports) in Tyne PM, optionally scoped to a project.",
      inputSchema: {
        workspaceId: z
          .string()
          .min(1)
          .describe("The Tyne PM workspace ID."),
        projectId: z
          .string()
          .min(1)
          .optional()
          .describe("Optional project ID to filter documents."),
      },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true,
      },
    },
    async ({ workspaceId, projectId }) =>
      runTool(() =>
        client.request("GET", `/document/${encodeURIComponent(workspaceId)}`, {
          query: { projectId },
        }),
      ),
  );

  server.registerTool(
    "read_doc",
    {
      title: "Read Document",
      description:
        "Read a Tyne PM document's full content (TipTap JSON and extracted plainText) along with its linked tasks.",
      inputSchema: {
        workspaceId: z
          .string()
          .min(1)
          .describe("The Tyne PM workspace ID."),
        documentId: z
          .string()
          .min(1)
          .describe("The Tyne PM document ID (from list_docs)."),
      },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true,
      },
    },
    async ({ workspaceId, documentId }) =>
      runTool(() =>
        client.request(
          "GET",
          `/document/${encodeURIComponent(workspaceId)}/${encodeURIComponent(documentId)}`,
        ),
      ),
  );

  server.registerTool(
    "create_doc",
    {
      title: "Create Document",
      description:
        "Create a new document in a Tyne PM workspace. Supply either markdown (automatically converted to TipTap JSON) or raw TipTap content JSON.",
      inputSchema: {
        workspaceId: z
          .string()
          .min(1)
          .describe("The Tyne PM workspace ID."),
        title: z
          .string()
          .max(240)
          .optional()
          .describe("Document title (defaults to 'Untitled')."),
        projectId: z
          .string()
          .min(1)
          .nullable()
          .optional()
          .describe("Optional project ID to associate this document with."),
        parentId: z
          .string()
          .min(1)
          .nullable()
          .optional()
          .describe("Optional parent document ID for nested pages."),
        icon: z
          .string()
          .max(64)
          .nullable()
          .optional()
          .describe("Optional emoji or icon identifier."),
        markdown: z
          .string()
          .optional()
          .describe(
            "Markdown or plain-text document body (converted to TipTap JSON). Ignored if content is also provided.",
          ),
        content: z
          .record(z.string(), z.unknown())
          .optional()
          .describe("Raw TipTap ProseMirror JSON document object."),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: true,
      },
    },
    async ({ workspaceId, markdown, content, ...rest }) =>
      runTool(() => {
        const resolvedContent =
          content ?? (markdown !== undefined ? markdownToTipTap(markdown) : undefined);
        const body = Object.fromEntries(
          Object.entries({ ...rest, content: resolvedContent }).filter(
            ([, v]) => v !== undefined,
          ),
        );
        return client.request(
          "POST",
          `/document/${encodeURIComponent(workspaceId)}`,
          { body },
        );
      }),
  );

  server.registerTool(
    "update_doc",
    {
      title: "Update Document",
      description:
        "Update an existing Tyne PM document's title, icon, parent, project, or content (via markdown or raw TipTap JSON).",
      inputSchema: {
        workspaceId: z
          .string()
          .min(1)
          .describe("The Tyne PM workspace ID."),
        documentId: z
          .string()
          .min(1)
          .describe("The Tyne PM document ID to update."),
        title: z
          .string()
          .max(240)
          .optional()
          .describe("Updated document title."),
        projectId: z
          .string()
          .min(1)
          .nullable()
          .optional()
          .describe("Updated project ID, or null to unlink from a project."),
        parentId: z
          .string()
          .min(1)
          .nullable()
          .optional()
          .describe("Updated parent document ID, or null for root level."),
        icon: z
          .string()
          .max(64)
          .nullable()
          .optional()
          .describe("Updated icon or null to clear."),
        markdown: z
          .string()
          .optional()
          .describe(
            "Updated Markdown or plain-text body (converted to TipTap JSON). Ignored if content is also provided.",
          ),
        content: z
          .record(z.string(), z.unknown())
          .optional()
          .describe("Raw TipTap ProseMirror JSON document object."),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true,
      },
    },
    async ({ workspaceId, documentId, markdown, content, ...rest }) =>
      runTool(() => {
        const resolvedContent =
          content ?? (markdown !== undefined ? markdownToTipTap(markdown) : undefined);
        const body = Object.fromEntries(
          Object.entries({ ...rest, content: resolvedContent }).filter(
            ([, v]) => v !== undefined,
          ),
        );
        if (Object.keys(body).length === 0) {
          throw new Error(
            "Provide at least one field to update (title, projectId, parentId, icon, markdown, or content).",
          );
        }
        return client.request(
          "PATCH",
          `/document/${encodeURIComponent(workspaceId)}/${encodeURIComponent(documentId)}`,
          { body },
        );
      }),
  );
}

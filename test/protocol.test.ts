import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import test from "node:test";
import path from "node:path";

interface JsonRpcResponse {
  jsonrpc: "2.0";
  id?: number;
  result?: Record<string, unknown>;
  error?: { code: number; message: string };
}

test("stdio MCP server handles initialize, tools/list, resources/list, prompts/list with zero stderr", async () => {
  const distEntry = path.resolve(process.cwd(), "dist/index.js");
  const child = spawn(process.execPath, [distEntry], {
    stdio: ["pipe", "pipe", "pipe"],
    env: {
      PATH: process.env.PATH,
      TYNE_API_URL: "https://app.tyne.in",
    },
  });

  let stderrOutput = "";
  child.stderr.on("data", (chunk: Buffer) => {
    stderrOutput += chunk.toString("utf8");
  });

  const rl = createInterface({ input: child.stdout });
  const pending = new Map<
    number,
    { resolve: (msg: JsonRpcResponse) => void; reject: (err: Error) => void }
  >();

  rl.on("line", (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    const msg = JSON.parse(trimmed) as JsonRpcResponse;
    if (msg.id !== undefined && pending.has(msg.id)) {
      const waiter = pending.get(msg.id)!;
      pending.delete(msg.id);
      waiter.resolve(msg);
    }
  });

  let nextId = 1;
  const sendRequest = (
    method: string,
    params: Record<string, unknown> = {},
  ): Promise<JsonRpcResponse> => {
    const id = nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`Timed out waiting for response to ${method}`));
      }, 5000);
      pending.set(id, {
        resolve: (msg) => {
          clearTimeout(timer);
          resolve(msg);
        },
        reject: (err) => {
          clearTimeout(timer);
          reject(err);
        },
      });
      child.stdin.write(
        `${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`,
      );
    });
  };

  try {
    const initRes = await sendRequest("initialize", {
      protocolVersion: "2025-03-26",
      capabilities: {},
      clientInfo: { name: "protocol-test", version: "1.0.0" },
    });
    assert.equal(initRes.error, undefined);
    const serverInfo = initRes.result?.serverInfo as {
      name: string;
      version: string;
    };
    assert.equal(serverInfo.name, "tyne-pm-mcp");
    assert.equal(serverInfo.version, "1.0.0");

    child.stdin.write(
      `${JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" })}\n`,
    );

    const toolsRes = await sendRequest("tools/list");
    assert.equal(toolsRes.error, undefined);
    const tools = toolsRes.result?.tools as Array<{
      name: string;
      annotations?: {
        readOnlyHint?: boolean;
        destructiveHint?: boolean;
        idempotentHint?: boolean;
      };
    }>;
    const toolNames = tools.map((t) => t.name).sort();
    assert.deepEqual(toolNames, [
      "create_doc",
      "create_task",
      "delete_task",
      "get_project_timeline",
      "list_docs",
      "list_projects",
      "list_proposed_actions",
      "list_tasks",
      "list_workspaces",
      "read_doc",
      "reschedule_tasks",
      "trigger_agent_workflow",
      "update_doc",
      "update_task",
    ]);

    const deleteTool = tools.find((t) => t.name === "delete_task");
    assert.equal(deleteTool?.annotations?.destructiveHint, true);
    assert.equal(deleteTool?.annotations?.readOnlyHint, false);

    const listWorkspacesTool = tools.find((t) => t.name === "list_workspaces");
    assert.equal(listWorkspacesTool?.annotations?.readOnlyHint, true);

    const resourcesRes = await sendRequest("resources/list");
    assert.equal(resourcesRes.error, undefined);
    const resources = resourcesRes.result?.resources as Array<{ uri: string }>;
    assert.ok(resources.some((r) => r.uri === "tyne://workspaces"));

    const templatesRes = await sendRequest("resources/templates/list");
    assert.equal(templatesRes.error, undefined);
    const templates = templatesRes.result?.resourceTemplates as Array<{
      uriTemplate: string;
    }>;
    assert.ok(
      templates.some(
        (t) => t.uriTemplate === "tyne://project/{projectId}/timeline",
      ),
    );

    const promptsRes = await sendRequest("prompts/list");
    assert.equal(promptsRes.error, undefined);
    const prompts = promptsRes.result?.prompts as Array<{ name: string }>;
    assert.deepEqual(
      prompts.map((p) => p.name).sort(),
      ["prd-to-tasks", "sprint-standup"],
    );

    // Calling a tool without TYNE_API_KEY should return an actionable error
    const callRes = await sendRequest("tools/call", {
      name: "list_workspaces",
      arguments: {},
    });
    assert.equal(callRes.error, undefined);
    assert.equal(callRes.result?.isError, true);
    const content = callRes.result?.content as Array<{ text: string }>;
    assert.match(content[0]?.text ?? "", /TYNE_API_KEY/);

    assert.equal(
      stderrOutput,
      "",
      `Expected zero stderr pollution, got: ${stderrOutput}`,
    );
  } finally {
    rl.close();
    child.stdin.end();
    child.kill("SIGTERM");
  }
});

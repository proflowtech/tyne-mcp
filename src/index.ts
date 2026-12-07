#!/usr/bin/env node
import { createServer } from "node:http";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import {
  createTyneMcpServer,
  SERVER_NAME,
  SERVER_VERSION,
} from "./server.js";

interface CliOptions {
  mode: "stdio" | "http";
  port: number;
  host: string;
}

function parseArgs(argv: string[]): CliOptions {
  let mode: "stdio" | "http" = "stdio";
  let port = Number.parseInt(process.env.PORT ?? "3333", 10);
  if (!Number.isFinite(port) || port <= 0) {
    port = 3333;
  }
  let host = process.env.HOST ?? "0.0.0.0";

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--http") {
      mode = "http";
    } else if (arg === "--stdio") {
      mode = "stdio";
    } else if (arg === "--port" && argv[i + 1]) {
      const parsed = Number.parseInt(argv[i + 1]!, 10);
      if (Number.isFinite(parsed) && parsed > 0) {
        port = parsed;
      }
      i += 1;
    } else if (arg === "--host" && argv[i + 1]) {
      host = argv[i + 1]!;
      i += 1;
    }
  }

  return { mode, port, host };
}

async function runStdio(): Promise<void> {
  const { server } = createTyneMcpServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

async function runHttp(port: number, host: string): Promise<void> {
  const httpServer = createServer(async (req, res) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader(
      "Access-Control-Allow-Methods",
      "GET, POST, DELETE, OPTIONS",
    );
    res.setHeader(
      "Access-Control-Allow-Headers",
      "Content-Type, Authorization, Mcp-Session-Id",
    );

    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }

    const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);

    if (url.pathname === "/health" && req.method === "GET") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          status: "ok",
          server: SERVER_NAME,
          version: SERVER_VERSION,
          transport: "streamable-http",
        }),
      );
      return;
    }

    if (url.pathname === "/mcp" || url.pathname === "/") {
      const bearerHeader = req.headers.authorization;
      const bearerToken =
        typeof bearerHeader === "string" && /^Bearer\s+(\S+)$/i.test(bearerHeader)
          ? bearerHeader.replace(/^Bearer\s+/i, "").trim()
          : undefined;

      const { server } = createTyneMcpServer({
        apiKey: bearerToken ?? process.env.TYNE_API_KEY,
        apiUrl: process.env.TYNE_API_URL,
      });
      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
      });

      res.on("close", () => {
        void transport.close();
        void server.close();
      });

      try {
        await server.connect(transport);
        await transport.handleRequest(req, res);
      } catch (error) {
        if (!res.headersSent) {
          res.writeHead(500, { "Content-Type": "application/json" });
          res.end(
            JSON.stringify({
              jsonrpc: "2.0",
              error: {
                code: -32603,
                message:
                  error instanceof Error
                    ? error.message
                    : "Internal MCP server error",
              },
              id: null,
            }),
          );
        }
      }
      return;
    }

    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Not Found. Use POST /mcp or GET /health." }));
  });

  await new Promise<void>((resolve) => {
    httpServer.listen(port, host, () => {
      process.stderr.write(
        `${SERVER_NAME} v${SERVER_VERSION} listening on http://${host}:${port}/mcp\n`,
      );
      resolve();
    });
  });
}

async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2));
  if (options.mode === "http") {
    await runHttp(options.port, options.host);
  } else {
    await runStdio();
  }
}

main().catch((error) => {
  process.stderr.write(
    `Fatal error in ${SERVER_NAME}: ${error instanceof Error ? error.stack ?? error.message : String(error)}\n`,
  );
  process.exit(1);
});

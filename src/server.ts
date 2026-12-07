import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { TyneApiClient, type TyneClientConfig } from "./client.js";
import { registerPrompts } from "./prompts.js";
import { registerResources } from "./resources.js";
import { registerAllTools } from "./tools/index.js";

export const SERVER_NAME = "tyne-pm-mcp";
export const SERVER_VERSION = "1.0.0";

export function createTyneMcpServer(config: TyneClientConfig = {}): {
  server: McpServer;
  client: TyneApiClient;
} {
  const client = new TyneApiClient(config);
  const server = new McpServer(
    {
      name: SERVER_NAME,
      version: SERVER_VERSION,
    },
    {
      capabilities: {
        tools: {},
        resources: {},
        prompts: {},
      },
    },
  );

  registerAllTools(server, client);
  registerResources(server, client);
  registerPrompts(server);

  return { server, client };
}

export {
  TyneApiClient,
  TyneApiError,
  normalizeTyneApiBaseUrl,
  type TyneClientConfig,
} from "./client.js";
export { markdownToTipTap } from "./tiptap.js";

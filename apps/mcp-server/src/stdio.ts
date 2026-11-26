import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createDefaultBackend, createParcelShieldMcpServer } from "./serverFactory.js";

async function main(): Promise<void> {
  const apiUrl = process.env.PARCELSHIELD_API_URL ?? "http://localhost:4000";
  const apiKey = process.env.PARCELSHIELD_MCP_API_KEY;
  const backend = createDefaultBackend(apiUrl, apiKey);
  const server = createParcelShieldMcpServer(backend);
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err: unknown) => {
  console.error("Failed to start stdio MCP server:", err);
  process.exit(1);
});

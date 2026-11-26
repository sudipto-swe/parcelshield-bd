import type http from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { createMcpApp } from "../src/index.js";

describe("ParcelShield MCP Server (Streamable HTTP)", () => {
  let server: http.Server;
  let baseUrl: string;

  beforeAll(async () => {
    const app = createMcpApp({
      validateApiKey: async (key) => key === "ps_live_valid_test_key",
    });

    await new Promise<void>((resolve) => {
      server = app.listen(0, () => {
        const addr = server.address();
        if (addr && typeof addr === "object") {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it("rejects unauthorized API keys with 401", async () => {
    const res = await fetch(`${baseUrl}/mcp`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer invalid_key",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize" }),
    });
    expect(res.status).toBe(401);
  });

  it("lists tools/resources and executes check_cod_risk via official MCP client", async () => {
    const client = new Client({ name: "test-client", version: "1.0.0" });
    const transport = new StreamableHTTPClientTransport(new URL(`${baseUrl}/mcp`), {
      requestInit: {
        headers: {
          Authorization: "Bearer ps_live_valid_test_key",
        },
      },
    });

    await client.connect(transport);

    const tools = await client.listTools();
    const toolNames = tools.tools.map((t) => t.name);
    expect(toolNames).toContain("check_cod_risk");
    expect(toolNames).toContain("search_orders");
    expect(toolNames).toContain("analyze_return_leaks");
    expect(toolNames).toContain("propose_order_action");

    const resources = await client.listResources();
    expect(resources.resources.length).toBeGreaterThanOrEqual(2);

    const result = await client.callTool({
      name: "check_cod_risk",
      arguments: { phone: "01712345699", orderValueBdt: 1500, district: "Dhaka" },
    });

    const textBlock = result.content[0] as { type: string; text: string };
    const parsed = JSON.parse(textBlock.text) as { riskLevel: string; riskScore: number };
    expect(parsed.riskLevel).toBe("HIGH");
    expect(parsed.riskScore).toBeGreaterThanOrEqual(66);

    await client.close();
  });
});

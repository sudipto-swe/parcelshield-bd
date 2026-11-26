import cors from "cors";
import express, { type Express } from "express";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import {
  createDefaultBackend,
  createParcelShieldMcpServer,
  type McpTenantBackend,
} from "./serverFactory.js";

export function createMcpApp(options?: {
  validateApiKey?: (key: string) => Promise<boolean>;
  backendFactory?: (apiKey: string) => McpTenantBackend;
}): Express {
  const app = express();
  app.use(cors());
  app.use(express.json());

  const apiUrl = process.env.PARCELSHIELD_API_URL ?? "http://localhost:4000";

  app.get("/health", (_req, res) => {
    res.json({ status: "ok", service: "parcelshield-mcp" });
  });

  app.post("/mcp", async (req, res) => {
    const authHeader = req.header("authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      res.status(401).json({ error: "Missing Bearer ps_live_ API key" });
      return;
    }

    const token = authHeader.slice(7).trim();
    if (!token.startsWith("ps_live_")) {
      res.status(401).json({ error: "Invalid API key prefix" });
      return;
    }

    if (options?.validateApiKey) {
      const valid = await options.validateApiKey(token);
      if (!valid) {
        res.status(401).json({ error: "Unauthorized API key" });
        return;
      }
    }

    const backend = options?.backendFactory
      ? options.backendFactory(token)
      : createDefaultBackend(apiUrl, token);

    const server = createParcelShieldMcpServer(backend);
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
    });

    res.on("close", () => {
      void transport.close();
      void server.close();
    });

    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  });

  return app;
}

const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  const port = Number.parseInt(process.env.MCP_PORT ?? "4100", 10);
  const app = createMcpApp();
  app.listen(port, () => {
    console.log(`ParcelShield MCP Streamable HTTP server listening on port ${port}`);
  });
}

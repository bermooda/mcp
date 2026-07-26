#!/usr/bin/env node

/**
 * @bermooda/mcp — Streamable HTTP MCP server for the bermooda Admin API.
 *
 * Env:
 *   BERMOODA_URL      Shop origin (http://localhost:5173)
 *   BERMOODA_API_KEY  Admin API key (berm_…)
 *   PORT              HTTP listen port (default 8787)
 */

import { createMcpExpressApp } from '@modelcontextprotocol/sdk/server/express.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';

import { createServer, SERVER_NAME, SERVER_VERSION } from './server.js';

const PORT = Number(process.env.PORT) || 8787;

const app = createMcpExpressApp({ host: '0.0.0.0' });

app.post('/mcp', async (req, res) => {
  const { server } = createServer();

  try {
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
    });
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);

    res.on('close', () => {
      transport.close();
      server.close();
    });
  } catch (err) {
    console.error(err instanceof Error ? err.message : err);
    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: '2.0',
        error: {
          code: -32603,
          message: 'Internal server error',
        },
        id: null,
      });
    }
  }
});

app.get('/mcp', (_req, res) => {
  res.status(405).json({
    jsonrpc: '2.0',
    error: {
      code: -32000,
      message: 'Method not allowed.',
    },
    id: null,
  });
});

app.get('/health', (_req, res) => {
  res.json({ ok: true, name: SERVER_NAME, version: SERVER_VERSION });
});

app.listen(PORT, () => {
  console.error(
    `${SERVER_NAME} v${SERVER_VERSION} Streamable HTTP listening on http://0.0.0.0:${PORT}/mcp`
  );
});

process.on('SIGINT', () => {
  process.exit(0);
});

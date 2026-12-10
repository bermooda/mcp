#!/usr/bin/env node

/**
 * @bermooda/mcp — stdio MCP server for the bermooda Admin API.
 *
 * Env:
 *   BERMOODA_URL      Shop origin (http://localhost:3000)
 *   BERMOODA_API_KEY  Admin API key (berm_…)
 *
 * stdout is reserved for MCP JSON-RPC — log only to stderr.
 */

import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';

import { createServer, SERVER_NAME, SERVER_VERSION } from './server.js';

async function main() {
  const { server } = createServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error(`${SERVER_NAME} v${SERVER_VERSION} listening on stdio`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});

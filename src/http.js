#!/usr/bin/env node

/**
 * @bermooda/mcp — Streamable HTTP MCP server for the bermooda Admin API.
 *
 * Env:
 *   BERMOODA_URL                Shop origin (http://localhost:3000)
 *   BERMOODA_API_KEY            Admin API key (berm_…)
 *   HOST                        Listen address (default 127.0.0.1)
 *   PORT                        Listen port (default 8787)
 *   BERMOODA_MCP_TOKEN          Bearer token clients must send; required when
 *                               other machines can connect
 *   BERMOODA_MCP_ALLOWED_HOSTS  Extra Host names, e.g. behind a proxy
 */

import { createServer as createNodeServer } from 'node:http';

import { loadConfig } from './config.js';
import { createHttpApp } from './http-app.js';
import { loadHttpConfig } from './http-config.js';
import { SERVER_NAME, SERVER_VERSION } from './server.js';

/** How long a shutdown waits for running calls before cutting them. */
const SHUTDOWN_TIMEOUT_MS = 10_000;

/** @param {unknown} err */
function exitWithError(err) {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
}

function main() {
  // Reads .env first, so the HTTP settings can live there too.
  const config = loadConfig();
  const http = loadHttpConfig();

  const server = createNodeServer(createHttpApp({ config, http }));
  server.on('error', exitWithError);
  server.listen(http.port, http.host, () => {
    const address = server.address();
    const port = typeof address === 'object' && address ? address.port : 0;
    const host = http.host.includes(':') ? `[${http.host}]` : http.host;
    console.error(
      `${SERVER_NAME} v${SERVER_VERSION} Streamable HTTP listening on http://${host}:${port}/mcp (${
        http.token ? 'bearer token required' : 'no token, this machine only'
      })`
    );
  });

  // The first signal lets running calls finish; a second one, or the timeout,
  // cuts them.
  let stopping = false;
  // `close()` only ends the connections idle at that moment, so the others
  // are ended as their call finishes instead of at the keep-alive timeout.
  server.on('request', (_req, res) => {
    res.on('close', () => {
      if (stopping) setImmediate(() => server.closeIdleConnections());
    });
  });
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.on(signal, () => {
      if (stopping) {
        server.closeAllConnections();
        return;
      }
      stopping = true;
      server.close(() => process.exit(0));
      setTimeout(() => server.closeAllConnections(), SHUTDOWN_TIMEOUT_MS);
    });
  }
}

try {
  main();
} catch (err) {
  exitWithError(err);
}

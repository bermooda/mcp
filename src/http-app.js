/**
 * Express app of the Streamable HTTP transport.
 */

import { createHash, timingSafeEqual } from 'node:crypto';

import { hostHeaderValidation } from '@modelcontextprotocol/sdk/server/middleware/hostHeaderValidation.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import express from 'express';

import { AdminClient } from './client.js';
import { createServer, SERVER_NAME, SERVER_VERSION } from './server.js';

/** Room for a 20 MiB `upload_media` file (the shop's limit) as base64. */
const MAX_BODY_SIZE = '30mb';

/**
 * @param {import('express').Response} res
 * @param {number} status
 * @param {number} code JSON-RPC error code
 * @param {string} message
 */
function sendRpcError(res, status, code, message) {
  res
    .status(status)
    .json({ jsonrpc: '2.0', error: { code, message }, id: null });
}

/** @param {string} value */
function digest(value) {
  return createHash('sha256').update(value).digest();
}

/**
 * Requires `Authorization: Bearer <token>`. Digests are compared so that the
 * time taken tells nothing about the token, its length included.
 *
 * @param {string} token
 * @returns {import('express').RequestHandler}
 */
function requireToken(token) {
  const expected = digest(token);
  return (req, res, next) => {
    const [, given] =
      /^Bearer +(\S+)$/i.exec(req.headers.authorization ?? '') ?? [];
    if (given && timingSafeEqual(digest(given), expected)) {
      next();
      return;
    }
    res.set('WWW-Authenticate', 'Bearer');
    sendRpcError(res, 401, -32001, 'Unauthorized: send the bearer token');
  };
}

/**
 * Refuses browser requests from pages of other sites. MCP clients that are
 * not browsers send no `Origin`.
 *
 * @param {string[]} allowedHostnames
 * @returns {import('express').RequestHandler}
 */
function originValidation(allowedHostnames) {
  return (req, res, next) => {
    const { origin } = req.headers;
    if (
      origin === undefined ||
      (URL.canParse(origin) &&
        allowedHostnames.includes(new URL(origin).hostname))
    ) {
      next();
      return;
    }
    sendRpcError(res, 403, -32000, 'Origin not allowed');
  };
}

/**
 * @param {{
 *   config: import('./config.js').BermoodaConfig,
 *   http: import('./http-config.js').HttpConfig,
 *   client?: AdminClient,
 * }} options
 * @returns {import('express').Express}
 */
export function createHttpApp({
  config,
  http,
  client = new AdminClient(config),
}) {
  const app = express();
  app.disable('x-powered-by');

  // Before the checks: probes call it by IP address and without a token.
  app.get('/health', (_req, res) => {
    res.json({ ok: true, name: SERVER_NAME, version: SERVER_VERSION });
  });

  if (http.allowedHostnames) {
    app.use(hostHeaderValidation(http.allowedHostnames));
    app.use(originValidation(http.allowedHostnames));
  }
  if (http.token) app.use(requireToken(http.token));

  app.post('/mcp', express.json({ limit: MAX_BODY_SIZE }), async (req, res) => {
    const { server } = createServer({ config, client });
    // Registered first: the client may be gone before the call is handled.
    res.on('close', () => {
      server.close().catch(logError);
    });

    try {
      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
      });
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (err) {
      logError(err);
      if (!res.headersSent) {
        sendRpcError(res, 500, -32603, 'Internal server error');
      }
    }
  });

  app.all('/mcp', (_req, res) => {
    res.set('Allow', 'POST');
    sendRpcError(res, 405, -32000, 'Method not allowed.');
  });

  // Body errors (malformed or too large). Express would answer with a page
  // that shows the stack.
  app.use(
    /** @type {import('express').ErrorRequestHandler} */
    (err, _req, res, next) => {
      if (res.headersSent) {
        next(err);
        return;
      }
      if (err.status === 413) {
        sendRpcError(res, 413, -32600, 'Request body is too large');
      } else if (err.status >= 400 && err.status < 500) {
        sendRpcError(res, err.status, -32700, 'Invalid request body');
      } else {
        logError(err);
        sendRpcError(res, 500, -32603, 'Internal server error');
      }
    }
  );

  return app;
}

/** @param {unknown} err */
function logError(err) {
  console.error(err instanceof Error ? err.message : err);
}

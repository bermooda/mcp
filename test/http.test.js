import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer, request as httpRequest } from 'node:http';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import packageJson from '../package.json' with { type: 'json' };
import { loadHttpConfig } from '../src/http-config.js';

const HTTP_ENTRY = fileURLToPath(new URL('../src/http.js', import.meta.url));
const API_KEY = 'berm_http_test_key';
const TOKEN = 'test-token-0123456789';

/** @type {Array<() => unknown>} */
let cleanups = [];

afterEach(async () => {
  for (const cleanup of cleanups.toReversed()) await cleanup();
  cleanups = [];
});

/**
 * A stand-in shop. `respond` handles requests; every request is recorded.
 *
 * @param {(req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse) => void} [respond]
 */
async function startShop(respond) {
  /** @type {Array<{ method?: string, url?: string, authorization?: string, bytes: number }>} */
  const requests = [];
  const shop = createServer(async (req, res) => {
    let bytes = 0;
    for await (const chunk of req) bytes += chunk.length;
    requests.push({
      method: req.method,
      url: req.url,
      authorization: req.headers.authorization,
      bytes,
    });
    if (respond) {
      respond(req, res);
      return;
    }
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ settings: { shopName: 'Test shop' } }));
  });
  shop.listen(0, '127.0.0.1');
  await once(shop, 'listening');
  cleanups.push(() => {
    shop.closeAllConnections();
    shop.close();
  });
  const { port } = /** @type {import('node:net').AddressInfo} */ (
    shop.address()
  );
  return { url: `http://127.0.0.1:${port}`, requests };
}

/**
 * Runs src/http.js as its own process, away from any .env of the checkout.
 *
 * @param {Record<string, string>} env
 */
function spawnServer(env) {
  const child = spawn(process.execPath, [HTTP_ENTRY], {
    cwd: tmpdir(),
    env: {
      PATH: process.env.PATH,
      BERMOODA_URL: 'http://127.0.0.1:9',
      BERMOODA_API_KEY: API_KEY,
      PORT: '0',
      ...env,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  child.stdout.on('data', (chunk) => (output += chunk));
  child.stderr.on('data', (chunk) => (output += chunk));
  const exited = once(child, 'exit');
  cleanups.push(() => {
    child.kill('SIGKILL');
    return exited;
  });
  return { child, exited, output: () => output };
}

/** @param {Record<string, string>} [env] */
async function startServer(env = {}) {
  const server = spawnServer(env);
  const port = await vi.waitFor(
    () => {
      const match = /listening on http:\/\/\S+:(\d+)\/mcp/.exec(
        server.output()
      );
      if (!match) throw new Error(`not listening yet: ${server.output()}`);
      return Number(match[1]);
    },
    { timeout: 10_000, interval: 25 }
  );
  return { ...server, port, url: `http://127.0.0.1:${port}` };
}

const LIST_TOOLS = JSON.stringify({
  jsonrpc: '2.0',
  id: 1,
  method: 'tools/list',
});

/**
 * POST with full control over the headers (`fetch` can't set `Host`).
 *
 * @param {number} port
 * @param {{ method?: string, path?: string, headers?: Record<string, string>, body?: string }} [options]
 * @returns {Promise<{ status?: number, headers: import('node:http').IncomingHttpHeaders, body: string }>}
 */
function send(
  port,
  { method = 'POST', path = '/mcp', headers, body = LIST_TOOLS } = {}
) {
  return new Promise((resolve, reject) => {
    const req = httpRequest(
      {
        host: '127.0.0.1',
        port,
        method,
        path,
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json, text/event-stream',
          ...headers,
        },
      },
      (res) => {
        let text = '';
        res.on('data', (chunk) => (text += chunk));
        res.on('end', () =>
          resolve({ status: res.statusCode, headers: res.headers, body: text })
        );
      }
    );
    req.on('error', reject);
    req.end(method === 'GET' ? undefined : body);
  });
}

/**
 * @param {string} url
 * @param {string} [token]
 */
async function connectClient(url, token) {
  const client = new Client({ name: 'test', version: '1.0.0' });
  await client.connect(
    new StreamableHTTPClientTransport(new URL('/mcp', url), {
      requestInit: token
        ? { headers: { Authorization: `Bearer ${token}` } }
        : undefined,
    })
  );
  cleanups.push(() => client.close());
  return client;
}

describe('loadHttpConfig', () => {
  it('listens on this machine only, without a token, by default', () => {
    expect(loadHttpConfig({})).toEqual({
      host: '127.0.0.1',
      port: 8787,
      token: null,
      allowedHostnames: ['localhost', '127.0.0.1', '[::1]'],
    });
  });

  it.each(['0.0.0.0', '::', '[::]', '192.168.1.5', 'mcp.example.com'])(
    'refuses HOST=%s without a token',
    (host) => {
      expect(() => loadHttpConfig({ HOST: host })).toThrow(
        /BERMOODA_MCP_TOKEN is required/
      );
      expect(
        loadHttpConfig({ HOST: host, BERMOODA_MCP_TOKEN: TOKEN })
      ).toMatchObject({ token: TOKEN, allowedHostnames: null });
    }
  );

  it.each(['localhost', '::1', '[::1]', '127.0.0.2'])(
    'accepts loopback HOST=%s without a token',
    (host) => {
      expect(loadHttpConfig({ HOST: host }).token).toBeNull();
    }
  );

  it('requires a token once another host name is allowed (reverse proxy)', () => {
    const env = { BERMOODA_MCP_ALLOWED_HOSTS: 'MCP.example.com, localhost' };
    expect(() => loadHttpConfig(env)).toThrow(/BERMOODA_MCP_TOKEN is required/);
    expect(
      loadHttpConfig({ ...env, BERMOODA_MCP_TOKEN: TOKEN }).allowedHostnames
    ).toEqual(['localhost', '127.0.0.1', '[::1]', 'mcp.example.com']);
  });

  it('refuses weak tokens and bad ports without echoing the token', () => {
    expect(() => loadHttpConfig({ BERMOODA_MCP_TOKEN: 'hunter2' })).toThrow(
      /^(?!.*hunter2).*at least 16/
    );
    expect(() =>
      loadHttpConfig({ BERMOODA_MCP_TOKEN: 'with a space in the middle' })
    ).toThrow(/without spaces/);
    expect(() => loadHttpConfig({ PORT: 'abc' })).toThrow(/PORT/);
    expect(() => loadHttpConfig({ PORT: '70000' })).toThrow(/PORT/);
  });
});

describe('HTTP server', () => {
  describe('with default settings', () => {
    /** @type {Awaited<ReturnType<typeof startShop>>} */
    let shop;
    /** @type {Awaited<ReturnType<typeof startServer>>} */
    let server;

    beforeEach(async () => {
      shop = await startShop();
      server = await startServer({ BERMOODA_URL: shop.url });
    });

    it('serves an MCP client on this machine without extra setup', async () => {
      const client = await connectClient(server.url);

      expect(client.getServerVersion()).toMatchObject({
        name: packageJson.name,
        version: packageJson.version,
      });
      const result = await client.callTool({ name: 'ping', arguments: {} });
      expect(result.isError).toBeFalsy();
      expect(shop.requests).toEqual([
        expect.objectContaining({
          url: '/api/admin/v1/settings',
          authorization: `Bearer ${API_KEY}`,
        }),
      ]);
      expect(server.output()).toContain('http://127.0.0.1:');
    });

    it('refuses foreign Host and Origin headers', async () => {
      const { port } = server;
      const statusFor = async (headers) =>
        (await send(port, { headers })).status;

      expect(await statusFor({ Host: 'attacker.example' })).toBe(403);
      expect(await statusFor({ Origin: 'https://attacker.example' })).toBe(403);
      expect(await statusFor({ Origin: 'null' })).toBe(403);
      expect(await statusFor({ Host: `localhost:${port}` })).toBe(200);
      expect(await statusFor({ Origin: 'http://localhost:6274' })).toBe(200);
    });

    it('accepts uploads larger than 100 KB', async () => {
      const client = await connectClient(server.url);
      const bytes = 2 * 1024 * 1024;

      const result = await client.callTool({
        name: 'upload_media',
        arguments: {
          base64: Buffer.alloc(bytes, 1).toString('base64'),
          filename: 'big.png',
          mimeType: 'image/png',
          confirm: true,
        },
      });

      expect(result.isError).toBeFalsy();
      expect(shop.requests[0].bytes).toBeGreaterThan(bytes);
    });

    it('answers malformed bodies and other methods with JSON-RPC errors', async () => {
      const malformed = await send(server.port, { body: '{"jsonrpc":' });
      expect(malformed.status).toBe(400);
      expect(JSON.parse(malformed.body).error.code).toBe(-32700);
      expect(malformed.body).not.toContain('node_modules');

      const get = await send(server.port, { method: 'GET' });
      expect(get.status).toBe(405);
      expect(get.headers.allow).toBe('POST');
      expect((await send(server.port, { method: 'DELETE' })).status).toBe(405);
    });
  });

  it('requires the bearer token when one is set', async () => {
    const shop = await startShop();
    const server = await startServer({
      BERMOODA_URL: shop.url,
      HOST: '0.0.0.0',
      BERMOODA_MCP_TOKEN: TOKEN,
    });

    for (const headers of [
      {},
      { Authorization: 'Bearer wrong-token-0123456789' },
      { Authorization: `Bearer ${TOKEN}x` },
      { Authorization: `Basic ${TOKEN}` },
      { Authorization: `Bearer ${API_KEY}` },
    ]) {
      const res = await send(server.port, { headers });
      expect(res.status, JSON.stringify(headers)).toBe(401);
      expect(res.headers['www-authenticate']).toBe('Bearer');
    }
    expect(shop.requests).toEqual([]);

    const client = await connectClient(server.url, TOKEN);
    const result = await client.callTool({ name: 'ping', arguments: {} });
    expect(result.isError).toBeFalsy();

    // Reached through any address or name: the token is what protects it.
    const proxied = await send(server.port, {
      headers: { Host: 'mcp.example.com', Authorization: `Bearer ${TOKEN}` },
    });
    expect(proxied.status).toBe(200);

    const health = await send(server.port, { method: 'GET', path: '/health' });
    expect(JSON.parse(health.body)).toEqual({
      ok: true,
      name: packageJson.name,
      version: packageJson.version,
    });
    expect(server.output()).not.toContain(TOKEN);
  });

  it('does not start on an open address without a token', async () => {
    const server = spawnServer({ HOST: '0.0.0.0' });
    const [code] = await server.exited;
    expect(code).toBe(1);
    expect(server.output()).toContain('BERMOODA_MCP_TOKEN is required');
    expect(server.output()).not.toContain('listening');
  });

  it('does not start when the port is taken', async () => {
    const first = await startServer();
    const second = spawnServer({ PORT: String(first.port) });
    const [code] = await second.exited;
    expect(code).toBe(1);
    expect(second.output()).toContain('EADDRINUSE');
    expect(second.output()).not.toContain('listening on http');
  });

  it.each(['SIGTERM', 'SIGINT'])(
    'finishes a running call on %s, then exits',
    async (signal) => {
      /** @type {() => void} */
      let answer = () => {};
      const shop = await startShop((_req, res) => {
        answer = () => res.end('{"settings":{}}');
      });
      const server = await startServer({ BERMOODA_URL: shop.url });

      const call = send(server.port, {
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tools/call',
          params: { name: 'get_settings', arguments: {} },
        }),
      });
      await vi.waitFor(() => expect(shop.requests).toHaveLength(1));
      server.child.kill(/** @type {NodeJS.Signals} */ (signal));
      // New connections are refused once the signal has been handled.
      await vi.waitFor(() =>
        expect(
          send(server.port, { method: 'GET', path: '/health' })
        ).rejects.toThrow()
      );
      answer();

      const res = await call;
      expect(res.status).toBe(200);
      expect(res.body).toContain('settings');
      expect(await server.exited).toEqual([0, null]);
    }
  );
});

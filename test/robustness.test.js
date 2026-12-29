import { createServer as createHttpServer } from 'node:http';

import { describe, expect, it, vi } from 'vitest';

import packageJson from '../package.json' with { type: 'json' };
import { AdminClient } from '../src/client.js';
import { loadConfig } from '../src/config.js';
import { createHttpApp } from '../src/http-app.js';
import { createServer, SERVER_VERSION } from '../src/server.js';

const CONFIG = { baseUrl: 'http://127.0.0.1:3000', apiKey: 'berm_secret_key' };

describe('AdminClient connection errors', () => {
  /** A shop that accepts the call and never answers. */
  const hangingFetch = (_url, init) =>
    new Promise((_resolve, reject) => {
      init.signal.addEventListener('abort', () => reject(init.signal.reason));
    });

  it('gives up on a shop that does not answer', async () => {
    const client = new AdminClient(CONFIG, {
      fetch: /** @type {any} */ (hangingFetch),
      timeoutMs: 20,
      longTimeoutMs: 30,
    });

    await expect(client.getSettings()).rejects.toThrow(
      /GET \/api\/admin\/v1\/settings .*no answer within 0\.02 s$/
    );
    await expect(client.deleteProduct('p1')).rejects.toThrow(
      /may still have been made/
    );
    await expect(
      client.uploadMedia({ base64: 'aGk=', filename: 'a', mimeType: 'b/c' })
    ).rejects.toThrow(/within 0\.03 s/);
    await expect(
      client.importCsv({ type: 'products', csv: 'title' })
    ).rejects.toThrow(/within 0\.03 s/);
  });

  it('names the reason when the shop is down', async () => {
    const client = new AdminClient({
      ...CONFIG,
      baseUrl: 'http://127.0.0.1:9',
    });
    await expect(client.getSettings()).rejects.toThrow(
      /at http:\/\/127\.0\.0\.1:9 failed: (?!fetch failed)/
    );
  });

  it('keeps the API key out of errors', async () => {
    const client = new AdminClient({ ...CONFIG, apiKey: 'berm_kéy\u2013x' });
    const error = await client.getSettings().catch((err) => err);
    expect(error).toBeInstanceOf(Error);
    expect(error.message).not.toContain('berm_k');

    expect(() =>
      loadConfig({
        BERMOODA_URL: CONFIG.baseUrl,
        BERMOODA_API_KEY: 'berm_kéy',
      })
    ).toThrow(/^(?!.*berm_kéy).*printable ASCII/);
    expect(() =>
      loadConfig({ BERMOODA_URL: 'berm_swapped', BERMOODA_API_KEY: 'berm_x' })
    ).toThrow(/^(?!.*berm_swapped).*absolute http/);
  });
});

describe('createServer', () => {
  it('reports the package version', () => {
    expect(SERVER_VERSION).toBe(packageJson.version);
  });

  it('annotates every tool, and every confirmed tool that removes data as destructive', () => {
    const { server } = createServer({
      config: CONFIG,
      client: /** @type {any} */ ({}),
    });
    const tools = Object.entries(server._registeredTools);
    for (const [name, { annotations }] of tools) {
      expect(typeof annotations?.readOnlyHint, name).toBe('boolean');
      expect(annotations.readOnlyHint, name).toBe(
        /^(get_|list_|ping$)/.test(name)
      );
    }
    const destructive = tools
      .filter(([, { annotations }]) => annotations.destructiveHint)
      .map(([name]) => name);
    expect(destructive).toEqual(
      expect.arrayContaining([
        'delete_product',
        'delete_category',
        'delete_webhook_subscription',
        'update_order_status',
        'import_products_csv',
        'setup_shop',
      ])
    );
  });
});

describe('createHttpApp', () => {
  it('releases the MCP server when the client goes away mid-call', async () => {
    let called = () => {};
    const started = new Promise((resolve) => (called = resolve));
    const client = {
      getSettings: () => {
        called();
        return new Promise(() => {});
      },
    };
    const app = createHttpApp({
      config: CONFIG,
      http: { host: '127.0.0.1', port: 0, token: null, allowedHostnames: null },
      client: /** @type {any} */ (client),
    });
    const { McpServer } =
      await import('@modelcontextprotocol/sdk/server/mcp.js');
    const close = vi.spyOn(McpServer.prototype, 'close');
    const listener = createHttpServer(app).listen(0, '127.0.0.1');
    await new Promise((resolve) => listener.once('listening', resolve));

    try {
      const { port } = /** @type {import('node:net').AddressInfo} */ (
        listener.address()
      );
      const aborter = new AbortController();
      const call = fetch(`http://127.0.0.1:${port}/mcp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json, text/event-stream',
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tools/call',
          params: { name: 'get_settings', arguments: {} },
        }),
        signal: aborter.signal,
      }).catch(() => {});
      await started;
      expect(close).not.toHaveBeenCalled();

      aborter.abort();
      await call;
      await vi.waitFor(() => expect(close).toHaveBeenCalledOnce());
    } finally {
      close.mockRestore();
      listener.closeAllConnections();
      listener.close();
    }
  });
});

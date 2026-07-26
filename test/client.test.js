import { describe, expect, it, vi } from 'vitest';

import { AdminApiError, AdminClient } from '../src/client.js';
import { loadConfig } from '../src/config.js';
import { fail, requireConfirm } from '../src/lib/result.js';

describe('loadConfig', () => {
  it('requires URL and key', () => {
    expect(() => loadConfig({})).toThrow(/BERMOODA_URL/);
    expect(() => loadConfig({ BERMOODA_URL: 'http://localhost:5173' })).toThrow(
      /BERMOODA_API_KEY/
    );
  });

  it('rejects non-berm_ keys and bad URLs', () => {
    expect(() =>
      loadConfig({
        BERMOODA_URL: 'http://localhost:5173',
        BERMOODA_API_KEY: 'sk_test',
      })
    ).toThrow(/berm_/);
    expect(() =>
      loadConfig({
        BERMOODA_URL: 'not-a-url',
        BERMOODA_API_KEY: 'berm_abc',
      })
    ).toThrow(/absolute http/);
  });

  it('normalizes origin', () => {
    const cfg = loadConfig({
      BERMOODA_URL: 'https://shop.example.com/admin',
      BERMOODA_API_KEY: 'berm_secret',
    });
    expect(cfg.baseUrl).toBe('https://shop.example.com');
    expect(cfg.apiKey).toBe('berm_secret');
  });
});

describe('AdminClient', () => {
  it('sends bearer auth and parses JSON', async () => {
    const fetchFn = vi.fn(async (url, init) => {
      expect(String(url)).toBe(
        'http://localhost:5173/api/admin/v1/products?page=1&limit=10'
      );
      expect(init.headers.Authorization).toBe('Bearer berm_test');
      return {
        ok: true,
        status: 200,
        text: async () =>
          JSON.stringify({ products: [], total: 0, page: 1, limit: 10 }),
      };
    });

    const client = new AdminClient(
      { baseUrl: 'http://localhost:5173', apiKey: 'berm_test' },
      { fetch: fetchFn }
    );
    const data = await client.listProducts({ page: 1, limit: 10 });
    expect(data.total).toBe(0);
    expect(fetchFn).toHaveBeenCalledOnce();
  });

  it('throws AdminApiError on failure', async () => {
    const client = new AdminClient(
      { baseUrl: 'http://localhost:5173', apiKey: 'berm_test' },
      {
        fetch: async () => ({
          ok: false,
          status: 401,
          text: async () => JSON.stringify({ error: 'Unauthorized' }),
        }),
      }
    );

    await expect(client.getSettings()).rejects.toMatchObject({
      name: 'AdminApiError',
      status: 401,
      message: 'Unauthorized',
    });
  });

  it('PATCHes settings and order status', async () => {
    const calls = [];
    const fetchFn = vi.fn(async (url, init) => {
      calls.push({ url: String(url), method: init.method, body: init.body });
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ ok: true }),
      };
    });
    const client = new AdminClient(
      { baseUrl: 'http://localhost:5173/', apiKey: 'berm_test' },
      { fetch: fetchFn }
    );

    await client.updateSettings({ general: { shopName: 'Acme' } });
    await client.updateOrderStatus('ord_1', 'confirmed');
    await client.importCsv({ type: 'products', csv: 'title\nHat' });

    expect(calls[0]).toMatchObject({
      method: 'PATCH',
      body: JSON.stringify({ general: { shopName: 'Acme' } }),
    });
    expect(calls[1].url).toContain('/orders/ord_1');
    expect(calls[1].body).toBe(JSON.stringify({ status: 'confirmed' }));
    expect(calls[2].method).toBe('POST');
  });

  it('calls themes, plugins, webhooks, media, and inventory endpoints', async () => {
    const calls = [];
    const fetchFn = vi.fn(async (url, init) => {
      calls.push({
        url: String(url),
        method: init.method ?? 'GET',
        body: init.body,
        headers: init.headers,
      });
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ ok: true }),
      };
    });
    const client = new AdminClient(
      { baseUrl: 'http://localhost:5173/', apiKey: 'berm_test' },
      { fetch: fetchFn }
    );

    await client.listThemes();
    await client.updateThemes({ themeId: '@bermooda/theme-default' });
    await client.listPlugins();
    await client.updatePlugins({
      pluginId: '@bermooda/sample',
      enabled: true,
    });
    await client.listWebhookSubscriptions({ page: 1 });
    await client.createWebhookSubscription({
      url: 'https://example.com/hook',
      events: ['order.created'],
    });
    await client.deleteWebhookSubscription('wh_1');
    await client.uploadMedia({
      base64: Buffer.from('hello').toString('base64'),
      filename: 'hello.txt',
      mimeType: 'text/plain',
    });
    await client.listInventoryLocations();
    await client.setInventoryLevel({
      variantId: 'var_1',
      locationId: 'loc_1',
      quantity: 5,
    });

    expect(calls[0].url).toContain('/themes');
    expect(calls[1].method).toBe('PATCH');
    expect(calls[2].url).toContain('/plugins');
    expect(calls[5].url).toContain('/webhook-subscriptions');
    expect(calls[5].method).toBe('POST');
    expect(calls[6].method).toBe('DELETE');
    expect(calls[7].url).toContain('/media');
    expect(calls[7].method).toBe('POST');
    expect(calls[7].headers['Content-Type']).toBeUndefined();
    expect(calls[8].url).toContain('/inventory/locations');
    expect(calls[9].url).toContain('/inventory/levels');
    expect(calls[9].method).toBe('PUT');
    expect(calls[9].body).toBe(
      JSON.stringify({
        variantId: 'var_1',
        locationId: 'loc_1',
        quantity: 5,
      })
    );
  });

  it('getDashboardReport and slice methods hit report routes', async () => {
    const fetchFn = vi.fn(async (url) => {
      const href = String(url);
      expect(href).toContain('/api/admin/v1/reports/');
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ ok: true, href }),
      };
    });

    const client = new AdminClient(
      { baseUrl: 'http://localhost:5173', apiKey: 'berm_test' },
      { fetch: fetchFn }
    );

    await client.getOverviewKpis({
      startDate: '2026-01-01',
      endDate: '2026-01-31',
    });
    await client.getSalesOverTime({ startDate: '2026-01-01' });
    await client.getTopProducts({ limit: 5 });
    await client.getSalesByCategory({ locale: 'en' });
    await client.getOpsMetrics({ limit: 10 });
    await client.getDashboardReport({
      startDate: '2026-01-01',
      endDate: '2026-01-31',
      limit: 20,
    });

    const urls = fetchFn.mock.calls.map(([u]) => String(u));
    expect(urls[0]).toContain('/reports/overview?');
    expect(urls[0]).toContain('startDate=2026-01-01');
    expect(urls[1]).toContain('/reports/sales-over-time?');
    expect(urls[2]).toContain('/reports/sales-by-product?');
    expect(urls[2]).toContain('limit=5');
    expect(urls[3]).toContain('/reports/sales-by-category?');
    expect(urls[4]).toContain('/reports/ops?');
    expect(urls[5]).toContain('/reports/dashboard?');
  });

  it('Phase 2 report methods hit customer, inventory, and export routes', async () => {
    const fetchFn = vi.fn(async (url) => {
      const href = String(url);
      expect(href).toContain('/api/admin/v1/reports/');
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ ok: true, href }),
      };
    });

    const client = new AdminClient(
      { baseUrl: 'http://localhost:5173', apiKey: 'berm_test' },
      { fetch: fetchFn }
    );

    await client.getCustomerMetrics({
      startDate: '2026-01-01',
      endDate: '2026-01-31',
      limit: 10,
    });
    await client.getInventoryMetrics({
      currency: 'USD',
      threshold: 5,
      limit: 10,
    });
    await client.getExportMetrics({
      startDate: '2026-01-01',
      endDate: '2026-01-31',
      limit: 5,
    });

    const urls = fetchFn.mock.calls.map(([u]) => String(u));
    expect(urls[0]).toContain('/reports/customers?');
    expect(urls[0]).toContain('startDate=2026-01-01');
    expect(urls[1]).toContain('/reports/inventory?');
    expect(urls[1]).toContain('currency=USD');
    expect(urls[1]).toContain('threshold=5');
    expect(urls[2]).toContain('/reports/exports?');
    expect(urls[2]).toContain('limit=5');
  });
});

describe('result helpers', () => {
  it('requireConfirm gates destructive ops', () => {
    expect(() => requireConfirm(undefined, 'delete')).toThrow(/confirm=true/);
    expect(() => requireConfirm(false, 'delete')).toThrow(/confirm=true/);
    expect(() => requireConfirm(true, 'delete')).not.toThrow();
  });

  it('fail formats AdminApiError', () => {
    const result = fail(
      new AdminApiError(404, 'missing', { error: 'missing' })
    );
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain('"status": 404');
  });
});

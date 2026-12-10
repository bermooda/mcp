import { describe, expect, it, vi } from 'vitest';

import { AdminClient } from '../src/client.js';
import { createServer } from '../src/server.js';

const BASE_CONFIG = {
  baseUrl: 'http://localhost:3000',
  apiKey: 'berm_test',
};

describe('createServer', () => {
  it('registers Phase B–D tools and resources', () => {
    const client = new AdminClient(BASE_CONFIG, { fetch: vi.fn() });
    const { server } = createServer({
      config: BASE_CONFIG,
      client,
    });

    const tools = server._registeredTools;
    const expected = [
      'ping',
      'get_setup_status',
      'get_settings',
      'update_settings',
      'list_products',
      'get_product',
      'upsert_product',
      'delete_product',
      'list_categories',
      'get_category',
      'create_category',
      'update_category',
      'delete_category',
      'list_orders',
      'get_order',
      'update_order_status',
      'import_products_csv',
      'setup_shop',
      'list_themes',
      'activate_theme',
      'list_plugins',
      'update_plugins',
      'list_webhook_subscriptions',
      'get_webhook_subscription',
      'create_webhook_subscription',
      'update_webhook_subscription',
      'delete_webhook_subscription',
      'upload_media',
      'list_inventory_locations',
      'set_inventory_level',
      'get_overview_kpis',
      'get_sales_over_time',
      'get_top_products',
      'get_sales_by_category',
      'get_ops_metrics',
      'get_dashboard_report',
      'get_customer_metrics',
      'get_inventory_metrics',
      'get_export_metrics',
    ];

    for (const name of expected) {
      expect(tools[name], name).toBeTruthy();
    }

    const resources = server._registeredResources;
    expect(resources['bermooda://settings']).toBeTruthy();
    expect(resources['bermooda://catalog/summary']).toBeTruthy();
  });

  it('upsert_product creates or updates via client', async () => {
    const client = {
      createProduct: vi.fn(async (body) => ({
        product: { id: 'p1', ...body },
      })),
      updateProduct: vi.fn(async (id, body) => ({
        product: { id, ...body },
      })),
    };
    const { server } = createServer({
      config: BASE_CONFIG,
      client: /** @type {any} */ (client),
    });

    const createHandler = server._registeredTools.upsert_product.handler;
    const created = await createHandler(
      { product: { title: 'Hat', locale: 'en' } },
      {}
    );
    expect(client.createProduct).toHaveBeenCalledWith({
      title: 'Hat',
      locale: 'en',
    });
    expect(created.isError).toBeFalsy();

    const updated = await createHandler(
      { id: 'p1', product: { title: 'Cap' } },
      {}
    );
    expect(client.updateProduct).toHaveBeenCalledWith('p1', { title: 'Cap' });
    expect(updated.content[0].text).toContain('Cap');
  });

  it('delete_product refuses without confirm', async () => {
    const client = { deleteProduct: vi.fn() };
    const { server } = createServer({
      config: BASE_CONFIG,
      client: /** @type {any} */ (client),
    });
    const handler = server._registeredTools.delete_product.handler;
    const result = await handler({ id: 'p1' }, {});
    expect(result.isError).toBe(true);
    expect(client.deleteProduct).not.toHaveBeenCalled();
  });

  it('import_products_csv dryRun skips API', async () => {
    const client = { importCsv: vi.fn() };
    const { server } = createServer({
      config: BASE_CONFIG,
      client: /** @type {any} */ (client),
    });
    const handler = server._registeredTools.import_products_csv.handler;
    const result = await handler({ csv: 'title\nA\nB', dryRun: true }, {});
    expect(client.importCsv).not.toHaveBeenCalled();
    expect(result.content[0].text).toContain('"dryRun": true');
  });

  it('setup_shop dryRun skips API', async () => {
    const client = {
      updateSettings: vi.fn(),
      createCategory: vi.fn(),
      createProduct: vi.fn(),
      importCsv: vi.fn(),
      updateThemes: vi.fn(),
    };
    const { server } = createServer({
      config: BASE_CONFIG,
      client: /** @type {any} */ (client),
    });
    const handler = server._registeredTools.setup_shop.handler;
    const result = await handler(
      {
        general: { shopName: 'Acme' },
        categories: [{ title: 'Shirts' }],
        dryRun: true,
      },
      {}
    );
    expect(client.updateSettings).not.toHaveBeenCalled();
    expect(client.createCategory).not.toHaveBeenCalled();
    expect(result.content[0].text).toContain('"dryRun": true');
    expect(result.content[0].text).toContain('shopName');
  });

  it('setup_shop requires confirm when not dryRun', async () => {
    const client = {
      updateSettings: vi.fn(),
      createCategory: vi.fn(),
      createProduct: vi.fn(),
      importCsv: vi.fn(),
      updateThemes: vi.fn(),
    };
    const { server } = createServer({
      config: BASE_CONFIG,
      client: /** @type {any} */ (client),
    });
    const handler = server._registeredTools.setup_shop.handler;
    const result = await handler({ general: { shopName: 'Acme' } }, {});
    expect(result.isError).toBe(true);
    expect(client.updateSettings).not.toHaveBeenCalled();
  });

  it('delete_webhook_subscription refuses without confirm', async () => {
    const client = { deleteWebhookSubscription: vi.fn() };
    const { server } = createServer({
      config: BASE_CONFIG,
      client: /** @type {any} */ (client),
    });
    const handler = server._registeredTools.delete_webhook_subscription.handler;
    const result = await handler({ id: 'wh_1' }, {});
    expect(result.isError).toBe(true);
    expect(client.deleteWebhookSubscription).not.toHaveBeenCalled();
  });

  it('update_plugins requires confirm when disabling', async () => {
    const client = { updatePlugins: vi.fn() };
    const { server } = createServer({
      config: BASE_CONFIG,
      client: /** @type {any} */ (client),
    });
    const handler = server._registeredTools.update_plugins.handler;
    const result = await handler(
      { pluginId: '@bermooda/sample', enabled: false },
      {}
    );
    expect(result.isError).toBe(true);
    expect(client.updatePlugins).not.toHaveBeenCalled();
  });

  it('get_overview_kpis forwards query to client', async () => {
    const client = {
      getOverviewKpis: vi.fn(async () => ({
        overview: { revenueCents: 1000 },
      })),
    };
    const { server } = createServer({
      config: BASE_CONFIG,
      client: /** @type {any} */ (client),
    });
    const handler = server._registeredTools.get_overview_kpis.handler;
    const result = await handler(
      { startDate: '2026-01-01', endDate: '2026-01-31' },
      {}
    );
    expect(client.getOverviewKpis).toHaveBeenCalledWith({
      startDate: '2026-01-01',
      endDate: '2026-01-31',
    });
    expect(result.isError).toBeFalsy();
    expect(result.content[0].text).toContain('1000');
  });

  it('get_customer_metrics forwards query to client', async () => {
    const client = {
      getCustomerMetrics: vi.fn(async () => ({
        customers: { newCustomers: 3 },
      })),
    };
    const { server } = createServer({
      config: BASE_CONFIG,
      client: /** @type {any} */ (client),
    });
    const handler = server._registeredTools.get_customer_metrics.handler;
    const result = await handler(
      { startDate: '2026-01-01', endDate: '2026-01-31', limit: 10 },
      {}
    );
    expect(client.getCustomerMetrics).toHaveBeenCalledWith({
      startDate: '2026-01-01',
      endDate: '2026-01-31',
      limit: 10,
    });
    expect(result.isError).toBeFalsy();
    expect(result.content[0].text).toContain('newCustomers');
  });
});

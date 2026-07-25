import { describe, expect, it, vi } from 'vitest';

import { AdminClient } from '../src/client.js';
import { createServer } from '../src/server.js';

describe('createServer', () => {
  it('registers Phase B tools and resources', () => {
    const client = new AdminClient(
      { baseUrl: 'http://localhost:5173', apiKey: 'berm_test' },
      { fetch: vi.fn() }
    );
    const { server } = createServer({
      config: { baseUrl: 'http://localhost:5173', apiKey: 'berm_test' },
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
      createProduct: vi.fn(async (body) => ({ product: { id: 'p1', ...body } })),
      updateProduct: vi.fn(async (id, body) => ({
        product: { id, ...body },
      })),
    };
    const { server } = createServer({
      config: { baseUrl: 'http://localhost:5173', apiKey: 'berm_test' },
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
      config: { baseUrl: 'http://localhost:5173', apiKey: 'berm_test' },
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
      config: { baseUrl: 'http://localhost:5173', apiKey: 'berm_test' },
      client: /** @type {any} */ (client),
    });
    const handler = server._registeredTools.import_products_csv.handler;
    const result = await handler(
      { csv: 'title\nA\nB', dryRun: true },
      {}
    );
    expect(client.importCsv).not.toHaveBeenCalled();
    expect(result.content[0].text).toContain('"dryRun": true');
  });
});

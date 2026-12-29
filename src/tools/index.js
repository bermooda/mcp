import { z } from 'zod';

import {
  CREATES,
  DESTRUCTIVE,
  OVERWRITES,
  READ_ONLY,
} from '../lib/annotations.js';
import { requireConfirm, runTool } from '../lib/result.js';

export { registerInventoryTools } from './inventory.js';
export { registerMediaTools } from './media.js';
export { registerPluginTools } from './plugins.js';
export { registerReportingTools } from './reporting.js';
export { registerSetupTools } from './setup.js';
export { registerThemeTools } from './themes.js';
export { registerWebhookTools } from './webhooks.js';

/**
 * @param {import('@modelcontextprotocol/sdk/server/mcp.js').McpServer} server
 * @param {import('../client.js').AdminClient} client
 */
export function registerAuthTools(server, client) {
  server.registerTool(
    'ping',
    {
      title: 'Ping shop',
      annotations: READ_ONLY,
      description:
        'Verify BERMOODA_URL + BERMOODA_API_KEY by fetching admin settings. Use first to confirm auth.',
      inputSchema: {},
    },
    async () => runTool(() => client.ping())
  );

  server.registerTool(
    'get_setup_status',
    {
      title: 'Get setup status',
      annotations: READ_ONLY,
      description:
        'Public bootstrap status (admin exists, API key exists). Does not require a valid key on the shop, but still uses configured credentials for consistency.',
      inputSchema: {},
    },
    async () => runTool(() => client.getSetupStatus())
  );
}

/**
 * @param {import('@modelcontextprotocol/sdk/server/mcp.js').McpServer} server
 * @param {import('../client.js').AdminClient} client
 */
export function registerSettingsTools(server, client) {
  server.registerTool(
    'get_settings',
    {
      title: 'Get settings',
      annotations: READ_ONLY,
      description:
        'Return the full shop settings snapshot (general, currencies, locales, tax, shipping, SEO, address validation).',
      inputSchema: {},
    },
    async () => runTool(() => client.getSettings())
  );

  server.registerTool(
    'update_settings',
    {
      title: 'Update settings',
      annotations: OVERWRITES,
      description:
        'PATCH one settings section per call. Pass exactly one of: general, currencies, locales, tax, shipping, seo, addressValidation.',
      inputSchema: {
        general: z
          .record(z.unknown())
          .optional()
          .describe('e.g. { shopName, contactEmail }'),
        currencies: z
          .record(z.unknown())
          .optional()
          .describe('e.g. { defaultCurrency, currencies }'),
        locales: z
          .record(z.unknown())
          .optional()
          .describe('e.g. { defaultLocale, locales }'),
        tax: z.record(z.unknown()).optional(),
        shipping: z.record(z.unknown()).optional(),
        seo: z.record(z.unknown()).optional(),
        addressValidation: z.record(z.unknown()).optional(),
      },
    },
    async (args) =>
      runTool(async () => {
        const patch = {};
        for (const key of [
          'general',
          'currencies',
          'locales',
          'tax',
          'shipping',
          'seo',
          'addressValidation',
        ]) {
          if (args[key] !== undefined) patch[key] = args[key];
        }
        if (Object.keys(patch).length !== 1) {
          throw new Error(
            'Provide exactly one settings section (general, currencies, locales, tax, shipping, seo, or addressValidation)'
          );
        }
        return client.updateSettings(patch);
      })
  );
}

/**
 * @param {import('@modelcontextprotocol/sdk/server/mcp.js').McpServer} server
 * @param {import('../client.js').AdminClient} client
 */
export function registerProductTools(server, client) {
  server.registerTool(
    'list_products',
    {
      title: 'List products',
      annotations: READ_ONLY,
      description: 'List products (includes unpublished). Paginated.',
      inputSchema: {
        page: z.number().int().positive().optional(),
        limit: z.number().int().positive().max(100).optional(),
        locale: z.string().optional(),
        currency: z.string().optional(),
        categoryId: z.string().optional(),
        published: z.boolean().optional(),
      },
    },
    async (args) => runTool(() => client.listProducts(args))
  );

  server.registerTool(
    'get_product',
    {
      title: 'Get product',
      annotations: READ_ONLY,
      description: 'Get a product by id.',
      inputSchema: {
        id: z.string().describe('Product id'),
        locale: z.string().optional(),
        currency: z.string().optional(),
      },
    },
    async ({ id, locale, currency }) =>
      runTool(() => client.getProduct(id, { locale, currency }))
  );

  server.registerTool(
    'upsert_product',
    {
      title: 'Upsert product',
      annotations: DESTRUCTIVE,
      description:
        "Create a product (omit id) or update an existing one (pass id). Body fields match Admin API create/PATCH (e.g. title, slug, locale, description, published). Creating requires title and locale (the title is stored as that locale's translation). Prices belong on variants, not the product.",
      inputSchema: {
        id: z
          .string()
          .optional()
          .describe('When set, PATCH this product; otherwise POST create'),
        product: z
          .record(z.unknown())
          .describe('Product fields forwarded to the Admin API'),
      },
    },
    async ({ id, product }) =>
      runTool(async () => {
        if (id) return client.updateProduct(id, product);
        return client.createProduct(product);
      })
  );

  server.registerTool(
    'delete_product',
    {
      title: 'Delete product',
      annotations: DESTRUCTIVE,
      description: 'Permanently delete a product. Requires confirm=true.',
      inputSchema: {
        id: z.string(),
        confirm: z.boolean().describe('Must be true to delete').optional(),
      },
    },
    async ({ id, confirm }) =>
      runTool(async () => {
        requireConfirm(confirm, `delete product ${id}`);
        return client.deleteProduct(id);
      })
  );
}

/**
 * @param {import('@modelcontextprotocol/sdk/server/mcp.js').McpServer} server
 * @param {import('../client.js').AdminClient} client
 */
export function registerCategoryTools(server, client) {
  server.registerTool(
    'list_categories',
    {
      title: 'List categories',
      annotations: READ_ONLY,
      description: 'List the category tree.',
      inputSchema: {
        locale: z.string().optional(),
      },
    },
    async (args) => runTool(() => client.listCategories(args))
  );

  server.registerTool(
    'get_category',
    {
      title: 'Get category',
      annotations: READ_ONLY,
      description:
        'Get a category by id (with children/products when available).',
      inputSchema: {
        id: z.string(),
        locale: z.string().optional(),
      },
    },
    async ({ id, locale }) => runTool(() => client.getCategory(id, { locale }))
  );

  server.registerTool(
    'create_category',
    {
      title: 'Create category',
      annotations: CREATES,
      description:
        'Create a category. title (or name), optional slug/parentId/position/locale.',
      inputSchema: {
        title: z.string().optional(),
        name: z.string().optional().describe('Alias for title'),
        slug: z.string().optional(),
        locale: z.string().optional(),
        parentId: z.string().nullable().optional(),
        position: z.number().int().optional(),
      },
    },
    async (args) => runTool(() => client.createCategory(args))
  );

  server.registerTool(
    'update_category',
    {
      title: 'Update category',
      annotations: OVERWRITES,
      description: 'Update title/slug/parent/position for a category.',
      inputSchema: {
        id: z.string(),
        title: z.string().optional(),
        name: z.string().optional(),
        slug: z.string().optional(),
        locale: z.string().optional(),
        parentId: z.string().nullable().optional(),
        position: z.number().int().optional(),
      },
    },
    async ({ id, ...body }) => runTool(() => client.updateCategory(id, body))
  );

  server.registerTool(
    'delete_category',
    {
      title: 'Delete category',
      annotations: DESTRUCTIVE,
      description:
        'Recursively delete a category and descendants. Requires confirm=true.',
      inputSchema: {
        id: z.string(),
        confirm: z.boolean().optional(),
      },
    },
    async ({ id, confirm }) =>
      runTool(async () => {
        requireConfirm(confirm, `delete category ${id}`);
        return client.deleteCategory(id);
      })
  );
}

const ORDER_STATUSES = [
  'pending',
  'confirmed',
  'paid',
  'fulfilled',
  'cancelled',
  'refunded',
];

/**
 * @param {import('@modelcontextprotocol/sdk/server/mcp.js').McpServer} server
 * @param {import('../client.js').AdminClient} client
 */
export function registerOrderTools(server, client) {
  server.registerTool(
    'list_orders',
    {
      title: 'List orders',
      annotations: READ_ONLY,
      description: 'List orders with optional status/customer filters.',
      inputSchema: {
        page: z.number().int().positive().optional(),
        limit: z.number().int().positive().max(100).optional(),
        status: z.enum(ORDER_STATUSES).optional(),
        customerId: z.string().optional(),
      },
    },
    async (args) => runTool(() => client.listOrders(args))
  );

  server.registerTool(
    'get_order',
    {
      title: 'Get order',
      annotations: READ_ONLY,
      description: 'Get an order with lines, shipments, and refunds.',
      inputSchema: {
        id: z.string(),
      },
    },
    async ({ id }) => runTool(() => client.getOrder(id))
  );

  server.registerTool(
    'update_order_status',
    {
      title: 'Update order status',
      annotations: DESTRUCTIVE,
      description:
        'Set order status. cancelled and refunded require confirm=true.',
      inputSchema: {
        id: z.string(),
        status: z.enum(ORDER_STATUSES),
        confirm: z.boolean().optional(),
      },
    },
    async ({ id, status, confirm }) =>
      runTool(async () => {
        if (status === 'cancelled' || status === 'refunded') {
          requireConfirm(confirm, `set order ${id} to ${status}`);
        }
        return client.updateOrderStatus(id, status);
      })
  );
}

/**
 * @param {import('@modelcontextprotocol/sdk/server/mcp.js').McpServer} server
 * @param {import('../client.js').AdminClient} client
 */
export function registerImportTools(server, client) {
  server.registerTool(
    'import_products_csv',
    {
      title: 'Import products CSV',
      annotations: DESTRUCTIVE,
      description:
        'Import catalog data from CSV via Admin API. type is usually "products" (also "customers"). Pass dryRun=true to validate without calling the API (syntax check only — shop still owns real dry-run if added later).',
      inputSchema: {
        csv: z.string().describe('Raw CSV content'),
        type: z
          .enum(['products', 'customers'])
          .optional()
          .describe('Import type (default products)'),
        dryRun: z
          .boolean()
          .optional()
          .describe('If true, only validate local args; do not POST'),
        confirm: z
          .boolean()
          .optional()
          .describe('Required when dryRun is not true'),
      },
    },
    async ({ csv, type = 'products', dryRun, confirm }) =>
      runTool(async () => {
        if (!csv.trim()) {
          throw new Error('csv must be non-empty');
        }
        if (dryRun === true) {
          return {
            dryRun: true,
            type,
            rows: csv.trim().split(/\r?\n/).length,
            message: 'Local validation only; no Admin API call made',
          };
        }
        requireConfirm(confirm, `import ${type} CSV`);
        return client.importCsv({ type, csv });
      })
  );
}

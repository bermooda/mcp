import { createRequire } from 'node:module';

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

import { AdminClient } from './client.js';
import { loadConfig } from './config.js';
import {
  registerAuthTools,
  registerCategoryTools,
  registerImportTools,
  registerInventoryTools,
  registerMediaTools,
  registerOrderTools,
  registerPluginTools,
  registerProductTools,
  registerReportingTools,
  registerSettingsTools,
  registerSetupTools,
  registerThemeTools,
  registerWebhookTools,
} from './tools/index.js';

const { name, version } = createRequire(import.meta.url)('../package.json');

export const SERVER_NAME = name;
export const SERVER_VERSION = version;

/**
 * Build an MCP server wired to a bermooda Admin API client.
 *
 * @param {{
 *   config?: import('./config.js').BermoodaConfig,
 *   client?: AdminClient,
 *   env?: NodeJS.ProcessEnv,
 * }} [options]
 */
export function createServer(options = {}) {
  const config = options.config ?? loadConfig(options.env);
  const client = options.client ?? new AdminClient(config);

  const server = new McpServer({
    name: SERVER_NAME,
    version: SERVER_VERSION,
  });

  registerAuthTools(server, client);
  registerSettingsTools(server, client);
  registerProductTools(server, client);
  registerCategoryTools(server, client);
  registerOrderTools(server, client);
  registerImportTools(server, client);
  registerSetupTools(server, client);
  registerThemeTools(server, client);
  registerPluginTools(server, client);
  registerWebhookTools(server, client);
  registerMediaTools(server, client);
  registerInventoryTools(server, client);
  registerReportingTools(server, client);

  // Optional read-heavy resources for agent context.
  server.registerResource(
    'settings',
    'bermooda://settings',
    {
      title: 'Shop settings',
      description: 'Current Admin settings snapshot',
      mimeType: 'application/json',
    },
    async () => {
      const data = await client.getSettings();
      return {
        contents: [
          {
            uri: 'bermooda://settings',
            mimeType: 'application/json',
            text: JSON.stringify(data, null, 2),
          },
        ],
      };
    }
  );

  server.registerResource(
    'catalog-summary',
    'bermooda://catalog/summary',
    {
      title: 'Catalog summary',
      description: 'First page of products plus category tree',
      mimeType: 'application/json',
    },
    async () => {
      const [products, categories] = await Promise.all([
        client.listProducts({ page: 1, limit: 20 }),
        client.listCategories(),
      ]);
      const payload = { products, categories };
      return {
        contents: [
          {
            uri: 'bermooda://catalog/summary',
            mimeType: 'application/json',
            text: JSON.stringify(payload, null, 2),
          },
        ],
      };
    }
  );

  return { server, client, config };
}

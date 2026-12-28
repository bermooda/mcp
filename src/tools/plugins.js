import { z } from 'zod';

import { OVERWRITES, READ_ONLY } from '../lib/annotations.js';
import { requireConfirm, runTool } from '../lib/result.js';

/**
 * @param {import('@modelcontextprotocol/sdk/server/mcp.js').McpServer} server
 * @param {import('../client.js').AdminClient} client
 */
export function registerPluginTools(server, client) {
  server.registerTool(
    'list_plugins',
    {
      title: 'List plugins',
      annotations: READ_ONLY,
      description:
        'List registered plugins, enabled ids, display order, and per-plugin settings.',
      inputSchema: {},
    },
    async () => runTool(() => client.listPlugins())
  );

  server.registerTool(
    'update_plugins',
    {
      title: 'Update plugins',
      annotations: OVERWRITES,
      description:
        'Enable/disable a plugin, reorder plugins, and/or save plugin settings. Disabling requires confirm=true.',
      inputSchema: {
        pluginId: z
          .string()
          .optional()
          .describe('Plugin id (required for enabled/settings)'),
        enabled: z.boolean().optional().describe('Enable or disable plugin'),
        order: z
          .array(z.string())
          .optional()
          .describe('Plugin display order (plugin ids)'),
        settings: z
          .record(z.unknown())
          .optional()
          .describe('Settings for pluginId'),
        confirm: z
          .boolean()
          .optional()
          .describe('Required when disabling a plugin'),
      },
    },
    async ({ pluginId, enabled, order, settings, confirm }) =>
      runTool(async () => {
        if (enabled === false) {
          requireConfirm(confirm, `disable plugin ${pluginId ?? '(unknown)'}`);
        }

        /** @type {Record<string, unknown>} */
        const body = {};
        if (pluginId) body.pluginId = pluginId;
        if (typeof enabled === 'boolean') body.enabled = enabled;
        if (order) body.order = order;
        if (settings) body.settings = settings;

        if (typeof enabled !== 'boolean' && !order && !settings) {
          throw new Error(
            'Provide enabled (+ pluginId), order, and/or settings (+ pluginId)'
          );
        }

        return client.updatePlugins(body);
      })
  );
}

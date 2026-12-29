import { z } from 'zod';

import { OVERWRITES, READ_ONLY } from '../lib/annotations.js';
import { runTool } from '../lib/result.js';

/**
 * @param {import('@modelcontextprotocol/sdk/server/mcp.js').McpServer} server
 * @param {import('../client.js').AdminClient} client
 */
export function registerInventoryTools(server, client) {
  server.registerTool(
    'list_inventory_locations',
    {
      title: 'List inventory locations',
      annotations: READ_ONLY,
      description: 'List inventory locations with current inventory levels.',
      inputSchema: {},
    },
    async () => runTool(() => client.listInventoryLocations())
  );

  server.registerTool(
    'set_inventory_level',
    {
      title: 'Set inventory level',
      annotations: OVERWRITES,
      description:
        'Set quantity for a product variant at an inventory location.',
      inputSchema: {
        variantId: z.string(),
        locationId: z.string(),
        quantity: z
          .number()
          .int()
          .min(0)
          .describe('Non-negative integer quantity'),
      },
    },
    async ({ variantId, locationId, quantity }) =>
      runTool(() =>
        client.setInventoryLevel({ variantId, locationId, quantity })
      )
  );
}

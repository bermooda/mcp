import { z } from 'zod';

import { requireConfirm, runTool } from '../lib/result.js';

/**
 * @param {import('@modelcontextprotocol/sdk/server/mcp.js').McpServer} server
 * @param {import('../client.js').AdminClient} client
 */
export function registerWebhookTools(server, client) {
  server.registerTool(
    'list_webhook_subscriptions',
    {
      title: 'List webhook subscriptions',
      description:
        'List webhook subscriptions with pagination. Response includes supportedEvents.',
      inputSchema: {
        page: z.number().int().positive().optional(),
        limit: z.number().int().positive().max(100).optional(),
      },
    },
    async (args) => runTool(() => client.listWebhookSubscriptions(args))
  );

  server.registerTool(
    'get_webhook_subscription',
    {
      title: 'Get webhook subscription',
      description:
        'Get a webhook subscription by id with recent delivery history.',
      inputSchema: {
        id: z.string().describe('Subscription id'),
      },
    },
    async ({ id }) => runTool(() => client.getWebhookSubscription(id))
  );

  server.registerTool(
    'create_webhook_subscription',
    {
      title: 'Create webhook subscription',
      description:
        'Create a webhook subscription (url, events and secret; optional label).',
      inputSchema: {
        url: z.string().url(),
        events: z.array(z.string()).describe('Domain events or "*" for all'),
        secret: z
          .string()
          .min(1)
          .describe(
            'Signing secret for the X-Bermooda-Signature HMAC (required)'
          ),
        label: z.string().optional(),
      },
    },
    async (body) => runTool(() => client.createWebhookSubscription(body))
  );

  server.registerTool(
    'update_webhook_subscription',
    {
      title: 'Update webhook subscription',
      description:
        'Update subscription active state, label, url, events, or secret.',
      inputSchema: {
        id: z.string(),
        active: z.boolean().optional(),
        label: z.string().optional(),
        url: z.string().url().optional(),
        events: z.array(z.string()).optional(),
        secret: z.string().optional(),
      },
    },
    async ({ id, ...body }) =>
      runTool(() => client.updateWebhookSubscription(id, body))
  );

  server.registerTool(
    'delete_webhook_subscription',
    {
      title: 'Delete webhook subscription',
      description:
        'Permanently delete a webhook subscription and its deliveries. Requires confirm=true.',
      inputSchema: {
        id: z.string(),
        confirm: z.boolean().optional().describe('Must be true to delete'),
      },
    },
    async ({ id, confirm }) =>
      runTool(async () => {
        requireConfirm(confirm, `delete webhook subscription ${id}`);
        return client.deleteWebhookSubscription(id);
      })
  );
}

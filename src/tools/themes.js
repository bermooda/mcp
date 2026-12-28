import { z } from 'zod';

import { OVERWRITES, READ_ONLY } from '../lib/annotations.js';
import { runTool } from '../lib/result.js';

/**
 * @param {import('@modelcontextprotocol/sdk/server/mcp.js').McpServer} server
 * @param {import('../client.js').AdminClient} client
 */
export function registerThemeTools(server, client) {
  server.registerTool(
    'list_themes',
    {
      title: 'List themes',
      annotations: READ_ONLY,
      description:
        'List registered themes, active theme id/manifest, and active theme settings.',
      inputSchema: {},
    },
    async () => runTool(() => client.listThemes())
  );

  server.registerTool(
    'activate_theme',
    {
      title: 'Activate theme',
      annotations: OVERWRITES,
      description:
        'Activate a theme by id and/or save settings for the active theme.',
      inputSchema: {
        themeId: z
          .string()
          .optional()
          .describe('Theme id to activate (e.g. @bermooda/theme-default)'),
        settings: z
          .record(z.unknown())
          .optional()
          .describe('Settings values for the active theme'),
      },
    },
    async ({ themeId, settings }) =>
      runTool(async () => {
        if (!themeId && !settings) {
          throw new Error('Provide themeId and/or settings');
        }
        /** @type {Record<string, unknown>} */
        const body = {};
        if (themeId) body.themeId = themeId;
        if (settings) body.settings = settings;
        return client.updateThemes(body);
      })
  );
}

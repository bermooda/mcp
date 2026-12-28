import { z } from 'zod';

import { CREATES } from '../lib/annotations.js';
import { requireConfirm, runTool } from '../lib/result.js';

/**
 * @param {import('@modelcontextprotocol/sdk/server/mcp.js').McpServer} server
 * @param {import('../client.js').AdminClient} client
 */
export function registerMediaTools(server, client) {
  server.registerTool(
    'upload_media',
    {
      title: 'Upload media',
      annotations: CREATES,
      description:
        'Upload a file to shop media storage via multipart POST. Requires confirm=true.',
      inputSchema: {
        base64: z.string().describe('Base64-encoded file bytes'),
        filename: z.string().describe('Original filename'),
        mimeType: z.string().describe('MIME type, e.g. image/png'),
        confirm: z.boolean().optional().describe('Must be true to upload'),
      },
    },
    async ({ base64, filename, mimeType, confirm }) =>
      runTool(async () => {
        if (!base64.trim()) {
          throw new Error('base64 must be non-empty');
        }
        if (!filename.trim()) {
          throw new Error('filename must be non-empty');
        }
        if (!mimeType.trim()) {
          throw new Error('mimeType must be non-empty');
        }
        requireConfirm(confirm, `upload media ${filename}`);
        return client.uploadMedia({ base64, filename, mimeType });
      })
  );
}

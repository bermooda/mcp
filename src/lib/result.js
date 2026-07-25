/**
 * MCP tool result helpers.
 */

import { AdminApiError } from '../client.js';

/**
 * @param {unknown} data
 * @returns {{ content: Array<{ type: 'text', text: string }> }}
 */
export function ok(data) {
  return {
    content: [
      {
        type: 'text',
        text: typeof data === 'string' ? data : JSON.stringify(data, null, 2),
      },
    ],
  };
}

/**
 * @param {unknown} err
 * @returns {{ content: Array<{ type: 'text', text: string }>, isError: true }}
 */
export function fail(err) {
  let text;
  if (err instanceof AdminApiError) {
    text = JSON.stringify(
      {
        error: err.message,
        status: err.status,
        body: err.body,
      },
      null,
      2
    );
  } else if (err instanceof Error) {
    text = err.message;
  } else {
    text = String(err);
  }

  return {
    content: [{ type: 'text', text }],
    isError: true,
  };
}

/**
 * @param {() => Promise<unknown>} fn
 */
export async function runTool(fn) {
  try {
    return ok(await fn());
  } catch (err) {
    return fail(err);
  }
}

/**
 * Require confirm:true for destructive tools.
 *
 * @param {boolean|undefined} confirm
 * @param {string} action
 */
export function requireConfirm(confirm, action) {
  if (confirm !== true) {
    throw new Error(
      `Refusing ${action}: pass confirm=true to proceed (destructive operation)`
    );
  }
}

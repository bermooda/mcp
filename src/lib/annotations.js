/**
 * MCP tool annotations: hints clients use to decide what to ask the user
 * about. They are hints only; destructive tools still require `confirm=true`.
 *
 * `openWorldHint: false`: the tool only talks to the configured shop.
 */

/** @typedef {import('@modelcontextprotocol/sdk/types.js').ToolAnnotations} ToolAnnotations */

/** Reads data. @type {ToolAnnotations} */
export const READ_ONLY = { readOnlyHint: true, openWorldHint: false };

/** Only adds data. @type {ToolAnnotations} */
export const CREATES = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: false,
  openWorldHint: false,
};

/** Replaces or removes data, or can. @type {ToolAnnotations} */
export const DESTRUCTIVE = {
  readOnlyHint: false,
  destructiveHint: true,
  idempotentHint: false,
  openWorldHint: false,
};

/** Replaces data; repeating the call changes nothing more. @type {ToolAnnotations} */
export const OVERWRITES = { ...DESTRUCTIVE, idempotentHint: true };

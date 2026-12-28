/**
 * Settings of the Streamable HTTP server (listen address, access token).
 */

import { isIPv4 } from 'node:net';

export const DEFAULT_HOST = '127.0.0.1';
export const DEFAULT_PORT = 8787;
export const MIN_TOKEN_LENGTH = 16;

/** `Host` header names of this machine (IPv6 in brackets, as in URLs). */
const LOOPBACK_HOSTNAMES = ['localhost', '127.0.0.1', '[::1]'];

/**
 * @typedef {object} HttpConfig
 * @property {string} host Address to listen on
 * @property {number} port Port to listen on (0 picks a free one)
 * @property {string | null} token Bearer token clients must send, or null
 * @property {string[] | null} allowedHostnames Accepted `Host`/`Origin` names,
 *   or null when any is accepted (then a token is always required)
 */

/**
 * Whether an address or hostname only accepts connections from this machine.
 *
 * @param {string} host
 */
export function isLoopbackHost(host) {
  const name = host.toLowerCase();
  return (
    name === 'localhost' ||
    name === '::1' ||
    (isIPv4(name) && name.startsWith('127.'))
  );
}

/** @param {string} host */
function stripBrackets(host) {
  return host.replace(/^\[(.*)\]$/, '$1');
}

/** @param {string} host */
function toUrlHostname(host) {
  const bare = stripBrackets(host);
  const name = bare.includes(':') ? `[${bare}]` : bare;
  try {
    return new URL(`http://${name}`).hostname;
  } catch {
    throw new Error(
      `BERMOODA_MCP_ALLOWED_HOSTS and HOST take hostnames without scheme or port, got: ${host}`
    );
  }
}

/** @param {string | undefined} raw */
function parsePort(raw) {
  const value = (raw ?? '').trim();
  if (!value) return DEFAULT_PORT;
  const port = Number(value);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`PORT must be a port number, got: ${value}`);
  }
  return port;
}

/**
 * This process holds an Admin API key, so whoever can call it can administer
 * the shop. Without a token it only serves this machine.
 *
 * @param {NodeJS.ProcessEnv} [env]
 * @returns {HttpConfig}
 */
export function loadHttpConfig(env = process.env) {
  const host = stripBrackets((env.HOST ?? '').trim() || DEFAULT_HOST);
  const port = parsePort(env.PORT);
  const token = (env.BERMOODA_MCP_TOKEN ?? '').trim() || null;
  const extraHostnames = (env.BERMOODA_MCP_ALLOWED_HOSTS ?? '')
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean)
    .map(toUrlHostname);

  if (token && !/^[\x21-\x7e]+$/.test(token)) {
    throw new Error(
      'BERMOODA_MCP_TOKEN must be printable ASCII without spaces'
    );
  }
  if (token && token.length < MIN_TOKEN_LENGTH) {
    throw new Error(
      `BERMOODA_MCP_TOKEN must have at least ${MIN_TOKEN_LENGTH} characters (try: openssl rand -hex 32)`
    );
  }

  const loopback = isLoopbackHost(host);
  const reachable =
    !loopback ||
    extraHostnames.some((name) => !isLoopbackHost(stripBrackets(name)));
  if (reachable && !token) {
    throw new Error(
      'BERMOODA_MCP_TOKEN is required when HOST or BERMOODA_MCP_ALLOWED_HOSTS lets other machines in. ' +
        'This server can administer the shop with its API key. Set a long random token (openssl rand -hex 32), ' +
        'or keep the default HOST=127.0.0.1.'
    );
  }

  let allowedHostnames = null;
  if (loopback || extraHostnames.length > 0) {
    allowedHostnames = [
      ...new Set([
        ...LOOPBACK_HOSTNAMES,
        ...(loopback ? [toUrlHostname(host)] : []),
        ...extraHostnames,
      ]),
    ];
  }

  return { host, port, token, allowedHostnames };
}

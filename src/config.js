/**
 * Load BERMOODA_URL + BERMOODA_API_KEY from env (and optional .env).
 */

import { config as loadDotenv } from 'dotenv';

/**
 * @typedef {object} BermoodaConfig
 * @property {string} baseUrl Shop origin without trailing slash (e.g. http://localhost:3000)
 * @property {string} apiKey  berm_… Admin API key
 */

/**
 * @param {NodeJS.ProcessEnv} [env]
 * @returns {BermoodaConfig}
 */
export function loadConfig(env = process.env) {
  loadDotenv({ quiet: true });

  const rawUrl = (env.BERMOODA_URL ?? '').trim();
  const apiKey = (env.BERMOODA_API_KEY ?? '').trim();

  if (!rawUrl) {
    throw new Error(
      'BERMOODA_URL is required (shop origin, e.g. http://localhost:3000)'
    );
  }
  if (!apiKey) {
    throw new Error('BERMOODA_API_KEY is required (berm_… Admin API key)');
  }
  if (!apiKey.startsWith('berm_')) {
    throw new Error('BERMOODA_API_KEY must start with berm_');
  }

  let baseUrl;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new Error('unsupported protocol');
    }
    baseUrl = parsed.origin;
  } catch {
    throw new Error(
      `BERMOODA_URL must be an absolute http(s) URL, got: ${rawUrl}`
    );
  }

  return { baseUrl, apiKey };
}

import { z } from 'zod';

import { DESTRUCTIVE } from '../lib/annotations.js';
import { requireConfirm, runTool } from '../lib/result.js';

const SETTINGS_SECTIONS = [
  'general',
  'currencies',
  'locales',
  'tax',
  'shipping',
  'seo',
  'addressValidation',
];

/**
 * @param {Record<string, unknown>} args
 */
function collectSettingsSections(args) {
  /** @type {Record<string, unknown>} */
  const sections = {};
  for (const key of SETTINGS_SECTIONS) {
    if (args[key] !== undefined) sections[key] = args[key];
  }
  return sections;
}

/**
 * @param {Record<string, unknown>} args
 */
function buildSetupPlan(args) {
  const settingsSections = collectSettingsSections(args);
  const categories = Array.isArray(args.categories) ? args.categories : [];
  const products = Array.isArray(args.products) ? args.products : [];
  const productsCsv =
    typeof args.productsCsv === 'string' && args.productsCsv.trim()
      ? args.productsCsv
      : null;
  const themeId =
    typeof args.themeId === 'string' && args.themeId.trim()
      ? args.themeId.trim()
      : null;

  return {
    settingsSections: Object.keys(settingsSections),
    settingsPatches: settingsSections,
    categoriesCount: categories.length,
    categories,
    productsCount: products.length,
    products,
    productsCsv: productsCsv
      ? { rows: productsCsv.trim().split(/\r?\n/).length }
      : null,
    themeId,
  };
}

/**
 * @param {import('../client.js').AdminClient} client
 * @param {ReturnType<typeof buildSetupPlan>} plan
 */
async function executeSetup(client, plan) {
  /** @type {Record<string, unknown>} */
  const summary = {
    settingsUpdated: [],
    categoriesCreated: [],
    productsCreated: [],
    importResult: null,
    theme: null,
  };

  for (const [section, patch] of Object.entries(plan.settingsPatches)) {
    await client.updateSettings({ [section]: patch });
    summary.settingsUpdated.push(section);
  }

  for (const category of plan.categories) {
    const result = await client.createCategory(category);
    summary.categoriesCreated.push(result?.category?.id ?? result);
  }

  for (const product of plan.products) {
    const result = await client.createProduct(product);
    summary.productsCreated.push(result?.product?.id ?? result);
  }

  if (plan.productsCsv) {
    summary.importResult = await client.importCsv({
      type: 'products',
      csv: plan.productsCsv,
    });
  }

  if (plan.themeId) {
    summary.theme = await client.updateThemes({ themeId: plan.themeId });
  }

  return {
    ok: true,
    summary,
  };
}

/**
 * @param {import('@modelcontextprotocol/sdk/server/mcp.js').McpServer} server
 * @param {import('../client.js').AdminClient} client
 */
export function registerSetupTools(server, client) {
  server.registerTool(
    'setup_shop',
    {
      title: 'Setup shop',
      annotations: DESTRUCTIVE,
      description:
        'Orchestrate initial shop configuration: settings sections, categories, products (or CSV import), and optional theme activation. dryRun=true previews the plan without API calls; otherwise confirm=true is required.',
      inputSchema: {
        general: z.record(z.unknown()).optional(),
        currencies: z.record(z.unknown()).optional(),
        locales: z.record(z.unknown()).optional(),
        tax: z.record(z.unknown()).optional(),
        shipping: z.record(z.unknown()).optional(),
        seo: z.record(z.unknown()).optional(),
        addressValidation: z.record(z.unknown()).optional(),
        categories: z
          .array(z.record(z.unknown()))
          .optional()
          .describe('Categories to create (title/name, slug, etc.)'),
        products: z
          .array(z.record(z.unknown()))
          .optional()
          .describe(
            'Products to create individually (each needs title and locale)'
          ),
        productsCsv: z
          .string()
          .optional()
          .describe('Raw CSV for bulk product import'),
        themeId: z
          .string()
          .optional()
          .describe('Theme id to activate after setup'),
        dryRun: z
          .boolean()
          .optional()
          .describe('If true, return plan only; no Admin API calls'),
        confirm: z
          .boolean()
          .optional()
          .describe('Required when dryRun is not true'),
      },
    },
    async (args) =>
      runTool(async () => {
        const plan = buildSetupPlan(args);
        const hasWork =
          plan.settingsSections.length > 0 ||
          plan.categoriesCount > 0 ||
          plan.productsCount > 0 ||
          plan.productsCsv !== null ||
          plan.themeId !== null;

        if (!hasWork) {
          throw new Error(
            'Provide at least one of: settings section, categories, products, productsCsv, or themeId'
          );
        }

        if (args.dryRun === true) {
          return {
            dryRun: true,
            plan,
            message: 'Local plan only; no Admin API calls made',
          };
        }

        requireConfirm(args.confirm, 'setup shop');
        return executeSetup(client, {
          ...plan,
          productsCsv:
            typeof args.productsCsv === 'string' ? args.productsCsv : null,
        });
      })
  );
}

import { z } from 'zod';

import { READ_ONLY } from '../lib/annotations.js';
import { runTool } from '../lib/result.js';

const reportQuerySchema = {
  startDate: z
    .string()
    .optional()
    .describe('Inclusive start date YYYY-MM-DD (default: 30 days ago)'),
  endDate: z
    .string()
    .optional()
    .describe('Inclusive end date YYYY-MM-DD (default: today)'),
  limit: z
    .number()
    .int()
    .positive()
    .max(100)
    .optional()
    .describe('Max rows for ranked lists (default 20, max 100)'),
  locale: z.string().optional().describe('Locale for category titles'),
};

/**
 * @param {import('@modelcontextprotocol/sdk/server/mcp.js').McpServer} server
 * @param {import('../client.js').AdminClient} client
 */
export function registerReportingTools(server, client) {
  server.registerTool(
    'get_overview_kpis',
    {
      title: 'Get overview KPIs',
      annotations: READ_ONLY,
      description:
        'Sales overview for a date range: revenue, paid orders, AOV, refunds, checkout conversion.',
      inputSchema: reportQuerySchema,
    },
    async (args) => runTool(() => client.getOverviewKpis(args))
  );

  server.registerTool(
    'get_sales_over_time',
    {
      title: 'Get sales over time',
      annotations: READ_ONLY,
      description:
        'Daily sales buckets (orders, revenue, tax, discounts) for a date range.',
      inputSchema: {
        startDate: reportQuerySchema.startDate,
        endDate: reportQuerySchema.endDate,
      },
    },
    async (args) => runTool(() => client.getSalesOverTime(args))
  );

  server.registerTool(
    'get_top_products',
    {
      title: 'Get top products',
      annotations: READ_ONLY,
      description: 'Top products by paid revenue in a date range.',
      inputSchema: reportQuerySchema,
    },
    async (args) => runTool(() => client.getTopProducts(args))
  );

  server.registerTool(
    'get_sales_by_category',
    {
      title: 'Get sales by category',
      annotations: READ_ONLY,
      description:
        'Paid revenue rolled up by product category for a date range.',
      inputSchema: reportQuerySchema,
    },
    async (args) => runTool(() => client.getSalesByCategory(args))
  );

  server.registerTool(
    'get_ops_metrics',
    {
      title: 'Get ops metrics',
      annotations: READ_ONLY,
      description:
        'Abandoned checkouts and recent orders (date-ranged) plus current low-stock snapshot.',
      inputSchema: {
        startDate: reportQuerySchema.startDate,
        endDate: reportQuerySchema.endDate,
        limit: reportQuerySchema.limit,
      },
    },
    async (args) => runTool(() => client.getOpsMetrics(args))
  );

  server.registerTool(
    'get_dashboard_report',
    {
      title: 'Get dashboard report',
      annotations: READ_ONLY,
      description:
        'Full analytics payload: overview, sales over time, top products, sales by category, and ops metrics.',
      inputSchema: reportQuerySchema,
    },
    async (args) => runTool(() => client.getDashboardReport(args))
  );

  server.registerTool(
    'get_customer_metrics',
    {
      title: 'Get customer metrics',
      annotations: READ_ONLY,
      description:
        'New/returning customers, paid order split, and top customers by revenue for a date range.',
      inputSchema: reportQuerySchema,
    },
    async (args) => runTool(() => client.getCustomerMetrics(args))
  );

  server.registerTool(
    'get_inventory_metrics',
    {
      title: 'Get inventory metrics',
      annotations: READ_ONLY,
      description:
        'Snapshot low/out-of-stock lists, stock value, and per-location units (not date-ranged).',
      inputSchema: {
        limit: reportQuerySchema.limit,
        locale: reportQuerySchema.locale,
        currency: z.string().optional(),
        threshold: z.number().int().positive().optional(),
      },
    },
    async (args) => runTool(() => client.getInventoryMetrics(args))
  );

  server.registerTool(
    'get_export_metrics',
    {
      title: 'Get export metrics',
      annotations: READ_ONLY,
      description:
        'Scheduled export counts, recent runs (no CSV), and failure rate for a date range.',
      inputSchema: {
        startDate: reportQuerySchema.startDate,
        endDate: reportQuerySchema.endDate,
        limit: reportQuerySchema.limit,
      },
    },
    async (args) => runTool(() => client.getExportMetrics(args))
  );
}

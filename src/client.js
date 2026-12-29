/**
 * Thin HTTP client for bermooda Admin API (`/api/admin/v1`).
 */

/**
 * @typedef {import('./config.js').BermoodaConfig} BermoodaConfig
 */

export class AdminApiError extends Error {
  /**
   * @param {number} status
   * @param {string} message
   * @param {unknown} [body]
   */
  constructor(status, message, body) {
    super(message);
    this.name = 'AdminApiError';
    this.status = status;
    this.body = body;
  }
}

/** How long to wait for an ordinary call, and for uploads and imports. */
const REQUEST_TIMEOUT_MS = 30_000;
const LONG_REQUEST_TIMEOUT_MS = 5 * 60_000;

export class AdminClient {
  /**
   * @param {BermoodaConfig} config
   * @param {{ fetch?: typeof fetch, timeoutMs?: number, longTimeoutMs?: number }} [options]
   */
  constructor(config, options = {}) {
    this.baseUrl = config.baseUrl.replace(/\/$/, '');
    this.apiKey = config.apiKey;
    this.fetchFn = options.fetch ?? globalThis.fetch.bind(globalThis);
    this.timeoutMs = options.timeoutMs ?? REQUEST_TIMEOUT_MS;
    this.longTimeoutMs = options.longTimeoutMs ?? LONG_REQUEST_TIMEOUT_MS;
  }

  /**
   * @param {string} path Absolute path under the shop origin, e.g. `/api/admin/v1/products`
   * @param {{ method?: string, query?: Record<string, string|number|boolean|undefined|null>, body?: unknown, headers?: Record<string, string>, timeoutMs?: number }} [opts]
   */
  async request(path, opts = {}) {
    const method = opts.method ?? 'GET';
    const url = new URL(path, `${this.baseUrl}/`);
    if (opts.query) {
      for (const [key, value] of Object.entries(opts.query)) {
        if (value === undefined || value === null || value === '') continue;
        url.searchParams.set(key, String(value));
      }
    }

    /** @type {Record<string, string>} */
    const headers = {
      Authorization: `Bearer ${this.apiKey}`,
      Accept: 'application/json',
      ...(opts.headers ?? {}),
    };

    /** @type {RequestInit} */
    const init = { method, headers };
    if (opts.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(opts.body);
    }

    return this.send(url, init, opts.timeoutMs ?? this.timeoutMs);
  }

  /**
   * Fetch, read and parse a response. Throws `AdminApiError` for error
   * statuses, and an `Error` that names the call when there is no answer.
   *
   * @param {URL} url
   * @param {RequestInit} init
   * @param {number} timeoutMs Covers the whole call, reading the body included
   */
  async send(url, init, timeoutMs) {
    const call = `Admin API ${init.method} ${url.pathname}`;
    let res;
    let text;
    try {
      res = await this.fetchFn(url, {
        ...init,
        signal: AbortSignal.timeout(timeoutMs),
      });
      text = await res.text();
    } catch (err) {
      throw this.connectionError(call, init.method, timeoutMs, err);
    }

    let data = null;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = text;
      }
    }

    if (!res.ok) {
      const message =
        (data &&
          typeof data === 'object' &&
          'error' in data &&
          typeof data.error === 'string' &&
          data.error) ||
        `${call} failed (${res.status})`;
      throw new AdminApiError(res.status, message, data);
    }

    return data;
  }

  /**
   * @param {string} call
   * @param {string | undefined} method
   * @param {number} timeoutMs
   * @param {any} err
   */
  connectionError(call, method, timeoutMs, err) {
    const reason =
      err?.name === 'TimeoutError'
        ? `no answer within ${timeoutMs / 1000} s`
        : // `fetch` hides the reason ("fetch failed") in `cause`.
          String(err?.cause?.code ?? err?.cause?.message ?? err?.message ?? err)
            // Header errors quote the value they refuse.
            .replaceAll(this.apiKey, '[redacted]');
    const hint =
      method === 'GET'
        ? ''
        : '. The change may still have been made: check before retrying';
    return new Error(`${call} at ${this.baseUrl} failed: ${reason}${hint}`, {
      cause: err,
    });
  }

  // --- Auth / connection -------------------------------------------------

  async getSetupStatus() {
    return this.request('/api/admin/v1/setup');
  }

  async ping() {
    const settings = await this.getSettings();
    return {
      ok: true,
      baseUrl: this.baseUrl,
      settings: settings?.settings ?? settings,
    };
  }

  // --- Settings ----------------------------------------------------------

  async getSettings() {
    return this.request('/api/admin/v1/settings');
  }

  /**
   * @param {Record<string, unknown>} patch One settings section per request
   */
  async updateSettings(patch) {
    return this.request('/api/admin/v1/settings', {
      method: 'PATCH',
      body: patch,
    });
  }

  // --- Products ----------------------------------------------------------

  /**
   * @param {{ page?: number, limit?: number, locale?: string, currency?: string, categoryId?: string, published?: boolean }} [query]
   */
  async listProducts(query = {}) {
    return this.request('/api/admin/v1/products', { query });
  }

  /**
   * @param {string} id
   * @param {{ locale?: string, currency?: string }} [query]
   */
  async getProduct(id, query = {}) {
    return this.request(`/api/admin/v1/products/${encodeURIComponent(id)}`, {
      query,
    });
  }

  /**
   * @param {Record<string, unknown>} body
   */
  async createProduct(body) {
    return this.request('/api/admin/v1/products', {
      method: 'POST',
      body,
    });
  }

  /**
   * @param {string} id
   * @param {Record<string, unknown>} body
   */
  async updateProduct(id, body) {
    return this.request(`/api/admin/v1/products/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body,
    });
  }

  /**
   * @param {string} id
   */
  async deleteProduct(id) {
    return this.request(`/api/admin/v1/products/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  }

  // --- Categories --------------------------------------------------------

  /**
   * @param {{ locale?: string }} [query]
   */
  async listCategories(query = {}) {
    return this.request('/api/admin/v1/categories', { query });
  }

  /**
   * @param {string} id
   * @param {{ locale?: string }} [query]
   */
  async getCategory(id, query = {}) {
    return this.request(`/api/admin/v1/categories/${encodeURIComponent(id)}`, {
      query,
    });
  }

  /**
   * @param {Record<string, unknown>} body
   */
  async createCategory(body) {
    return this.request('/api/admin/v1/categories', {
      method: 'POST',
      body,
    });
  }

  /**
   * @param {string} id
   * @param {Record<string, unknown>} body
   */
  async updateCategory(id, body) {
    return this.request(`/api/admin/v1/categories/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body,
    });
  }

  /**
   * @param {string} id
   */
  async deleteCategory(id) {
    return this.request(`/api/admin/v1/categories/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  }

  // --- Orders ------------------------------------------------------------

  /**
   * @param {{ page?: number, limit?: number, status?: string, customerId?: string }} [query]
   */
  async listOrders(query = {}) {
    return this.request('/api/admin/v1/orders', { query });
  }

  /**
   * @param {string} id
   */
  async getOrder(id) {
    return this.request(`/api/admin/v1/orders/${encodeURIComponent(id)}`);
  }

  /**
   * @param {string} id
   * @param {string} status
   */
  async updateOrderStatus(id, status) {
    return this.request(`/api/admin/v1/orders/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: { status },
    });
  }

  // --- Imports -----------------------------------------------------------

  /**
   * @param {{ type: string, csv: string }} body
   */
  async importCsv(body) {
    return this.request('/api/admin/v1/imports', {
      method: 'POST',
      body,
      timeoutMs: this.longTimeoutMs,
    });
  }

  // --- Themes ----------------------------------------------------------

  async listThemes() {
    return this.request('/api/admin/v1/themes');
  }

  /**
   * @param {Record<string, unknown>} body
   */
  async updateThemes(body) {
    return this.request('/api/admin/v1/themes', {
      method: 'PATCH',
      body,
    });
  }

  // --- Plugins ---------------------------------------------------------

  async listPlugins() {
    return this.request('/api/admin/v1/plugins');
  }

  /**
   * @param {Record<string, unknown>} body
   */
  async updatePlugins(body) {
    return this.request('/api/admin/v1/plugins', {
      method: 'PATCH',
      body,
    });
  }

  // --- Webhooks --------------------------------------------------------

  /**
   * @param {{ page?: number, limit?: number }} [query]
   */
  async listWebhookSubscriptions(query = {}) {
    return this.request('/api/admin/v1/webhook-subscriptions', { query });
  }

  /**
   * @param {string} id
   */
  async getWebhookSubscription(id) {
    return this.request(
      `/api/admin/v1/webhook-subscriptions/${encodeURIComponent(id)}`
    );
  }

  /**
   * @param {Record<string, unknown>} body
   */
  async createWebhookSubscription(body) {
    return this.request('/api/admin/v1/webhook-subscriptions', {
      method: 'POST',
      body,
    });
  }

  /**
   * @param {string} id
   * @param {Record<string, unknown>} body
   */
  async updateWebhookSubscription(id, body) {
    return this.request(
      `/api/admin/v1/webhook-subscriptions/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body,
      }
    );
  }

  /**
   * @param {string} id
   */
  async deleteWebhookSubscription(id) {
    return this.request(
      `/api/admin/v1/webhook-subscriptions/${encodeURIComponent(id)}`,
      {
        method: 'DELETE',
      }
    );
  }

  // --- Media -----------------------------------------------------------

  /**
   * Upload a file via multipart POST (field name `file`).
   *
   * @param {{ base64: string, filename: string, mimeType: string }} params
   */
  async uploadMedia({ base64, filename, mimeType }) {
    const url = new URL('/api/admin/v1/media', `${this.baseUrl}/`);
    const bytes = Buffer.from(base64, 'base64');
    const formData = new FormData();
    formData.append('file', new Blob([bytes], { type: mimeType }), filename);

    return this.send(
      url,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          Accept: 'application/json',
        },
        body: formData,
      },
      this.longTimeoutMs
    );
  }

  // --- Inventory -------------------------------------------------------

  async listInventoryLocations() {
    return this.request('/api/admin/v1/inventory/locations');
  }

  /**
   * @param {{ variantId: string, locationId: string, quantity: number }} params
   */
  async setInventoryLevel({ variantId, locationId, quantity }) {
    return this.request('/api/admin/v1/inventory/levels', {
      method: 'PUT',
      body: { variantId, locationId, quantity },
    });
  }

  // --- Reports ---------------------------------------------------------

  /** @param {Record<string, string | number | boolean | undefined>} [query] */
  async getOverviewKpis(query = {}) {
    return this.request('/api/admin/v1/reports/overview', { query });
  }

  /** @param {Record<string, string | number | boolean | undefined>} [query] */
  async getSalesOverTime(query = {}) {
    return this.request('/api/admin/v1/reports/sales-over-time', { query });
  }

  /** @param {Record<string, string | number | boolean | undefined>} [query] */
  async getTopProducts(query = {}) {
    return this.request('/api/admin/v1/reports/sales-by-product', { query });
  }

  /** @param {Record<string, string | number | boolean | undefined>} [query] */
  async getSalesByCategory(query = {}) {
    return this.request('/api/admin/v1/reports/sales-by-category', { query });
  }

  /** @param {Record<string, string | number | boolean | undefined>} [query] */
  async getOpsMetrics(query = {}) {
    return this.request('/api/admin/v1/reports/ops', { query });
  }

  /** @param {Record<string, string | number | boolean | undefined>} [query] */
  async getDashboardReport(query = {}) {
    return this.request('/api/admin/v1/reports/dashboard', { query });
  }

  /** @param {Record<string, string | number | boolean | undefined>} [query] */
  async getCustomerMetrics(query = {}) {
    return this.request('/api/admin/v1/reports/customers', { query });
  }

  /** @param {Record<string, string | number | boolean | undefined>} [query] */
  async getInventoryMetrics(query = {}) {
    return this.request('/api/admin/v1/reports/inventory', { query });
  }

  /** @param {Record<string, string | number | boolean | undefined>} [query] */
  async getExportMetrics(query = {}) {
    return this.request('/api/admin/v1/reports/exports', { query });
  }
}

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

export class AdminClient {
  /**
   * @param {BermoodaConfig} config
   * @param {{ fetch?: typeof fetch }} [options]
   */
  constructor(config, options = {}) {
    this.baseUrl = config.baseUrl.replace(/\/$/, '');
    this.apiKey = config.apiKey;
    this.fetchFn = options.fetch ?? globalThis.fetch.bind(globalThis);
  }

  /**
   * @param {string} path Absolute path under the shop origin, e.g. `/api/admin/v1/products`
   * @param {{ method?: string, query?: Record<string, string|number|boolean|undefined|null>, body?: unknown, headers?: Record<string, string> }} [opts]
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

    const res = await this.fetchFn(url, init);
    const text = await res.text();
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
        `Admin API ${method} ${url.pathname} failed (${res.status})`;
      throw new AdminApiError(res.status, message, data);
    }

    return data;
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
    });
  }
}

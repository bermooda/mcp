# bermooda-mcp

MCP server for [bermooda](https://github.com/bermooda/bermooda) shops. Thin stdio facade over the Admin REST API (`/api/admin/v1`) for Cursor, Claude Desktop, and other MCP clients.

**Package:** `bermooda-mcp`  
**Phase:** B — MCP MVP ([agent-integration.md](https://github.com/bermooda/bermooda/blob/main/docs/agent-integration.md))

## Requirements

- Node.js ≥ 22.22.0
- A running bermooda shop + Admin API key (`berm_…`)

## Configure

| Variable            | Description                                      |
| ------------------- | ------------------------------------------------ |
| `BERMOODA_URL`      | Shop origin, e.g. `http://localhost:5173`        |
| `BERMOODA_API_KEY`  | Admin-scoped API key (`berm_…`)                  |

Keys come from CLI/seed bootstrap or Admin UI (see bermooda `docs/api.md`).

## Cursor

Add to Cursor MCP settings (or project `.cursor/mcp.json`):

```json
{
  "mcpServers": {
    "bermooda": {
      "command": "npx",
      "args": ["-y", "bermooda-mcp"],
      "env": {
        "BERMOODA_URL": "http://localhost:5173",
        "BERMOODA_API_KEY": "berm_REPLACE_ME"
      }
    }
  }
}
```

Local checkout (no publish):

```json
{
  "mcpServers": {
    "bermooda": {
      "command": "node",
      "args": ["/ABSOLUTE/PATH/TO/bermooda-mcp/src/index.js"],
      "env": {
        "BERMOODA_URL": "http://localhost:5173",
        "BERMOODA_API_KEY": "berm_REPLACE_ME"
      }
    }
  }
}
```

See [examples/cursor.mcp.json](./examples/cursor.mcp.json) and [examples/cursor.mcp.local.json](./examples/cursor.mcp.local.json).

## Claude Desktop

Merge [examples/claude_desktop_config.json](./examples/claude_desktop_config.json) into Claude Desktop’s `claude_desktop_config.json` (same `command` / `env` shape as Cursor).

## Tools

| Tool                   | Purpose                                              |
| ---------------------- | ---------------------------------------------------- |
| `ping`                 | Verify URL + API key (loads settings)                |
| `get_setup_status`     | Bootstrap status (`/setup`)                          |
| `get_settings`         | Full settings snapshot                               |
| `update_settings`      | PATCH one settings section                           |
| `list_products`        | Paginated product list                               |
| `get_product`          | Product by id                                        |
| `upsert_product`       | Create (no id) or update (with id)                   |
| `delete_product`       | Delete product (`confirm=true`)                      |
| `list_categories`      | Category tree                                        |
| `get_category`         | Category by id                                       |
| `create_category`      | Create category                                      |
| `update_category`      | Update category                                      |
| `delete_category`      | Recursive delete (`confirm=true`)                    |
| `list_orders`          | Paginated orders                                     |
| `get_order`            | Order detail                                         |
| `update_order_status`  | Set status (`cancelled`/`refunded` need confirm)     |
| `import_products_csv`  | CSV import (`confirm=true`; optional local `dryRun`) |

## Resources

| URI                         | Description                          |
| --------------------------- | ------------------------------------ |
| `bermooda://settings`       | Settings snapshot                    |
| `bermooda://catalog/summary`| First product page + category tree   |

## Develop

```bash
npm install
npm test
npm start   # stdio server; needs env vars
```

Inspector:

```bash
npx @modelcontextprotocol/inspector node ./src/index.js
```

## Architecture

```
Cursor / Claude  --stdio-->  bermooda-mcp  --HTTP Bearer-->  /api/admin/v1
```

No Prisma or shop DB access from this process. Domain logic stays in the bermooda app.

## License

MIT

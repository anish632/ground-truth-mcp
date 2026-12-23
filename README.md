# Ground Truth MCP

See what competitors charge, and know when it changes. Ground Truth reads public pricing pages, puts them in one table, and checks them again on a schedule. Use it in the browser or as a remote MCP server for Claude, Cursor, VS Code, and other agents.

- **[Compare pricing pages](https://ground-truth-mcp.anishdasmail.workers.dev/compare?utm_source=github):** paste two to five and get one shareable table. No signup.
- **[Watch pages for changes](https://ground-truth-mcp.anishdasmail.workers.dev/watch?utm_source=github):** three daily or weekly monitors free, with no card or signup form.
- **[Connect an agent](https://ground-truth-mcp.anishdasmail.workers.dev/connect?utm_source=github):** setup steps for each client.

Finished comparisons: [project management](https://ground-truth-mcp.anishdasmail.workers.dev/compare/project-management?utm_source=github), [help desk](https://ground-truth-mcp.anishdasmail.workers.dev/compare/help-desk?utm_source=github), [email APIs](https://ground-truth-mcp.anishdasmail.workers.dev/compare/email-api?utm_source=github), [managed databases](https://ground-truth-mcp.anishdasmail.workers.dev/compare/managed-database?utm_source=github).

## Connect an agent

Claude Code:

```bash
claude mcp add --transport http ground-truth https://ground-truth-mcp.anishdasmail.workers.dev/mcp
```

Claude on web and desktop: open **Settings > Connectors > Add custom connector** and paste `https://ground-truth-mcp.anishdasmail.workers.dev/mcp`. Remote servers don't work through `claude_desktop_config.json`.

Cursor, in `.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "ground-truth": { "url": "https://ground-truth-mcp.anishdasmail.workers.dev/mcp" }
  }
}
```

VS Code, in `.vscode/mcp.json`:

```json
{
  "servers": {
    "ground-truth": { "type": "http", "url": "https://ground-truth-mcp.anishdasmail.workers.dev/mcp" }
  }
}
```

Then ask:

> Use Ground Truth to read linear.app/pricing. Show me the prices and plans, then watch it daily for free.

## What it can and can't read

Ground Truth reads pages as the server sends them. It lists the prices it finds without matching each one to a plan, and the list can include add-ons and usage rates. It can't read prices that load only through JavaScript, sit behind a login, or belong to sites that refuse automated reading.

Changes are judged on visible prices, plan names, and free offers. Redesigns and script updates don't count.

## Main tools

- `preview_monitor`: read a pricing page, endpoint, package, public claim, or keyword watch now. No key.
- `create_monitor`: keep watching it. Without a key, this creates a free workspace for the session.
- `run_monitor_now`, `get_monitor_result`, `generate_change_report`, `create_share_link`: check again, see history, report, and share.
- `check_pricing`: prices and plan names on one page. Five free calls a month.
- `verify_claim`: check evidence URLs you supply for the keywords you supply. It doesn't search the web or judge meaning. Five free calls a month.
- `check_endpoint`, `inspect_security_headers`, `preflight_endpoint`: check a URL or API before relying on it. `PASS`, `WARN`, and `FAIL` describe what was observed, not whether a resource is safe.

Paid plans add `compare_pricing_pages`, `compare_competitors`, `estimate_market`, `test_hypothesis`, and `assess_compliance_posture`.

## Plans

| Plan | Price | Monitors | Schedule | Runs a month |
|---|---|---|---|---|
| Free | $0 | 3 | Daily or weekly | 100 actions |
| Monitor | $9/month | 10 | Up to hourly | 5,000 |
| Team | $29/month | 40 | Up to hourly | 25,000 |
| Scale | $99/month | 150 | Up to hourly | 100,000 |

Upgrading keeps the same key, monitors, and history. [Compare plans](https://ground-truth-mcp.anishdasmail.workers.dev/pricing?utm_source=github).

Send your key as `X-API-Key`. Clients that accept only a URL can use `https://ground-truth-mcp.anishdasmail.workers.dev/mcp?key=YOUR_KEY`; that URL contains your private key, so keep it out of shared configs.

When a call needs a key or more quota, the server returns an MCP tool error (`isError: true`) whose text gives the next step.

## Direct MCP workflow

The production endpoint is:

```text
https://ground-truth-mcp.anishdasmail.workers.dev/mcp
```

Initialize an MCP session, then call a tool. A direct `preflight_endpoint` call looks like:

```json
{
  "jsonrpc": "2.0",
  "method": "tools/call",
  "params": {
    "name": "preflight_endpoint",
    "arguments": { "url": "https://api.example.com/v1/users" }
  },
  "id": 1
}
```

See [API_USAGE.md](API_USAGE.md) for curl, JavaScript, paid-tool, and monitoring examples.

## Analytics and privacy

The `/stats` endpoint (send `Authorization: Bearer $ADMIN_TOKEN`; each view scans every analytics row, which counts against the Durable Objects free-tier read cap) makes rolling usage the headline metrics: unique users, repeat users, free watch-key creation, persistent monitor creation, first monitor runs, paid users, and conversion to a first paid call for the last 7 or 30 days. A repeat user is a client with tool usage on at least two separate UTC calendar days in the last 30 days.

Lifetime counters remain available for comparison, but traffic events are requests rather than people. Client identifiers are SHA-256 hashes of an API key or anonymous client source. Analytics store event metadata such as tool, tier, outcome, billing method, source, deployment, MCP client identifier, and server version; request payload contents are not stored in analytics.

Event writes are queued asynchronously so they do not add latency to MCP calls. A process interruption can therefore drop an individual non-billing event. Stripe completion can also arrive through either the success page or the webhook; both paths use a checkout key and are deduplicated, while `/stats` exposes raw counts and normalized funnel coverage when the sources differ.

## Development

```bash
npm install
npm run typecheck
npm test
npm run build
```

Production deployment uses Cloudflare Workers, account-sharded Durable Objects for persistent monitors and schedules, and KV-backed entitlements/billing. See [SETUP.md](SETUP.md) for deployment, Stripe, and webhook configuration.

Live service: <https://ground-truth-mcp.anishdasmail.workers.dev>

License: MIT

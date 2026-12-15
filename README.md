# Ground Truth MCP

Ground Truth gives B2B SaaS teams and their agents evidence-backed competitive change signals. Track competitor pricing, packaging, product pages, APIs, packages, and public claims before a stale assumption reaches a customer or roadmap.

Create [three persistent monitors free](https://ground-truth-mcp.anishdasmail.workers.dev/watch)—no card, signup form, demo, or sales call. Daily and weekly checks, evidence history, webhooks, and share links are included. Upgrade the same recovery key when you need hourly checks, more sources, or higher run volume.

## The workflow

```text
Agent discovers an external resource
        ↓
Ground Truth checks availability, response behavior, headers, or evidence
        ↓
PASS / WARN / FAIL plus structured evidence
        ↓
Agent proceeds, pauses for review, or stops
```

The product is a live evidence check, not a security guarantee or a replacement for authenticated testing.

## Quick start in the browser

Open the [watch dashboard](https://ground-truth-mcp.anishdasmail.workers.dev/watch), paste a competitor pricing or product URL, and create a monitor. Ground Truth captures the first baseline immediately and schedules the next check. The private recovery key stays in browser storage; copy it to restore the same workspace elsewhere or connect it to MCP.

## Quick start with an agent

Add the remote MCP server:

```json
{
  "mcpServers": {
    "ground-truth": {
      "url": "https://ground-truth-mcp.anishdasmail.workers.dev/mcp"
    }
  }
}
```

Then ask your agent:

> Use `preview_monitor` with `target_type=pricing_page` and `target_value=https://stripe.com/pricing`. Show the baseline and recommended schedule. If it is useful, tell me how to create a free persistent monitor before suggesting a paid plan.

Example result shape:

```json
{
  "status": "baseline_ready",
  "target_type": "pricing_page",
  "recommended_schedule": "daily",
  "persistence": "preview_only",
  "upgrade_tool": "create_monitor"
}
```

`PASS` means the observed checks succeeded. `WARN` means the agent should inspect uncertainty such as redirects, authentication, rate limits, HTTP, or missing headers. `FAIL` means the resource was unavailable or returned a response that should stop the workflow. These verdicts describe observed behavior; they do not prove that a resource is safe, trustworthy, or correct.

## Primary tools

- `create_monitor` — persist a source with a free watch key. Free workspaces include three daily or weekly monitors; paid workspaces add hourly schedules and higher limits.
- `preview_monitor` — capture a no-key baseline for a pricing page, endpoint, package, vendor claim, or keyword watch.
- `check_endpoint` — preflight an unfamiliar public URL/API and inspect status, content type, timing, redirects, auth, rate limits, and a short response sample.
- `inspect_security_headers` — inspect common HTTP security headers and identify missing or weak configuration signals.
- `preflight_endpoint` — run both checks and receive one combined verdict.
- `verify_claim` — check supplied evidence URLs for supplied keywords before repeating a claim. It does not perform open-ended search or semantic contradiction analysis.

Additional tools cover pricing, package markets, competitor comparisons, hypotheses, compliance signals, saved monitors, and change reports. Use them when the workflow needs those specific live sources; the preflight tools are the default starting point.

## Billing

Free browser workspaces include:

- 3 persistent active monitors
- Daily or weekly schedules
- Evidence history, change reports, webhook alerts, and read-only share links
- 100 monitor actions per calendar month
- A private `gt_free_...` recovery key created without a card or signup form

The no-key MCP path also includes:

- `preview_monitor`, `check_endpoint`, `inspect_security_headers`, and `preflight_endpoint`
- 100 requests per calendar month
- `check_pricing` and `verify_claim` each have a separate 5-call monthly free allowance
- `list_resources` is available for discovery

Calling `create_monitor` without a key creates a free watch key for that MCP session and returns it; later monitor tools in the session use it automatically.

When a call needs a key, payment, or more quota, the server returns an MCP tool error (`isError: true`) whose text gives the next step: the free watch key, the upgrade link, or how to attach a key. It does not return an HTTP 401/402/429, so the agent can show those steps to the user.

Self-serve paid plans start at **$9/month** for 10 active monitors and 5,000 evidence runs. The $29 Team plan includes 40 monitors and 25,000 runs; the $99 Scale plan includes 150 monitors and 100,000 runs. Every paid tier adds hourly checks and all paid research tools. Upgrading from the dashboard preserves the same key, monitors, and evidence. Send the key as `X-API-Key`. Clients that only accept a server URL can use `https://ground-truth-mcp.anishdasmail.workers.dev/mcp?key=YOUR_KEY` instead; the dashboard's **Copy MCP URL** button copies it. That URL contains your private key, so keep it out of shared configs.

Compatible agents can also use x402 per-call payments for paid tools. The separate xpay deployment is available for clients that need a proxy around pay-per-call access.

Pricing: <https://ground-truth-mcp.anishdasmail.workers.dev/pricing>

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

Production deployment uses Cloudflare Workers, account-sharded Durable Objects for persistent monitors and schedules, and KV-backed entitlements/billing. See [SETUP.md](SETUP.md) for deployment, Stripe, x402, and webhook configuration.

Live service: <https://ground-truth-mcp.anishdasmail.workers.dev>

License: MIT

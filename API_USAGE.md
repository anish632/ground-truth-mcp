# Ground Truth API Guide

**Preflight an unfamiliar API, URL, or claim before your agent trusts or acts on it.**

Ground Truth performs live, observable checks and returns evidence plus a `PASS`, `WARN`, or `FAIL` decision signal. It does not provide a security guarantee, authenticated test, or proof that a claim is true.

Start in the [watch dashboard](https://ground-truth-mcp.anishdasmail.workers.dev/watch) when a competitor source should stay trustworthy over time. It creates three persistent daily or weekly monitors free, captures the first baseline immediately, and stores a private recovery key in your browser. Use `preview_monitor` for a no-key MCP baseline, `preflight_endpoint` for one-time endpoint decisions, and `verify_claim` when you already have specific evidence URLs.

No-client browser path: <https://ground-truth-mcp.anishdasmail.workers.dev/watch>

---

## 60-Second Quickstart: Prove Monitoring Value First

The highest-value first success is the free `preview_monitor` tool. It does not need signup or an API key and does not persist the source.

1. Add Ground Truth to an MCP client that supports remote Streamable HTTP:

```json
{
  "mcpServers": {
    "ground-truth": {
      "url": "https://ground-truth-mcp.anishdasmail.workers.dev/mcp"
    }
  }
}
```

2. Restart or refresh the MCP client so it loads the server.
3. Paste this prompt:

> Use Ground Truth's `preview_monitor` tool with `target_type` set to `pricing_page` and `target_value` set to `https://stripe.com/pricing`. Show the baseline and recommended schedule. If useful, explain how to create a free persistent monitor before suggesting a paid plan.

Expected output shape:

```json
{
  "status": "baseline_ready",
  "target_type": "pricing_page",
  "recommended_schedule": "daily",
  "persistence": "preview_only",
  "upgrade_tool": "create_monitor"
}
```

`responseTimeMs` will vary. A first successful tool call means your MCP client is connected and Ground Truth is usable.

---

## What Ground Truth Verifies

Ground Truth helps agents verify:

- Endpoint availability and response behavior
- HTTP security-header configuration
- Redirect, authentication, and rate-limit signals
- Claims checked against supplied public evidence URLs
- Pricing, compliance, package, and market evidence when those specific tools are needed

If the answer depends on live public data, Ground Truth is designed to check it first.

---

## Access Modes

### Free

Free access includes a persistent browser/MCP watch workspace:

- 3 active monitors with daily, weekly, or manual schedules
- 100 monitor actions per calendar month
- Evidence history, change reports, webhook alerts, and read-only share links
- A `gt_free_...` recovery key created without a card or signup form

The no-key preflight path also includes:

- `check_endpoint`
- `inspect_security_headers`
- `preflight_endpoint`
- 100 requests per calendar month
- Tracked by Cloudflare client IP in production, or `X-Anonymous-Client-Id` for local/dev testing
- No API key required for free checks

### Paid self-serve

Paid billing upgrades the same `X-API-Key`, monitors, and evidence in place.

- Requires `X-API-Key` with active billing
- Default quota of 5,000 requests per calendar month
- Monthly usage tracked per API key and tool
- Includes every paid verification tool
- Includes monitor management tools and generated change reports

To upgrade, use the button in the [watch dashboard](https://ground-truth-mcp.anishdasmail.workers.dev/watch) so checkout preserves the same recovery key. Compatible paid agents may use x402 per-call payment instead; the xpay deployment is the proxy path for clients without native x402 support.

### Create a free persistent monitor over HTTP

Create a watch key once, store it privately, then use it for dashboard-style monitor actions:

```bash
WATCH_KEY="$(curl -s -X POST https://ground-truth-mcp.anishdasmail.workers.dev/api/watch/access \
  -H 'Content-Type: application/json' -d '{}' | jq -r .apiKey)"

curl -s -X POST https://ground-truth-mcp.anishdasmail.workers.dev/api/watch/action \
  -H 'Content-Type: application/json' \
  -H "X-API-Key: $WATCH_KEY" \
  -d '{"action":"create_monitor","arguments":{"name":"Competitor pricing","target_type":"pricing_page","target_value":"https://example.com/pricing","schedule":"daily"}}'
```

The same key works on `/mcp`. Free keys may use every monitor-management tool; `create_monitor` rejects `hourly` until the workspace is upgraded.

---

## Try This First

This call works without signup or an API key:

Copy-paste this first prompt:

> Use Ground Truth's `preflight_endpoint` tool with `url` set to `https://example.com`. Return `verdict`, `summary`, `evidence`, and `recommended_action`.

---

## API Examples

### Direct API with `curl`

Call the free `check_endpoint` tool with no API key:

```bash
SESSION_ID="$(curl -i -s -X POST https://ground-truth-mcp.anishdasmail.workers.dev/mcp \
  -H "Accept: application/json, text/event-stream" \
  -H "Content-Type: application/json" \
  -d '{
    "jsonrpc": "2.0",
    "method": "initialize",
    "params": {
      "protocolVersion": "2025-03-26",
      "capabilities": {},
      "clientInfo": {
        "name": "ground-truth-example",
        "version": "1.0.0"
      }
    },
    "id": 0
  }' | tr -d '\r' | awk '/^mcp-session-id:/ {print $2}')"

curl -X POST https://ground-truth-mcp.anishdasmail.workers.dev/mcp \
  -H "Accept: application/json, text/event-stream" \
  -H "Content-Type: application/json" \
  -H "Mcp-Session-Id: $SESSION_ID" \
  -d '{
    "jsonrpc": "2.0",
    "method": "tools/call",
    "params": {
      "name": "check_endpoint",
      "arguments": {
        "url": "https://example.com"
      }
    },
    "id": 1
  }'
```

### JavaScript `fetch`

Call the free `check_endpoint` tool from code:

```javascript
const initResponse = await fetch("https://ground-truth-mcp.anishdasmail.workers.dev/mcp", {
  method: "POST",
  headers: {
    "Accept": "application/json, text/event-stream",
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    jsonrpc: "2.0",
    method: "initialize",
    params: {
      protocolVersion: "2025-03-26",
      capabilities: {},
      clientInfo: {
        name: "ground-truth-example",
        version: "1.0.0",
      },
    },
    id: 0,
  }),
});

const sessionId = initResponse.headers.get("mcp-session-id");

if (!sessionId) {
  throw new Error("Missing mcp-session-id from initialize response");
}

const response = await fetch("https://ground-truth-mcp.anishdasmail.workers.dev/mcp", {
  method: "POST",
  headers: {
    "Accept": "application/json, text/event-stream",
    "Content-Type": "application/json",
    "Mcp-Session-Id": sessionId,
  },
  body: JSON.stringify({
    jsonrpc: "2.0",
    method: "tools/call",
    params: {
      name: "check_endpoint",
      arguments: {
        url: "https://example.com",
      },
    },
    id: 1,
  }),
});

const result = await response.json();
console.log(result);
```

### Free endpoint check

Validate an API endpoint with no API key:

```bash
curl -X POST https://ground-truth-mcp.anishdasmail.workers.dev/mcp \
  -H "Accept: application/json, text/event-stream" \
  -H "Content-Type: application/json" \
  -H "Mcp-Session-Id: $SESSION_ID" \
  -d '{
    "jsonrpc": "2.0",
    "method": "tools/call",
    "params": {
      "name": "check_endpoint",
      "arguments": {
        "url": "https://example.com"
      }
    },
    "id": 1
  }'
```

### Unpaid paid-tool request

Call a paid tool without `X-API-Key` to get the hosted server's paid-plan upgrade response:

```bash
curl -X POST https://ground-truth-mcp.anishdasmail.workers.dev/mcp \
  -H "Accept: application/json, text/event-stream" \
  -H "Content-Type: application/json" \
  -H "Mcp-Session-Id: $SESSION_ID" \
  -d '{
    "jsonrpc": "2.0",
    "method": "tools/call",
    "params": {
      "name": "estimate_market",
      "arguments": {
        "query": "edge orm",
        "registry": "npm"
      }
    },
    "id": 2
  }'
```

Expected behavior:

- HTTP status is `402`
- The response explains that the tool requires a paid subscription
- The response includes the checkout URL and paid-plan details

---

## Concrete Use Case: Grounded Source Lookup

Use Ground Truth when an agent needs to verify that a source or endpoint exists before using it in an answer, support reply, or citation-ready research context.

Example input:

```json
{
  "name": "check_endpoint",
  "arguments": {
    "url": "https://example.com"
  }
}
```

Example output shape:

```json
{
  "url": "https://example.com/",
  "accessible": true,
  "status": 200,
  "contentType": "text/html",
  "responseTimeMs": 120,
  "authRequired": false,
  "rateLimited": false,
  "sampleResponse": "<!doctype html><html..."
}
```

The result gives the agent source-backed context that the URL was reachable at call time plus a short response sample for grounding. It does not prove authenticated behavior, page correctness, or long-term availability.

---

## Limits and Access Rules

- Free access applies to `check_endpoint` and `inspect_security_headers`
- Free access is limited to 100 requests per calendar month
- Free usage is tracked by Cloudflare client IP in production, or `X-Anonymous-Client-Id` for local/dev testing
- Free requests over the monthly limit return `429`
- Paid tools require a valid team API key on the hosted server
- Missing or invalid team keys return `401` when you explicitly send `X-API-Key`
- Inactive team billing returns `402`
- Team usage over the monthly limit returns `429`
- The default team monthly quota is 5,000 tool requests per API key
- Unpaid paid-tool requests return a paid-plan upgrade response rather than a free-call result

For local testing, `X-Anonymous-Client-Id` is the easiest way to simulate separate anonymous clients.

---

## MCP Setup

Ground Truth can also be used through MCP clients like Claude Desktop and Cursor.

MCP means [Model Context Protocol](https://modelcontextprotocol.io), the standard many AI apps use to call external tools.

If you operate the separate xpay proxy deployment, register that proxy URL instead of the direct hosted MCP URL. Keep the direct hosted URL for the free first call and team-plan access.

The server also publishes a metadata card at:

`https://ground-truth-mcp.anishdasmail.workers.dev/.well-known/mcp/server-card.json`

### Claude Desktop

For the free first call, add to `~/Library/Application Support/Claude/claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "ground-truth": {
      "url": "https://ground-truth-mcp.anishdasmail.workers.dev/mcp"
    }
  }
}
```

### Cursor

For the free first call, add to `.cursor/mcp.json` or `~/.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "ground-truth": {
      "url": "https://ground-truth-mcp.anishdasmail.workers.dev/mcp"
    }
  }
}
```

Only add `X-API-Key` when you are using paid tools through the team plan.

---

## Example Workflows

### Verify a pricing claim

```json
{
  "name": "check_pricing",
  "arguments": {
    "url": "https://notion.so/pricing"
  }
}
```

### Compare vendor pricing pages

```json
{
  "name": "compare_pricing_pages",
  "arguments": {
    "pages": [
      { "name": "Vendor A", "url": "https://example.com/pricing" },
      { "name": "Vendor B", "url": "https://example.org/pricing" }
    ]
  }
}
```

### Scan a trust page

```json
{
  "name": "assess_compliance_posture",
  "arguments": {
    "url": "https://example.com/security"
  }
}
```

### Inspect public security headers

```json
{
  "name": "inspect_security_headers",
  "arguments": {
    "url": "https://example.com"
  }
}
```

### Check whether a competitor exists

```json
{
  "name": "estimate_market",
  "arguments": {
    "query": "edge orm",
    "registry": "npm"
  }
}
```

### Validate an API endpoint

```json
{
  "name": "check_endpoint",
  "arguments": {
    "url": "https://api.openai.com/v1/models"
  }
}
```

### Compare package popularity

```json
{
  "name": "compare_competitors",
  "arguments": {
    "packages": ["react", "vue"],
    "registry": "npm"
  }
}
```

### Test a market assumption

```json
{
  "name": "test_hypothesis",
  "arguments": {
    "hypothesis": "There are fewer than 50 MCP tools on npm",
    "tests": [
      {
        "description": "Count MCP-related npm packages",
        "type": "npm_count_below",
        "query": "mcp server",
        "threshold": 50
      }
    ]
  }
}
```

### Confirm whether a support policy applies

```json
{
  "name": "verify_claim",
  "arguments": {
    "claim": "AWS Business support includes 24/7 phone support",
    "evidence_urls": ["https://aws.amazon.com/premiumsupport/plans/"],
    "keywords": ["24/7", "phone", "business", "support"]
  }
}
```

---

## Tool Reference

### `check_endpoint` (Free)

Checks whether a URL or API endpoint exists and responds.

| Field | Type | Required | Description |
|---|---|---|---|
| `url` | string | Yes | The URL to probe |

Returns status, response time, content type, auth signal, rate-limit signal, and a sample response body.

---

### `estimate_market` (Paid)

Checks whether competitors or alternatives exist by searching npm or PyPI.

| Field | Type | Required | Description |
|---|---|---|---|
| `query` | string | Yes | Search query such as `edge orm` |
| `registry` | `npm` or `pypi` | No | Defaults to `npm` |

Returns total result count plus top matches with version and description data.

---

### `check_pricing` (Paid)

Extracts prices and plan signals from a live pricing page.

| Field | Type | Required | Description |
|---|---|---|---|
| `url` | string | Yes | The pricing page URL |

Returns prices found, plan names, free-option signals, free-trial signals, and cache status.

---

### `inspect_security_headers` (Free)

Checks common browser-facing security headers on a public URL.

| Field | Type | Required | Description |
|---|---|---|---|
| `url` | string | Yes | The URL to inspect |

Returns individual header presence, a summary score, and missing recommended headers.

---

### `compare_pricing_pages` (Paid)

Compares 2 to 5 pricing pages side by side.

| Field | Type | Required | Description |
|---|---|---|---|
| `pages` | array | Yes | Objects containing `name` and `url` |

Returns normalized pricing signals for each page plus an aggregate summary.

---

### `compare_competitors` (Paid)

Compares 2 to 10 packages side by side.

| Field | Type | Required | Description |
|---|---|---|---|
| `packages` | string[] | Yes | Package names to compare |
| `registry` | `npm` or `pypi` | No | Defaults to `npm` |

Returns version, description, license, publish dates, keywords, and found/not-found status.

---

### `verify_claim` (Paid)

Checks whether live sources support or contradict a claim.

| Field | Type | Required | Description |
|---|---|---|---|
| `claim` | string | Yes | The claim you want to verify |
| `evidence_urls` | string[] | Yes | One to ten URLs to check |
| `keywords` | string[] | Yes | Signals expected on supporting pages |

Returns per-source support data plus an overall verdict.

---

### `assess_compliance_posture` (Paid)

Scans a trust or security page for enterprise compliance signals.

| Field | Type | Required | Description |
|---|---|---|---|
| `url` | string | Yes | The trust, security, or compliance page URL |

Returns matched signals such as SOC 2, GDPR, HIPAA, SSO, SCIM, and DPA mentions.

---

### `test_hypothesis` (Paid)

Runs structured pass/fail checks against a market or product assumption.

| Field | Type | Required | Description |
|---|---|---|---|
| `hypothesis` | string | Yes | The assumption to test |
| `tests` | array | Yes | The tests to run |

Supported test types:

| Type | Fields | Meaning |
|---|---|---|
| `endpoint_exists` | `url` | Passes if the URL returns 2xx |
| `npm_count_above` | `query`, `threshold` | Passes if npm results are above the threshold |
| `npm_count_below` | `query`, `threshold` | Passes if npm results are below the threshold |
| `response_contains` | `url`, `substring` | Passes if the page response contains the substring |

---

## Authentication and Billing

### Team API-key mode

Team requests use the `X-API-Key` header.

```bash
-H "X-API-Key: gt_live_your_key_here"
```

API keys start with `gt_live_`.

By default, an active team key can make 5,000 tool requests per calendar month.

### Hosted paid-plan mode

Paid tools on the hosted server require `X-API-Key` with active billing.

- A valid key can call any paid tool
- Missing or invalid keys return a paid-plan upgrade response
- Successful paid responses include the normal tool output

Use [test-usage-enforcement.sh](./test-usage-enforcement.sh) to verify the hosted billing flow.

---

## Enforcement Checks

Use [test-usage-enforcement.sh](./test-usage-enforcement.sh) for lightweight request checks covering:

1. Free `check_endpoint` works
2. Unpaid paid-tool requests return MCP payment metadata
3. Invalid team API key is rejected
4. Inactive team subscription is rejected
5. Free quota exceeded returns `429`
6. Active team key can call all paid tools

---

## Troubleshooting

### Server not connecting

- Confirm your MCP client supports remote Streamable HTTP servers.
- Confirm the URL is exactly `https://ground-truth-mcp.anishdasmail.workers.dev/mcp`.
- Restart or refresh the MCP client after editing its config.
- Check metadata reachability with `curl -I https://ground-truth-mcp.anishdasmail.workers.dev/.well-known/mcp/server-card.json`.

### No tool calls appearing

- Use the copy-paste prompt above and name the tool: `check_endpoint`.
- Make sure Ground Truth is enabled in the client's tool list.
- Start with the free tool and no `X-API-Key`.
- If the model answers from memory, ask it to call `check_endpoint` explicitly.

### Missing environment variables

- Hosted free checks do not need environment variables or an API key.
- Local deployments need the `API_KEYS` KV binding for quota tracking.
- Team billing needs `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`.
- Production team billing should set `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`.

### Unsupported MCP client

- Use the direct MCP HTTP curl example above to confirm the server works.
- Use a client with remote Streamable HTTP support for the hosted server.
- If a directory requires stdio, use `npm run start:glama:stdio`.
- For pay-per-call workflows, use the separate xpay proxy deployment rather than the direct hosted server.

---

## Errors

| Status | Meaning | What to do |
|---|---|---|
| `402` | Paid tool called without active billing | Subscribe on `/pricing` or provide a valid team API key |
| `401` | Missing or invalid explicit team API key | Add a valid `X-API-Key` |
| `402` | Team billing inactive | Reactivate the subscription for the API key or get a new one at `/pricing` |
| `429` | Monthly quota exceeded | Wait for the next calendar month or use the other billing mode |
| `404` | Tool not found | Check the tool name spelling |

---

## Verdicts, analytics, and privacy

`check_endpoint` and `inspect_security_headers` preserve their existing fields and add:

- `verdict`: `PASS`, `WARN`, or `FAIL`
- `summary`: a short explanation based on observable response data
- `evidence`: structured observations used for the verdict
- `recommended_action`: `proceed`, `proceed_with_caution`, or `stop`

`preflight_endpoint` combines both checks. A redirect, authentication requirement, rate limit, non-HTTPS request, or weak/missing header set can produce `WARN`. A network failure or server/client error can produce `FAIL`. No verdict labels a resource malicious or guarantees that it is secure.

The `/stats` endpoint (requires `Authorization: Bearer $ADMIN_TOKEN`) reports rolling metrics first:

- unique MCP clients and unique tool users for 7 and 30 days
- repeat users for 30 days
- tool calls for 7 and 30 days
- paid users, paid calls, payment-required events, and first-paid-call conversion for 30 days
- usage by tool for 30 days

Repeat user means a hashed client identifier with tool usage on at least two separate UTC calendar days in the last 30 days. The conversion metric is a windowed share of unique tool users with at least one paid call; it is not a cohort retention calculation. Lifetime request counters remain available but do not represent unique people.

Analytics store event metadata only: timestamp, hashed client identifier, MCP client identifier when supplied, tool, tier, outcome, billing method, source, deployment, and server version. Request bodies, claims, URLs, and response payloads are not stored in analytics. API keys and client sources are hashed before analytics writes.

---

## Use Cases

### Support

- Verify a pricing claim before a customer sees it
- Monitor support, pricing, or policy pages that agents quote repeatedly
- Confirm whether a support policy applies before escalating
- Check whether an API endpoint is live before recommending it

### Product

- Test a market assumption before shipping a strategy doc
- Check whether a competitor exists before saying the category is open
- Compare package popularity before making a stack decision
- Compare pricing pages before repeating vendor positioning
- Generate a change report before updating docs, sales copy, or internal enablement

### Compliance

- Scan trust pages for SOC 2, GDPR, HIPAA, DPA, SSO, and SCIM signals
- Check public terms, trust, and pricing pages before quoting them internally
- Keep monitor history for high-risk vendor and compliance claims

### Security and vendor diligence

- Inspect browser-facing security headers before making a security claim
- Compare vendors with live pricing, compliance, and public-security checks

---

## Related Docs

- [README.md](./README.md)
- [SETUP.md](./SETUP.md)
- [claude-skill/README.md](./claude-skill/README.md)

# Changelog

## 0.11.0 - 2026-12-22

- Add `/pricing-history`: a dated public record of price and plan changes on 14 SaaS pricing pages, with a page per product and an Atom feed. Each page is checked about once a day, and a change is published only after two checks agree.
- Add recorded pages to the sitemap with their last change date, and count visits from search engines as `search` instead of `referral`.
- Add `/compare`: two to five pricing pages in one shareable table with no signup, plus four server-rendered category pages. A comparison can be handed to `/watch` in one step.
- Fix false pricing alerts. Prices were read from raw HTML, so script tokens and reordering counted as changes; only visible prices, plan names, and free offers count now. Existing monitors take a new baseline without alerting.
- Fix missed alerts after a failed run, which was compared as an empty reading.
- Keep each monitor's last change visible for 30 days (`last_change` in `list_monitors`), announce changes since the last visit, and let a share link point at that change. Before, the next unchanged run hid it.
- Describe changes in plain sentences in the dashboard, alerts, reports, and shared pages.
- Replace the homepage; add `/connect` with working setup steps per client, and `/privacy`.
- Buying from `/pricing` now upgrades the watchlist saved in the browser instead of creating a second one.
- Refuse checkout on the public site while `STRIPE_SECRET_KEY` is a test key.
- Turn x402 off unless `GROUND_TRUTH_X402_ENABLED=true`. It verified payments but never settled them.
- `/stats` adds `compareTestLast30Days`: distinct visitors per step and source, without crawlers or `?gt_test=1` traffic.

## 0.10.3 - 2026-12-15

- Fix tool results failing in MCP SDK clients (Claude Desktop, Claude Code, the Glama inspector) with `-32602 Structured content does not match the tool's output schema`. Since 0.4.9 (2026-06-06), `structuredToolResult` added a `poweredBy` field that no output schema declares, and the SDK client validates with `additionalProperties: false`. The attribution now appears only in the text content.
- Add `npm run test:mcp-client`, which calls the free and monitor tools through the SDK client so its schema validation runs.

## 0.10.2 - 2026-12-15

- `/stats` separates likely automated sweeps (a client calling 5 or more distinct tools, none more than twice) from engaged tool users, and groups tool users by the MCP app named in `initialize`. The demand tests in `GROWTH_AUDIT_2026-12-15.md` §10 read these numbers.

## 0.10.1 - 2026-12-15

- Fix the daily outage source: the account hit the Durable Objects free-tier rows-read cap (`Exceeded allowed rows read`), which fails every MCP session. The hourly analytics prune ran six full-table scans each time; it now runs once a day with two DELETE scans and no COUNT(*).
- Dedupe first-success activation with a primary-key `client_activations` table (backfilled once) instead of scanning `usage_events` on every completed tool call.
- Run the analytics schema check once per object instead of on every event, and stop logging non-tool MCP traffic (lists, notifications, streams), which was most of `traffic_log`.
- Require `ADMIN_TOKEN` for `/stats`. Each view scanned every analytics row, so anonymous traffic could exhaust the shared daily read cap.

## 0.10.0 - 2026-12-15

- Return tool-call gates (missing key, payment required, quota, plan limits) as in-band MCP tool errors over HTTP 200 instead of HTTP 401/402/429, so agents see the free and upgrade paths. A 401 had also looked like an OAuth challenge to some clients. Web routes keep their HTTP statuses.
- Reject JSON-RPC batches containing `tools/call`. The gateway gates one message at a time, so a batched call could reach paid tools without a key, quota, or payment.
- Accept the watch or paid key as `/mcp?key=` for clients that only accept a URL, and add a **Copy MCP URL** button to the watch dashboard.
- Give `check_pricing` a 5-call monthly no-key allowance. The `verify_claim` special case becomes a `FREE_TRIAL_LIMITS` map.
- Create only the `cache` table in per-session MCP Durable Objects and stop writing the unused `usage_log`. This slows the per-session storage growth behind the November storage-cap outage.
- Let `create_monitor` called without a key mint a free watch key for the MCP session (same per-client daily limit as `/watch`). It returns the key, and later monitor tools in that session use it without a client config change.
- Destroy MCP session Durable Objects 24 hours after their last start (`MCP_SESSION_IDLE_TTL_SECONDS` overrides). Returning clients get the spec's 404 "Session not found" and re-initialize.
- Stop attaching `structuredContent` to failed monitor results, whose payloads did not match the tools' output schemas.
- Require `ADMIN_TOKEN` for `POST /internal/run-due-monitors`. Treat calls to tools the server does not expose (registry probes) as synthetic in analytics.

## 0.9.0 - 2026-11-05

- Fix the MCP transport silently returning an opaque Cloudflare `1101` worker exception on `initialize`/tool calls: `serve()` is now guarded so any framework-level failure returns a readable JSON-RPC error (and is logged) instead of a black-box 500 that blocked every connection and zeroed activation.
- Add a `/health/mcp` self-check that runs a real `initialize` handshake and returns `PASS`/`FAIL` (HTTP 200/503), so an external uptime monitor — or a Ground Truth monitor on this URL — catches a transport outage immediately.
- Add email and Slack change alerts alongside webhooks: a monitor's destination may now be an HTTPS webhook, a Slack Incoming Webhook (`https://hooks.slack.com/...`), or `mailto:you@example.com` (email requires `RESEND_API_KEY`).
- Add annual billing (2 months free) per tier via optional annual Stripe price IDs; `/pricing` shows the annual option only when configured, and `/api/checkout?interval=annual` uses it.
- Improve activation: the server now returns MCP `instructions` on `initialize`, so every connecting agent is told the exact no-key first call (`check_endpoint`) and the no-signup path to recurring value (`preview_monitor` → free `create_monitor`) before any paid prompt.

## Unreleased - 2026-09-04

- Fix first pricing checks in new browser workspaces by initializing their cache table before monitor actions and scheduled runs.
- Add a no-save live pricing example, readable baseline summaries, next-check timing, and an empty competitor URL field to the watch dashboard.
- Show all three monthly plans before checkout and enable hourly schedules from server-granted paid entitlements.
- Preserve actionable first-run errors and the saved monitor so users can retry without creating a duplicate.
- Reject failed HTTP sources instead of recording empty pricing baselines; require each plan's own configured Stripe price.
- Clarify the availability-only website monitor and focus the homepage on competitor pricing evidence.
- Add dashboard interaction regressions and a repeatable local/production monitoring smoke test (`node test-watch.mjs [origin]`).

## 0.8.0 - 2026-08-27

- Add a no-signup `/watch` dashboard with three persistent daily or weekly monitors, immediate first-run evidence, history, webhooks, share links, and a copyable recovery key.
- Let free watch keys call every monitor-management MCP tool while reserving hourly schedules, higher monitor caps, and larger quotas for paid plans.
- Preserve the same key, monitors, and evidence through self-serve Stripe upgrades.
- Move monitor state from transient MCP sessions to account-sharded Durable Objects and schedule checks per account.
- Replace Stripe customer-wide KV scans with a direct customer-to-key index, retaining a one-time compatibility repair path.
- Add product-led funnel events for watch-key creation, monitor creation, first monitor run, and dashboard views.
- Reposition the homepage, pricing, registry metadata, and documentation around competitive change evidence for B2B SaaS teams.
- Remove committed runtime credentials from current configuration and setup documentation.

## 0.7.0 - 2026-08-10

- Add the free `preview_monitor` activation tool and no-signup `/try` Monitor Lab.
- Return agent-readable monitoring cadence, persistence, and next-action guidance before checkout.
- Reposition the homepage, pricing, server card, Glama, and Smithery metadata around source freshness and persistent monitoring.
- Add monitor-preview and qualified-activation metrics.
- Exclude known maintainer smoke-test and health-check clients from growth analytics without bypassing quotas or billing.

All notable changes to this project will be documented in this file.

The format is based on Keep a Changelog, and this project follows Semantic Versioning.

## [Unreleased]

- Add first-success activation tracking plus paid and monitor intent events.
- Exclude synthetic verification probes from usage metrics.
- Include checkout and monitor next actions in paid-gate responses and post-checkout guidance.
- Reframe paid usage around saved monitors, evidence history, and change reports.
- Tie the paid plan to 10 active monitors plus a 5,000 evidence-run quota.
- Add expiring, read-only share links with Open Graph metadata, copy/share controls, and shared-report view analytics.
- Add referral attribution from shared reports through landing pages and checkout, with one bonus monitor slot for qualified referrals.
- Track referred first-success activation separately so referral conversion is not lost when an existing client or shared IP has already activated.
- Add HTTPS webhook notifications for detected monitor changes and expose referral/notification funnel counters in `/stats`.

## [0.6.0] - 2026-08-05

- Reposition the product around preflighting unfamiliar APIs, URLs, and claims before agent trust or action.
- Add the composite `preflight_endpoint` tool and PASS/WARN/FAIL evidence to endpoint and security-header checks.
- Replace request-volume-first `/stats` headlines with rolling unique, repeat, paid, and tool-usage metrics.
- Normalize analytics events and make Stripe checkout/subscription events idempotent across success-page and webhook delivery.

- Add centralized tool usage events and funnel metrics to the stable Durable Object so `/stats` reflects actual tool traffic.
- Verify Stripe webhook HMAC signatures before changing billing state, and record checkout/subscription funnel events separately from success-page views.
- Align the public offer with the implemented $9 plan and remove unimplemented alert-tier promises.
- Add a post-activation monitor CTA and make the optional external telemetry sink configurable instead of depending on a missing dashboard deployment.

- Bump the registry/server listing version to 0.5.3 so the updated marketplace copy can republish cleanly.
- Add a no-key 60-second quickstart centered on the first `check_endpoint` tool call.
- Add example first-call input/output, troubleshooting, and marketplace profile copy snippets.
- Update README, API guide, landing-page, package, Smithery, MCP registry, and server-card copy to make first-call activation clearer.
- Add `GTM_PRODUCT_AUDIT.md` with `first_successful_tool_call` as the core activation event.
- Align homepage API examples with the no-key `check_endpoint` first call and emit a first-free-call telemetry event from the quota gateway.
- Switch the first-call sample URL from GitHub API to `https://example.com` after live verification showed GitHub rate limits can block the first success.

## [0.4.5] - 2026-05-15

- Add `smithery.yaml` to enable Smithery Install button config schema and release publishing.
- Expand `server.json` description with all nine tool names for richer MCP registry search matching.
- Expand `package.json` keywords with `mcp-server`, `hypothesis-testing`, `vendor-diligence`, `market-research`, `live-data`, `security-headers`, `pricing-intelligence`, `x402`, and `cloudflare-workers`.
- Remove internal Glama setup note from README.

## [0.4.0] - 2026-04-29

- Add hybrid monetization with x402-compatible pay-per-use and a repositioned team subscription flow.
- Add `inspect_security_headers`, `compare_pricing_pages`, and `assess_compliance_posture`.
- Publish `/.well-known/mcp/server-card.json` for richer MCP directory metadata.
- Allow unpaid paid-tool requests to return MCP payment metadata instead of hard-failing agentic access at the gateway.
- Add paid-response caching for idempotent x402 retries and configurable Stripe/x402 runtime settings.
- Refresh README, API usage, setup, and operational docs for Free / Agentic / Team positioning.
- Remove an unused hard-coded database URL from the Worker runtime.
- Document the `GROUND_TRUTH_TELEMETRY` runtime flag in setup notes.
- Strengthen tool metadata descriptions to improve Glama quality scoring clarity.
- Expand CI to run both typecheck and build, with manual workflow dispatch support.
- Clarify the exact Glama related-server recommendations in the README.

## [0.3.1] - 2026-04-29

- Improve MCP tool metadata with structured outputs, richer descriptions, and clearer usage guidance.
- Add GitHub release automation for stable `v*` tags.
- Expand README guidance for Glama badges, related servers, and release hygiene.

## [0.3.0] - 2026-04-29

- Add free and Pro usage enforcement with monthly quotas.
- Add pricing, claim verification, market sizing, competitor comparison, and hypothesis testing tools.
- Document direct MCP API usage, client setup, and Glama deployment flow.

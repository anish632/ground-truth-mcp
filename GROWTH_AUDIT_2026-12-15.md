# Ground Truth growth audit — 2026-12-15

Sources: live `/stats` (pulled 2026-12-15 11:56 UTC; analytics only go back to the 2026-11-05 Durable Object reset), `src/`, `wrangler.jsonc`, README/CHANGELOG/GTM_PRODUCT_AUDIT.md, the agents SDK in `node_modules`.
Labels: **[F]** observed fact · **[I]** inference · **[A]** assumption. The constraints (hours/week, budget, revenue goal) were not provided, so the revenue math below is shown in general form.

## 1. Executive summary

- **Biggest constraint:** 70% of real tool calls hit a gate (220 paid + 179 monitor out of 570) **[F]**. Every gate returns an HTTP 401/402/429 transport error, not a tool result the agent can read and relay **[F]**. Result: 0 checkout starts and 0 persistent monitors created since Nov 5 **[F]**.
- **Biggest open question (revised):** whether there is demand at all. `check_pricing` is the most-called tool (83) **[F]**, but the call mix looks like automated sweeps: five tools got 23–25 calls each, and `run_monitor_now` was called 55 times against 1 `create_monitor` **[I]**. Treat it as a weak signal, not demand. The fixes in §9 make the funnel readable, and the tests in §10 decide the positioning.
- **Biggest risk:** each MCP session creates its own Durable Object, and `init()` creates 9 tables in it. That's 23,150 sessions in about 40 days **[F]**. Session objects are only destroyed on HTTP DELETE, which most clients never send **[I]**. This is the same growth that caused the Nov 5 storage-cap outage, and that fix also wiped every account's monitors (same DO class) **[F]**.
- **The previous audit's decision rule has triggered:** "first calls happen but no monitors are created → the paid workflow is unclear" **[F]**. Activation is no longer zero (25 first-success users), but the step from first call to monitor to paid is broken.
- **Do first:** return gates as in-band tool results, accept the key in the MCP URL, give `check_pricing` a small free allowance, and stop per-session storage growth. All four are small code changes (see §4).

## 2. Scorecard

| Area | Score | Diagnosis | Key evidence |
|---|---:|---|---|
| User | 2 | Real users are agent builders running on-demand research. The copy targets product marketers. | 30 tool users / 30d; `check_pricing` #1; 0 monitors created |
| Network | 1 | No working loop. Share links and referrals exist but have never fired. | 0 share views, 0 referral landings; Glama 284 vs direct 72,620 |
| Product | 2 | The core works. Gates are invisible to agents, and infrastructure risk is high. | HTTP 401/402 gates (`src/index.ts:5712`, `:5842`); 9 tables per session DO (`:2838`) |
| Sales & Marketing | 2 | Clear one-liner, but no proof assets and no channel beyond the registries. | 903 homepage / 93 pricing views per ~40d; no case studies or sample reports |
| Go-to-Market | 2 | Agent-led PLG is right, but the handoff from agent to human (keys, checkout) is broken. | 4 free keys created, 36 `/watch` views |
| Revenue | 1 | Pricing is reasonable, but nobody reaches it. x402 makes no real money. | 0 checkouts; 2 `subscription_cancelled` events; x402 defaults to testnet (`:102`) |

## 3. Findings by area

### User
- **[F]** Funnel over the last 30 days: 1,508 "unique MCP clients" → 30 tool users → 19 first-success users → 6 repeat users → 2 free-monitor users → 0 monitors created → 1 paid user (3 calls).
- **[I]** Most of the 1,508 "clients" (23,150 `initialize` calls in ~40d) are registry and directory scanners. `uniqueMcpClients` is a vanity number, so use tool users as the headline.
- **[F]** Usage by tool group: pricing/research tools account for 214 of the 30d calls (check_pricing 69, estimate_market 44, compare_* 43, test_hypothesis 20). Monitor tools without a key account for 162 (list 57, run 54, report 27, get 24). The free preflight tools account for 75.
- **[I]** Much of that mix is probably agents or evaluators calling every tool once, not users with intent; see §10 for how to tell them apart.
- **[I]** The ICP is agent builders and devs who need live competitor and vendor facts inside a workflow. The "B2B SaaS teams / PMMs" in the copy don't install MCP servers. Lead with the agent-builder use case and treat PMM monitoring as the paid expansion.

### Network
- **[F]** Share links (1 created lifetime), referral rewards, Slack/email alerts and webhooks are all built and all unused: 0 shared-report views, 0 notifications.
- **[I]** Loops can't start before a monitor exists. The cheapest loop is a public evidence page: Ground Truth's own monitors of around 50 well-known SaaS pricing pages, published as share/SEO pages ("Stripe pricing changed on …"). That gives proof and organic search traffic, and each page links to "watch this free."
- **[F]** Source attribution: Glama 284, referral 50. Smithery/MCP-registry traffic isn't attributed separately **[I]**. Add `?ref=` URLs to each listing.

### Product
1. **Gates are transport errors.** `jsonError()` sets the HTTP status to 401/402/429 (`src/index.ts:1660`). The MCP SDK client throws on any non-2xx response, and clients with OAuth support treat a **401 as an auth challenge** **[I, verify in Claude Desktop/Code]**. The rich `nextAction`/`suggestedPreviewCall` payload (`:5842-5880`) probably never reaches the model. The fix is to return `{result:{isError:true, content:[…]}}` with HTTP 200, which is also what the MCP spec recommends for tool errors.
2. **The key only works as a header.** It's read via `X-API-Key` only (`:5567`, `:5609`, `:5708`). URL-only connector UIs can't send it **[I]**. `SERVER_INSTRUCTIONS` (`:2723`) tells the agent to get a key from /watch, but the agent can't attach it mid-session. `/watch` has no "connect to your agent" snippet (`src/watch-dashboard.ts`).
3. **Paid tools don't say they're paid.** The `check_pricing` description (`:3163`) never mentions it, so agents call it and hit the wall.
4. **Session storage growth.** `init()` (`:2838-2850`) creates monitors, monitor_results, shared_reports, referral_rewards, traffic_log, usage_events, usage_log and paid_result_cache in *every session DO*. Monitor tools are intercepted by the outer Worker and never run in-session. `usage_log` is written on every tool call (`:2856`) and never read, and `paid_result_cache` is never used. The agents SDK only calls `destroy()` on HTTP DELETE (`node_modules/agents/dist/mcp/index.js:306-331`).
5. **One DO class for everything** (sessions, `account:*` monitors, the `ground-truth` analytics). A storage-cap fix purges customer data (`wrangler.jsonc` v2 note).
6. **Batched tool calls skip billing.** The gateway reads `method`/`params.name` from a single message. A JSON-RPC array makes `toolName` null and goes straight to the session, which runs batches **[F, confirmed locally: a batched `tools/list` is answered]**. Any paid tool was therefore callable with no key, quota, or payment.
7. **Unauthenticated operational endpoints.** `POST /internal/run-due-monitors` (`:7827`) and `/stats` (`:7810`) are public, and each `/stats` view writes a row.
8. **Debt.** `index.ts` is 7,858 lines. The monitor tools are implemented twice: `init()` handlers (`:4098-4615`) and `handleMonitorAction` (`:4641+`). Untracked leftovers that contradict current code: `src/index.ts.fix1bak`, `FIX1_CHANGES.md` (describes removing x402, which didn't happen), `README.md.backup`, `verify_fix1*.sh`.
9. **Analytics noise.** Probes like `__radial_auth_probe__` and `__nonexistent_tool__` are counted as usage. The filter only matches `__verifymcp_auth_probe_*__` (`src/product-contract.ts:166`).

### Sales & Marketing
- **[F]** The positioning is now consistent across README, server card and dashboard ("competitive change evidence"). The emoji-heavy activation copy has been replaced.
- **[I]** Nothing shows proof: no sample change report, no "we caught X's price change" story, no public feed. Against Visualping (cheap, generic) and Klue/Crayon (enterprise), the differentiator is that it's *agent-native and evidence-structured*. Say that directly.
- **[I]** The channels that fit are (a) the MCP registries already in place, with clearer first-call copy, (b) programmatic SEO pages from the public pricing feed, and (c) agent-builder communities (Claude/Cursor/LangChain forums), using one worked example: "my agent checks competitor pricing before every sales call."

### Go-to-Market
- **[I]** The motion (agent-led PLG with self-serve upgrade) is right for a $9–$99 product. What's broken is the handoff from agent to human. The agent hits a gate, and the human has to find /watch, copy a key, edit the client config and restart. That's four steps with no guidance in the tool result.
- **[I]** Beachhead: agent builders who already call `check_pricing`. Once a first call succeeds, upsell the monitor ("watch this page daily, free").

### Revenue
- **[F]** 0 `checkout_started` events since Nov 5. There were 2 `subscription_cancelled` and 3 `subscription_updated` events, and 1 paid user made 3 calls. Current MRR is probably $0–$9 **[I — check Stripe]**.
- **[F]** x402 defaults to `base-sepolia` testnet (`:102`). The mainnet "USDC" address `0xA0b86a33…DB2c` (`:1546`) does not match Base USDC (`0x8335…2913`) **[I — verify]**. The scheme name `eip155:eip3009` is nonstandard, and there have been 0 x402 payments. Either fix it properly or turn it off and stop advertising it.
- **[I]** Funnel math: at a blended ARPU of about $15, **$500 MRR ≈ 33 subscriptions**. At 3% tool-user→paid, that needs about 1,100 tool users per month, 35× today. So conversion fixes alone won't get there. Distribution (the public feed/SEO and the communities) has to grow about 10× as well.

## 4. Top 10 actions (ICE score = impact × confidence × ease, each 1–10)

| # | Action | I | C | E | ICE | Effort | Metric |
|---|---|---:|---:|---:|---:|---|---|
| 1 | Return every `tools/call` gate as an in-band `isError` result (HTTP 200) with plain next steps and URLs. Keep HTTP statuses for web endpoints. Update `test-usage-enforcement.sh` to assert error codes instead of statuses. | 9 | 8 | 8 | 576 | 2–3h | gate → free key / checkout |
| 2 | Accept `/mcp?key=gt_…` (normalize into `X-API-Key` at the top of `fetch`), and add a "Copy MCP URL" button on `/watch` | 8 | 7 | 8 | 448 | 2h | keyed MCP sessions |
| 3 | Free allowance for `check_pricing` (e.g. 5/mo). Replace the `verify_claim` special case at `:5649` with a `FREE_TRIAL_LIMITS` map in `product-contract.ts`. End results with a "watch this page free" CTA, and mention the allowance in the description. | 8 | 7 | 8 | 448 | 2h | first-success users, monitor creates |
| 4 | Lock `/internal/run-due-monitors` and `/stats` behind `ADMIN_TOKEN`; drop the `stats_view` write | 5 | 9 | 9 | 405 | 30m | — (risk) |
| 5 | Analytics: treat any tool name not in the tool lists as synthetic, and make tool users the headline metric | 5 | 9 | 9 | 405 | 30m | data quality |
| 6 | Trim `init()` to the `cache` table only and remove the `usage_log` insert. Then test an idle-session `destroy()` for `streamable-http:*` DOs only. | 9 | 7 | 6 | 378 | 3–4h | DO storage/day |
| 7 | Let `create_monitor` with no key mint a free watch key and return the reconnect URL | 8 | 6 | 6 | 288 | 3h | monitors created |
| 8 | Public pricing-change feed: own monitors on about 50 SaaS pricing pages, published as indexable pages | 8 | 5 | 5 | 200 | 1–2 days | organic visits, referrals |
| 9 | Move account monitors to their own DO class (with a migration) so analytics/session cleanup can't touch customer data | 8 | 8 | 3 | 192 | 1 day | — (risk) |
| 10 | Decide on x402: fix it on mainnet or disable it. Delete the fix1 leftovers. | 4 | 8 | 7 | 224 | 1h | — (clarity) |

## 5. 30/60/90 days

- **30 days (goal: the first 10 persistent monitors).** Actions 1–5, then deploy. Watch gate→key and first-success→monitor weekly.
- **60 days (goal: first organic checkout).** Actions 6, 7 and 10. Ship the public feed (8) with 20 pages. Rewrite the README/registry lead around agent builders with one worked example.
- **90 days (goal: $100 MRR plus a repeatable channel).** Action 9. Expand the feed to 50+ pages. Post in two communities. Add an onboarding email for watch keys that have a `mailto:` destination.

## 6. Metrics to track

North star: **weekly active monitored sources**, meaning scheduled monitors that ran in the last 7 days. Baseline: 0.
Funnel (30d baselines): tool users 30 → first success 19 → gate hits 399 calls → free keys 4 → monitors created 0 → first monitor run 0 → checkout started 0 → paid 1.
Also track DO storage per day (from the `/prune-analytics` diag) and `initialize` calls per tool user (currently about 770:1 lifetime).

## 7. Experiments

1. **In-band gates.** Hypothesis: ≥10% of gated sessions lead to a free key within 7 days. Measure `free_monitor_access_created` / gated clients over 2 weeks.
2. **`check_pricing` free allowance.** Hypothesis: first-success users ×2 and ≥3 monitors created within 30 days. If neither moves, roll it back.
3. **MCP URL key.** Hypothesis: ≥30% of new free keys are later used on `/mcp` within 14 days.
4. **Feed SEO.** Publish 20 pages. Hypothesis: ≥200 organic visits/month by day 60.

## 8. Risks and open questions

- Need from you: hours/week, budget, revenue target and date. Also Stripe MRR, who the paid user is, and why the 2 subscriptions cancelled.
- Verify how Claude Desktop/Code and Cursor actually surface a 401/402 from a remote MCP tool call before and after action 1.
- The Durable Object storage estimate (about 1–2 GB per 40 days from session DOs) is inferred. Check it with `databaseSize` on a sample of session DOs and against the account's DO storage usage in the Cloudflare dashboard.
- A free `check_pricing` allowance changes the offer. It's one line in the proposed `FREE_TRIAL_LIMITS` map, so it's easy to revert.

## 9. Implemented and deployed

**Incident during deploy (2026-12-15 12:27 UTC):** production MCP `initialize` failed with `Exceeded allowed rows read in Durable Objects free tier`, an account-wide daily cap that resets at 00:00 UTC. The main consumer was the hourly analytics prune: six full scans of ~98k rows each run, about 7M rows a day against a 5M cap. Each public `/stats` view added ~0.5M. 0.10.1 cuts the prune to one daily run with two scans, replaces the per-call activation scan with a primary-key table, stops logging non-tool MCP traffic, and puts `/stats` behind `ADMIN_TOKEN`.


| Action | Status | Where |
|---|---|---|
| 1. In-band gate results | Done. Web routes keep HTTP statuses through one `GateDenial` value. | `src/product-contract.ts` (`GateDenial`, `mcpGateResult`), `src/index.ts` (`requireProAccess`, `requireMonitorAccess`, `/mcp` gate) |
| — Batch bypass | Fixed: batches containing `tools/call` get a 400 | `src/index.ts` `/mcp` body parse |
| 2. `?key=` on `/mcp`, plus a Copy MCP URL button | Done | `src/index.ts` top of `fetch`, `src/watch-dashboard.ts` |
| 3. `check_pricing` free allowance (5/mo) | Done through `FREE_TRIAL_LIMITS`. Revert by deleting one line. | `src/product-contract.ts` |
| 4. Admin lock | `/internal/run-due-monitors` is now locked. `/stats` stays public because README documents it publicly; decide whether to lock it. | `requireAdminToken` |
| 5. Probe filter | Done (allowlist of exposed tools) | `isSyntheticToolName` |
| 6. Session DO footprint | `init()` creates only `cache`, the `usage_log` write is gone, and session objects are destroyed 24h after their last start. Orphans from before this release remain until swept. | `GroundTruthMCP.init`, `refreshSessionExpiry` |
| 7. Keyless `create_monitor` | Done: mints a session-bound free watch key (rate-limited like `/watch`) | `resolveSessionWatchKey`, `issueFreeWatchKey` |
| 8–10 | Open | — |

Verification: `npm run typecheck` passes. `npm test` passes 33 tests, including new trial, probe, and gate-shape tests. `npm run build` (dry run) passes. Against local `wrangler dev`: `test-usage-enforcement.sh` passes every non-skipped check, including the new gate, trial, `?key=`, and batch checks; the active and inactive paid-key cases were skipped because no keys were supplied. `node test-watch.mjs` passes 10/10. Production was neither deployed nor written to.

## 10. Demand and positioning verdict

Current activity does not validate demand or the "competitive change evidence for B2B SaaS teams" positioning, and does not refute them either **[I]**:

- **Too small and too automated.** 30 tool users in 30 days; 23,150 sessions since November 5, mostly scanners.
- **Nobody saw the paywall.** Until 0.10.0, refusals were HTTP errors clients usually hide, so zero checkouts says nothing about willingness to pay.
- **Probably down part of most days** because of the read cap (fixed in 0.10.1).
- **Tool results were broken for SDK-based clients from 2026-06-06 to 2026-12-15** (fixed in 0.10.3). Each result carried a `poweredBy` field outside the tool's output schema, so the official TypeScript SDK client (verified on 1.26) rejected every successful call with `-32602`. Claude Desktop, Claude Code and Glama's inspector validate this way **[I]**. The server logged these calls as successes. So "used a tool" was counted, but many of those users likely saw only an error, which could explain why none came back. Treat the pre-0.10.3 repeat and activation numbers as a floor and use December 16 as the baseline.
- **Against the positioning:** 0 persistent monitors through either channel; web went 903 homepage views → 36 dashboard views → 4 keys → 0 monitors. MCP users want answers inside the session, while monitoring pays off later, outside it.

The plan defines four tests that settle it by 2027-01-28: agent monitoring, on-demand pricing, a 20-person B2B SaaS concierge, and willingness to pay. Each has a fixed pass line, with decision rules for every outcome. Shareable version: [Ground Truth demand validation plan](https://claude.ai/artifact/Tyrwxr9Dzjeq1R3iwLy6bh) (private until shared). `/stats` now separates automated sweeps and shows tool users by MCP app (0.10.2), which tests 1 and 2 need.


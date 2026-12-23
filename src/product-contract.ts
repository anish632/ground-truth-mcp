export type VerificationVerdict = "PASS" | "WARN" | "FAIL";
export type RecommendedAction = "proceed" | "proceed_with_caution" | "stop";

export const SERVER_VERSION = "0.11.0";
export const FREE_MONITOR_LIMIT = 3;
export const FREE_MONITOR_MONTHLY_QUOTA = 100;
export const FREE_TOOLS = ["check_endpoint", "inspect_security_headers", "preflight_endpoint", "preview_monitor", "verify_claim", "check_pricing", "list_resources"] as const;
export const PAID_TOOLS = [
  "check_pricing",
  "estimate_market",
  "compare_competitors",
  "compare_pricing_pages",
  "test_hypothesis",
  "assess_compliance_posture",
  "verify_claim",
] as const;
export const MONITOR_TOOLS = ["create_monitor", "list_monitors", "run_monitor_now", "get_monitor_result", "delete_monitor", "generate_change_report", "create_share_link"] as const;

/**
 * Monthly no-key allowance for paid tools that are also listed in FREE_TOOLS.
 * Each tool is metered separately per anonymous client; a paid key lifts the cap.
 */
export const FREE_TRIAL_LIMITS: Partial<Record<(typeof PAID_TOOLS)[number], number>> = {
  verify_claim: 5,
  check_pricing: 5,
};

const KNOWN_TOOLS = new Set<string>([...FREE_TOOLS, ...PAID_TOOLS, ...MONITOR_TOOLS]);

// --- Good / Better / Best paid plans ---
// The two levers enforced per tier are the active-monitor cap and the monthly
// evidence-run quota. Every paid tier unlocks the same tools; the shared
// capabilities are listed in PAID_PLAN_SHARED_FEATURES so the pricing page
// never advertises a differentiator the code does not actually gate.
export type PaidPlanId = "good" | "better" | "best";

export type BillingInterval = "monthly" | "annual";

/** Months billed up front on the annual plan; 10 means "2 months free". */
export const ANNUAL_MONTHS_CHARGED = 10;

export interface PaidPlanDefinition {
  id: PaidPlanId;
  /** Display name shown on the pricing card. */
  name: string;
  priceUsd: number;
  /** Included evidence runs per calendar month (enforced via record.monthlyQuota). */
  monthlyQuota: number;
  /** Included concurrently-active monitors (enforced in the Durable Object). */
  activeMonitorLimit: number;
  /** Marks the anchored "most popular" middle tier. */
  highlight: boolean;
  /** One-line positioning shown under the price. */
  blurb: string;
  /** Wrangler secret/var that holds this tier's monthly Stripe price ID. */
  stripePriceEnvKey: "STRIPE_PRICE_ID" | "STRIPE_PRICE_ID_BETTER" | "STRIPE_PRICE_ID_BEST";
  /** Wrangler secret/var that holds this tier's annual Stripe price ID (optional deployment). */
  stripePriceEnvKeyAnnual: "STRIPE_PRICE_ID_ANNUAL" | "STRIPE_PRICE_ID_BETTER_ANNUAL" | "STRIPE_PRICE_ID_BEST_ANNUAL";
}

export const PAID_PLANS: Record<PaidPlanId, PaidPlanDefinition> = {
  good: {
    id: "good",
    name: "Monitor",
    priceUsd: 9,
    monthlyQuota: 5000,
    activeMonitorLimit: 10,
    highlight: false,
    blurb: "Keep a handful of critical sources fresh for a single agent.",
    stripePriceEnvKey: "STRIPE_PRICE_ID",
    stripePriceEnvKeyAnnual: "STRIPE_PRICE_ID_ANNUAL",
  },
  better: {
    id: "better",
    name: "Team",
    priceUsd: 29,
    monthlyQuota: 25000,
    activeMonitorLimit: 40,
    highlight: true,
    blurb: "Monitor many sources across an agent fleet or small team.",
    stripePriceEnvKey: "STRIPE_PRICE_ID_BETTER",
    stripePriceEnvKeyAnnual: "STRIPE_PRICE_ID_BETTER_ANNUAL",
  },
  best: {
    id: "best",
    name: "Scale",
    priceUsd: 99,
    monthlyQuota: 100000,
    activeMonitorLimit: 150,
    highlight: false,
    blurb: "High-volume automation and agencies running continuous checks.",
    stripePriceEnvKey: "STRIPE_PRICE_ID_BEST",
    stripePriceEnvKeyAnnual: "STRIPE_PRICE_ID_BEST_ANNUAL",
  },
};

/** Price charged once per year on the annual plan (monthly rate × months charged). */
export function annualPriceUsd(plan: PaidPlanDefinition): number {
  return plan.priceUsd * ANNUAL_MONTHS_CHARGED;
}

/** Map an inbound `interval` query param to a known billing interval. */
export function resolveBillingInterval(intervalParam: string | null | undefined): BillingInterval {
  return intervalParam === "annual" ? "annual" : "monthly";
}

/** Render/checkout order for the paid tiers, cheapest to most expensive. */
export const PAID_PLAN_ORDER: readonly PaidPlanId[] = ["good", "better", "best"] as const;

/** Fallback tier for legacy `plan=paid` links and unrecognized plan params. */
export const DEFAULT_PAID_PLAN_ID: PaidPlanId = "good";

/** Capabilities every paid tier includes; differentiation is monitors + run quota only. */
export const PAID_PLAN_SHARED_FEATURES = [
  "All paid research tools: pricing, market, competitor, hypothesis, and compliance checks",
  "Unlimited verify_claim",
  "Saved monitors with hourly, daily, or weekly schedules",
  "Evidence history and generated change reports",
  "Slack and webhook change alerts",
  "Read-only share links",
] as const;

/**
 * Map an inbound `plan` query param to a known paid tier.
 * Legacy `paid` links and any unknown value resolve to the entry tier.
 */
export function resolvePaidPlanId(planParam: string | null | undefined): PaidPlanId {
  if (planParam === "good" || planParam === "better" || planParam === "best") {
    return planParam;
  }
  return DEFAULT_PAID_PLAN_ID;
}
/** A Stripe test key can't charge anyone, so the public site must not sell with one. */
export function canTakePayments(secretKey: string, hostname: string): boolean {
  return !/^[sr]k_test_/.test(secretKey) || hostname === "localhost" || hostname === "127.0.0.1";
}

export const ANALYTICS_EVENT_NAMES = [
  "homepage_view",
  "pricing_view",
  "connect_view",
  "history_view",
  "compare_view",
  "compare_completed",
  "compare_shared",
  "compare_watch_click",
  "compare_watch_created",
  "compare_checkout_click",
  "mcp_connection",
  "tool_call_started",
  "tool_call_completed",
  "tool_call_failed",
  "payment_required",
  "paid_intent",
  "monitor_intent",
  "share_link_created",
  "shared_report_viewed",
  "referral_landing",
  "referral_checkout_started",
  "referral_checkout_completed",
  "referral_reward_credited",
  "monitor_notification_sent",
  "monitor_notification_failed",
  "monitor_preview_started",
  "monitor_preview_completed",
  "free_monitor_access_created",
  "persistent_monitor_created",
  "persistent_monitor_first_run",
  "watch_dashboard_view",
  "first_successful_tool_call",
  "referred_first_successful_tool_call",
  "checkout_started",
  "checkout_completed",
  "subscription_activated",
  "paid_tool_call",
] as const;

export interface AnalyticsEventRow {
  eventName: string;
  tool: string | null;
  tier: string | null;
  paymentMethod: string | null;
  status: string | null;
  clientHash: string | null;
  referralCode?: string | null;
  /** Set on mcp_connection events from the initialize clientInfo; tool events carry none. */
  mcpClientId?: string | null;
  ts: number;
}

/**
 * A client that tried many tools at most twice each is sweeping the tool list
 * (registry checks, evaluators, agents exploring), not using the product.
 */
export const SWEEP_MIN_DISTINCT_TOOLS = 5;
export const SWEEP_MAX_CALLS_PER_TOOL = 2;

/** `claude-ai/0.1.0` → `claude-ai`: the app, without its version. */
export function mcpAppName(clientId: string): string {
  return clientId.split("/")[0].trim().toLowerCase() || "unknown";
}

/**
 * Marketplace/auth probes (e.g. `__verifymcp_auth_probe_*__`, `__nonexistent_tool__`)
 * call tools this server does not expose; they must not be treated as product usage.
 */
export function isSyntheticToolName(tool: string | null | undefined): boolean {
  return typeof tool === "string" && !KNOWN_TOOLS.has(tool);
}

/** Known health checks and maintainer smoke tests are operational traffic, not product adoption. */
export function isSyntheticMcpClientIdentifier(clientId: string | null | undefined): boolean {
  if (!clientId) return false;
  const normalized = clientId.toLowerCase();
  return [
    "activation-test",
    "ground-truth-usage-test",
    "usage-query",
    "usage-query-xpay",
    "ground-truth-quickstart",
    "verifymcp",
    "health-check",
    "smoke-test",
  ].some(marker => normalized.includes(marker));
}

interface EndpointVerdictInput {
  accessible: boolean;
  status?: number;
  authRequired?: boolean;
  rateLimited?: boolean;
  redirected?: boolean;
  error?: string;
}

export function getEndpointVerdict(input: EndpointVerdictInput): {
  verdict: VerificationVerdict;
  summary: string;
  recommended_action: RecommendedAction;
} {
  if (input.error || (!input.accessible && input.status === undefined)) {
    return {
      verdict: "FAIL",
      summary: input.error ? `The endpoint could not be checked: ${input.error}` : "The endpoint did not return a usable response.",
      recommended_action: "stop",
    };
  }

  if (input.status !== undefined && input.status >= 500) {
    return {
      verdict: "FAIL",
      summary: `The endpoint responded with server error HTTP ${input.status}.`,
      recommended_action: "stop",
    };
  }

  if (input.status !== undefined && input.status >= 400 && !input.authRequired && !input.rateLimited) {
    return {
      verdict: "FAIL",
      summary: `The endpoint responded with HTTP ${input.status}; do not rely on it without resolving that response.`,
      recommended_action: "stop",
    };
  }

  if (input.authRequired || input.rateLimited || input.redirected || !input.accessible) {
    const reason = input.authRequired
      ? "it requires authentication"
      : input.rateLimited
        ? "it is rate-limiting requests"
        : input.redirected
          ? "it redirected the request"
          : `it returned HTTP ${input.status ?? "an unexpected status"}`;
    return {
      verdict: "WARN",
      summary: `The endpoint responded, but ${reason}.`,
      recommended_action: "proceed_with_caution",
    };
  }

  return {
    verdict: "PASS",
    summary: `The endpoint responded successfully with HTTP ${input.status ?? 200}.`,
    recommended_action: "proceed",
  };
}

export function getSecurityHeaderVerdict(input: {
  accessible: boolean;
  https: boolean;
  status?: number;
  score?: "strong" | "moderate" | "weak";
  error?: string;
}): {
  verdict: VerificationVerdict;
  summary: string;
  recommended_action: RecommendedAction;
} {
  if (!input.accessible || input.error) {
    return {
      verdict: "FAIL",
      summary: input.error ? `Security headers could not be inspected: ${input.error}` : "Security headers could not be inspected because the response was unavailable.",
      recommended_action: "stop",
    };
  }

  if (input.status !== undefined && input.status >= 500) {
    return {
      verdict: "FAIL",
      summary: `The response returned server error HTTP ${input.status}; header presence does not make the resource usable.`,
      recommended_action: "stop",
    };
  }

  if (input.status !== undefined && input.status >= 400) {
    return {
      verdict: "WARN",
      summary: `The response returned HTTP ${input.status}; header observations are available, but the resource response needs review.`,
      recommended_action: "proceed_with_caution",
    };
  }

  if (!input.https || input.score !== "strong") {
    const reason = !input.https
      ? "the URL was not fetched over HTTPS"
      : `the tracked header baseline is ${input.score ?? "unknown"}`;
    return {
      verdict: "WARN",
      summary: `The response is reachable, but ${reason}; this is not a security guarantee.`,
      recommended_action: "proceed_with_caution",
    };
  }

  return {
    verdict: "PASS",
    summary: "The response used HTTPS and included a strong set of tracked security headers; this is a header check, not a full security review.",
    recommended_action: "proceed",
  };
}

export function normalizeAnalyticsEventName(eventName: string): string {
  switch (eventName) {
    case "tool_call_received":
      return "tool_call_started";
    case "home_page":
      return "homepage_view";
    case "pricing_page":
      return "pricing_view";
    case "checkout_start":
      return "checkout_started";
    case "mcp_tool_call":
      return "tool_call_started";
    default:
      return eventName;
  }
}

export function calculateRollingUsageMetrics(events: AnalyticsEventRow[], now = Date.now()) {
  const cutoff7 = now - 7 * 24 * 60 * 60 * 1000;
  const cutoff30 = now - 30 * 24 * 60 * 60 * 1000;
  const isToolStart = (event: AnalyticsEventRow) =>
    normalizeAnalyticsEventName(event.eventName) === "tool_call_started" && !isSyntheticToolName(event.tool);
  const hasPaidEventFor = (event: AnalyticsEventRow, rows: AnalyticsEventRow[]) => rows.some(candidate =>
    normalizeAnalyticsEventName(candidate.eventName) === "paid_tool_call" &&
    candidate.clientHash === event.clientHash &&
    candidate.tool === event.tool &&
    Math.abs(candidate.ts - event.ts) <= 5_000,
  );
  const isPaidCall = (event: AnalyticsEventRow) => {
    const eventName = normalizeAnalyticsEventName(event.eventName);
    return eventName === "paid_tool_call" ||
      (isToolStart(event) && (event.tier === "team" || event.tier === "x402") && !hasPaidEventFor(event, events));
  };
  const inWindow = (cutoff: number) => events.filter(event => event.ts >= cutoff && event.ts <= now);
  const uniqueClients = (rows: AnalyticsEventRow[]) => new Set(rows.map(event => event.clientHash).filter(Boolean)).size;
  const toolRows = (rows: AnalyticsEventRow[]) => rows.filter(isToolStart);
  const connectionRows = (rows: AnalyticsEventRow[]) => rows.filter(event => {
    const eventName = normalizeAnalyticsEventName(event.eventName);
    return eventName === "mcp_connection" || isToolStart(event);
  });
  const summarize = (rows: AnalyticsEventRow[]) => {
    const calls = toolRows(rows);
    const paidCalls = rows.filter(isPaidCall);
    const monitorPreviewRows = rows.filter(event =>
      (isToolStart(event) && event.tool === "preview_monitor") ||
      normalizeAnalyticsEventName(event.eventName) === "monitor_preview_completed",
    );
    const authorizedMonitorRows = calls.filter(event =>
      Boolean(event.tool) &&
      (MONITOR_TOOLS as readonly string[]).includes(event.tool as string) &&
      (event.tier === "team" || event.tier === "free_monitor"),
    );
    const freeMonitorRows = calls.filter(event =>
      Boolean(event.tool) &&
      (MONITOR_TOOLS as readonly string[]).includes(event.tool as string) &&
      event.tier === "free_monitor",
    );
    return {
      uniqueMcpClients: uniqueClients(connectionRows(rows)),
      uniqueToolUsers: uniqueClients(calls),
      toolCalls: calls.length,
      paidUsers: uniqueClients(paidCalls),
      paidCalls: paidCalls.length,
      paymentRequiredEvents: rows.filter(event => normalizeAnalyticsEventName(event.eventName) === "payment_required").length,
      paidIntentEvents: rows.filter(event => normalizeAnalyticsEventName(event.eventName) === "paid_intent").length,
      monitorIntentEvents: rows.filter(event => normalizeAnalyticsEventName(event.eventName) === "monitor_intent").length,
      monitorPreviewUsers: uniqueClients(monitorPreviewRows),
      authorizedMonitorUsers: uniqueClients(authorizedMonitorRows),
      freeMonitorUsers: uniqueClients(freeMonitorRows),
      persistentMonitorCreators: uniqueClients(rows.filter(event => normalizeAnalyticsEventName(event.eventName) === "persistent_monitor_created")),
      persistentMonitorFirstRunUsers: uniqueClients(rows.filter(event => normalizeAnalyticsEventName(event.eventName) === "persistent_monitor_first_run")),
      qualifiedActivationUsers: uniqueClients([...monitorPreviewRows, ...authorizedMonitorRows]),
      firstSuccessfulToolCallUsers: uniqueClients(rows.filter(event => normalizeAnalyticsEventName(event.eventName) === "first_successful_tool_call")),
      referredToolCalls: calls.filter(event => Boolean(event.referralCode)).length,
      referredFirstSuccessfulToolCallUsers: uniqueClients(rows.filter(event => normalizeAnalyticsEventName(event.eventName) === "referred_first_successful_tool_call")),
    };
  };

  const last7Days = summarize(inWindow(cutoff7));
  const last30Rows = inWindow(cutoff30);
  const last30Days = summarize(last30Rows);
  const daysByClient = new Map<string, Set<string>>();
  for (const event of toolRows(last30Rows)) {
    if (!event.clientHash) continue;
    const days = daysByClient.get(event.clientHash) ?? new Set<string>();
    days.add(new Date(event.ts).toISOString().slice(0, 10));
    daysByClient.set(event.clientHash, days);
  }
  const repeatUsers = [...daysByClient.values()].filter(days => days.size >= 2).length;
  const referredDaysByClient = new Map<string, Set<string>>();
  for (const event of toolRows(last30Rows).filter(row => Boolean(row.referralCode))) {
    if (!event.clientHash) continue;
    const days = referredDaysByClient.get(event.clientHash) ?? new Set<string>();
    days.add(new Date(event.ts).toISOString().slice(0, 10));
    referredDaysByClient.set(event.clientHash, days);
  }
  const referredRepeatUsers = [...referredDaysByClient.values()].filter(days => days.size >= 2).length;
  const appByClient = new Map<string, string>();
  for (const event of last30Rows) {
    if (event.clientHash && event.mcpClientId && normalizeAnalyticsEventName(event.eventName) === "mcp_connection") {
      appByClient.set(event.clientHash, mcpAppName(event.mcpClientId));
    }
  }
  const callsByClient = new Map<string, Map<string, number>>();
  for (const event of toolRows(last30Rows)) {
    if (!event.clientHash || !event.tool) continue;
    const calls = callsByClient.get(event.clientHash) ?? new Map<string, number>();
    calls.set(event.tool, (calls.get(event.tool) ?? 0) + 1);
    callsByClient.set(event.clientHash, calls);
  }
  const automatedSweepClients = [...callsByClient.values()].filter(calls =>
    calls.size >= SWEEP_MIN_DISTINCT_TOOLS && Math.max(...calls.values()) <= SWEEP_MAX_CALLS_PER_TOOL,
  ).length;
  const toolUsersByApp = [...callsByClient.keys()].reduce<Record<string, number>>((result, clientHash) => {
    const app = appByClient.get(clientHash) ?? "unknown";
    result[app] = (result[app] ?? 0) + 1;
    return result;
  }, {});
  const byToolLast30Days = last30Rows
    .filter(event => isToolStart(event) && Boolean(event.tool))
    .reduce<Record<string, number>>((result, event) => {
      result[event.tool as string] = (result[event.tool as string] ?? 0) + 1;
      return result;
    }, {});

  return {
    last7Days,
    last30Days: {
      ...last30Days,
      repeatUsers,
      referredRepeatUsers,
      engagedToolUsers: callsByClient.size - automatedSweepClients,
      automatedSweepClients,
      toolUsersByApp,
      firstPaidCallUsers: last30Days.paidUsers,
      conversionToFirstPaidCall: last30Days.uniqueToolUsers === 0
        ? 0
        : +(last30Days.paidUsers / last30Days.uniqueToolUsers).toFixed(4),
      byTool: byToolLast30Days,
    },
  };
}

export function normalizeCheckoutFunnel(checkoutStarted: number, checkoutCompleted: number) {
  const rawStarts = Math.max(0, checkoutStarted);
  const completed = Math.max(0, checkoutCompleted);
  return {
    checkoutStarts: Math.max(rawStarts, completed),
    checkoutStartsRaw: rawStarts,
    checkoutCompleted: completed,
    checkoutStartCoverage: completed === 0 ? 1 : +(rawStarts / completed).toFixed(4),
  };
}

/**
 * A refused tool call or monitor action (missing key, payment, quota, plan
 * limit). Web routes render it as an HTTP error; MCP renders it in-band.
 */
export class GateDenial {
  constructor(
    readonly status: number,
    readonly error: string,
    readonly message: string,
    readonly details: Record<string, unknown> = {},
  ) {}
}

/**
 * Return a tools/call denial as an `isError` tool result over HTTP 200. MCP
 * clients show tool results to the model, but treat non-2xx responses as
 * transport failures (and a 401 as an OAuth challenge), which hides the free
 * and upgrade paths in the payload from the agent and the user.
 */
export function mcpGateResult(denial: GateDenial, requestId: number | string | null, sessionId: string | null): Response {
  const { details } = denial;
  const text = [
    denial.message,
    details.nextAction,
    details.upgradeMessage,
    details.startFreeUrl ? `Start free, no card: ${details.startFreeUrl}` : null,
    details.upgradeUrl ? `Plans: ${details.upgradeUrl}` : null,
    details.connectKey,
  ].filter((line): line is string => typeof line === "string" && line.length > 0).join("\n");
  const headers = new Headers({ "Content-Type": "application/json" });
  if (sessionId) headers.set("mcp-session-id", sessionId);
  return new Response(JSON.stringify({
    jsonrpc: "2.0",
    id: requestId,
    result: {
      content: [
        { type: "text", text },
        { type: "text", text: JSON.stringify({ error: denial.error, status: denial.status, ...details }) },
      ],
      isError: true,
    },
  }), { status: 200, headers });
}

export function getMcpClientIdentifier(
  request: Request,
  body?: { params?: { clientInfo?: { name?: string; version?: string } } } | null,
): string | null {
  const headerValue = request.headers.get("x-mcp-client-id")?.trim() ||
    request.headers.get("mcp-client-id")?.trim() ||
    request.headers.get("mcp-client-name")?.trim();
  if (headerValue) return headerValue.slice(0, 160);

  const clientInfo = body?.params?.clientInfo;
  if (clientInfo?.name?.trim()) {
    const version = clientInfo.version?.trim();
    return `${clientInfo.name.trim()}${version ? `/${version}` : ""}`.slice(0, 160);
  }

  return null;
}

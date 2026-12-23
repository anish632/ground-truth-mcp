/**
 * What a monitor reads from a page, and how two readings are compared.
 *
 * Signals come from the text a visitor can see. Matching raw HTML picks up
 * JavaScript tokens such as `$1` or `$L12` as prices, and those change on every
 * deploy of the watched site, which turns into false "price changed" alerts.
 */

/**
 * Stored with each pricing reading. Bump it when extraction rules change:
 * readings from different versions are not comparable, so the first run after
 * an upgrade becomes the new baseline instead of a false change.
 */
export const PRICING_EXTRACTOR_VERSION = 2;

const MAX_PRICES = 60;
const HIDDEN_ELEMENTS = /<(script|style|noscript|template|svg)\b[^>]*>[\s\S]*?<\/\1\s*>/gi;
const COMMENTS = /<!--[\s\S]*?-->/g;
const TAGS = /<[^>]+>/g;
const ENTITIES: Record<string, string> = {
  "&nbsp;": " ", "&#160;": " ", "&#xa0;": " ", "&amp;": "&", "&dollar;": "$", "&#36;": "$", "&euro;": "€", "&pound;": "£",
};

/** Visible text split where the markup splits it, so a heading stays its own chunk. */
function visibleChunks(html: string): string[] {
  return html
    .replace(COMMENTS, "")
    .replace(HIDDEN_ELEMENTS, "\n")
    .replace(TAGS, "\n")
    .replace(/&(?:nbsp|amp|dollar|euro|pound|#160|#xa0|#36);/gi, entity => ENTITIES[entity.toLowerCase()] ?? entity)
    .split("\n")
    .map(chunk => chunk.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

export function visibleText(html: string): string {
  return visibleChunks(html).join(" ");
}

// An amount, then an optional "/mo" or "per user" period. Magnitudes such as
// "$10M raised" or "$100K revenue" are company facts, not prices.
const PRICE = /([$€£])\s?((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)(?![\d]|[.,]\d|[kmb]\b|\s?(?:million|billion)\b)(?:\s*(?:\/|\bper\b)\s*(month|mo|year|yr|user|seat|member|editor|request|req|call|token)\b)?/gi;
const PERIODS: Record<string, string> = { month: "mo", year: "yr", request: "req" };
const PLAN_NAME = /^(free|hobby|starter|basic|essentials?|individual|personal|standard|plus|pro|professional|premium|advanced|team|teams|business|growth|scale|max|ultimate|organization|enterprise)(?:\s+(?:plan|tier))?$/i;

export function extractPricingSignals(body: string) {
  const chunks = visibleChunks(body);
  const text = chunks.join(" ");
  const prices = new Set<string>();
  for (const [, currency, amount, period] of text.matchAll(PRICE)) {
    const unit = period?.toLowerCase();
    prices.add(`${currency}${amount}${unit ? `/${PERIODS[unit] ?? unit}` : ""}`);
  }
  const pricesFound = [...prices].slice(0, MAX_PRICES);
  // Plan names are short standalone labels. Matching them inside sentences
  // reports ordinary marketing copy ("free your team") as packaging.
  const plansDetected = [...new Set(chunks.map(chunk => chunk.match(PLAN_NAME)?.[1].toLowerCase()).filter((name): name is string => Boolean(name)))];

  return {
    pricesFound,
    plansDetected,
    hasFreeOption: plansDetected.includes("free") ||
      pricesFound.some(price => /^[$€£]0(?:\.0+)?(?:\/|$)/.test(price)) ||
      /free\s*(?:plan|tier|forever|trial)/i.test(text),
    hasFreeTrial: /free\s*trial|try\s*(?:it\s*)?(?:for\s*)?free|start\s*free/i.test(text),
    pageLength: body.length,
  };
}

function parseReading(value: string | null): Record<string, unknown> | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed as Record<string, unknown> : null;
  } catch {
    return null;
  }
}

/** Page size varies with ads, nonces, and build hashes; it is context, not a signal. */
const CONTEXT_KEYS = new Set(["pageLength", "extractor"]);

function comparable(value: unknown): string {
  return JSON.stringify(Array.isArray(value) && value.every(item => typeof item === "string") ? [...value].sort() : value ?? null);
}

function changedKeys(oldReading: Record<string, unknown>, newReading: Record<string, unknown>): string[] {
  return [...new Set([...Object.keys(oldReading), ...Object.keys(newReading)])]
    .filter(key => !CONTEXT_KEYS.has(key) && comparable(oldReading[key]) !== comparable(newReading[key]));
}

export function detectMonitorChanges(oldValue: string | null, newValue: string): { changed: boolean; confidence: number } {
  if (!oldValue || oldValue === newValue) return { changed: false, confidence: 1.0 };
  const oldReading = parseReading(oldValue);
  const newReading = parseReading(newValue);
  if (!oldReading || !newReading) return { changed: true, confidence: 0.7 };
  if (oldReading.extractor !== newReading.extractor) return { changed: false, confidence: 1.0 };
  return changedKeys(oldReading, newReading).length > 0
    ? { changed: true, confidence: 0.95 }
    : { changed: false, confidence: 1.0 };
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

const FIELD_LABELS: Record<string, string> = {
  status: "HTTP status", accessible: "Reachable", contentType: "Content type", version: "Version", name: "Package name",
  supported: "Claim found on page", keywordMatches: "Claim words found", hasFreeOption: "Free option", hasFreeTrial: "Free trial",
};

function display(value: unknown): string {
  if (value === true) return "yes";
  if (value === false) return "no";
  return value === null || value === undefined ? "none" : String(value).slice(0, 200);
}

/** One plain sentence per difference, for alerts, share pages, and agents. Empty when nothing changed. */
export function describeMonitorChange(oldValue: string | null, newValue: string | null): string[] {
  if (!newValue || !detectMonitorChanges(oldValue, newValue).changed) return [];
  const oldReading = parseReading(oldValue);
  const newReading = parseReading(newValue);
  if (!oldReading || !newReading) return ["The observed value changed."];

  const lines: string[] = [];
  for (const key of changedKeys(oldReading, newReading)) {
    if (key === "pricesFound" || key === "plansDetected") {
      const noun = key === "pricesFound" ? "Prices" : "Plans";
      const before = strings(oldReading[key]);
      const after = strings(newReading[key]);
      if (key === "pricesFound" && before.length > 0 && after.length === 0) {
        lines.push("No prices were readable this time. The page may have changed layout or blocked the check; confirm it before acting.");
        continue;
      }
      const added = after.filter(item => !before.includes(item));
      const removed = before.filter(item => !after.includes(item));
      if (added.length > 0) lines.push(`${noun} added: ${added.join(", ")}`);
      if (removed.length > 0) lines.push(`${noun} removed: ${removed.join(", ")}`);
    } else if (key === "matchResults") {
      const before = new Map((oldReading.matchResults as { keyword: string; found: boolean }[] ?? []).map(match => [match.keyword, match.found]));
      for (const match of newReading.matchResults as { keyword: string; found: boolean }[] ?? []) {
        if (before.get(match.keyword) !== match.found) lines.push(`"${match.keyword}" ${match.found ? "now appears on" : "no longer appears on"} the page`);
      }
    } else if (FIELD_LABELS[key]) {
      lines.push(`${FIELD_LABELS[key]}: ${display(oldReading[key])} → ${display(newReading[key])}`);
    }
  }
  return lines.length > 0 ? lines : ["The observed value changed."];
}

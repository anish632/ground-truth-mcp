import { describe, expect, it } from "vitest";
import { parseHTML } from "linkedom";
import type { CompareReading } from "./compare";
import {
  PRICE_HISTORY_BATCH, PRICE_HISTORY_KEY, TRACKED_PRODUCTS, dueProducts, getPriceHistoryFeed, getPriceHistoryHtml, getPriceHistoryIndexHtml,
  isRecorded, priceHistorySitemapEntries, recordReading, updatePriceHistories, type PriceHistories, type PriceHistory,
} from "./price-history";

const at = (dayOfMonth: number, hour = 0) => new Date(Date.UTC(2027, 0, dayOfMonth, hour)).toISOString();
const reading = (prices: string[], plans = ["free", "pro"], error?: string): CompareReading =>
  ({ url: "https://linear.app/pricing", name: "Linear", prices, plans, hasFreeOption: false, hasFreeTrial: false, ...(error ? { error } : {}) });
const run = (...readings: CompareReading[]) => readings.reduce<PriceHistories[string] | undefined>((entry, next, index) => recordReading(entry, next, at(index + 1)), undefined) as PriceHistory;
const linear = TRACKED_PRODUCTS.find(product => product.slug === "linear")!;

describe("recording price history", () => {
  it("publishes a change only after a second check agrees, dated to the first", () => {
    const once = run(reading(["$0", "$10/user"]), reading(["$0", "$12/user"]));
    expect(once.changes).toEqual([]);
    expect(once.prices).toEqual(["$0", "$10/user"]);
    const twice = recordReading(once, reading(["$12/user", "$0"]), at(3)) as PriceHistory;
    expect(twice.changes).toEqual([{ at: at(2), lines: ["Prices added: $12/user", "Prices removed: $10/user"] }]);
    expect(twice.prices).toContain("$12/user");
    expect(twice.pending).toBeNull();
  });

  it("ignores a one-off difference, a reorder, and two differences that disagree", () => {
    expect(run(reading(["$0", "$10"]), reading(["$0", "$99"]), reading(["$10", "$0"]))).toMatchObject({ changes: [], pending: null });
    expect(run(reading(["$0", "$10"]), reading(["$0", "$12"]), reading(["$0", "$13"])).changes).toEqual([]);
  });

  it("keeps the record when a page is blocked, empty, or served in another currency", () => {
    for (const bad of [reading([], [], "This page couldn't be read."), reading([]), reading(["€9", "€0"])]) {
      expect(run(reading(["$0", "$10"]), bad, bad)).toMatchObject({ prices: ["$0", "$10"], changes: [], failing: true, checkedAt: at(1), attemptedAt: at(3) });
    }
    expect(isRecorded(recordReading(undefined, reading([], [], "Blocked"), at(1)))).toBe(false);
  });

  it("starts from a new reading without a change when the reading rules change", () => {
    const old = { ...run(reading(["$10"])), extractor: 1 };
    expect(recordReading(old, reading(["$10", "$20"]), at(2))).toMatchObject({ prices: ["$10", "$20"], changes: [] });
  });
});

describe("scheduling", () => {
  it("checks a limited batch, oldest first, and rechecks unconfirmed changes sooner", () => {
    expect(new Set(TRACKED_PRODUCTS.map(product => product.slug)).size).toBe(TRACKED_PRODUCTS.length);
    expect(dueProducts({}, Date.now())).toHaveLength(PRICE_HISTORY_BATCH);
    const all: PriceHistories = Object.fromEntries(TRACKED_PRODUCTS.map(product => [product.slug, run(reading(["$10"]))]));
    expect(dueProducts(all, Date.parse(at(1, 22)))).toEqual([]);
    all.linear = { ...all.linear, pending: { prices: ["$12"], plans: [], at: at(1) } } as PriceHistory;
    expect(dueProducts(all, Date.parse(at(1, 7))).map(product => product.slug)).toEqual(["linear"]);
  });

  it("covers every page within a day and never overwrites a record it couldn't load", async () => {
    const store = new Map<string, string>();
    const kv = { get: async (key: string) => JSON.parse(store.get(key) ?? "null"), put: async (key: string, value: string) => { store.set(key, value); } } as any;
    const seen: string[] = [];
    for (let hour = 0; hour < 22; hour++) await updatePriceHistories(kv, async (url, name) => { seen.push(name); return reading(["$10"]); }, new Date(at(1, hour)));
    expect(seen.sort()).toEqual(TRACKED_PRODUCTS.map(product => product.name).sort());
    const before = store.get(PRICE_HISTORY_KEY);
    await expect(updatePriceHistories({ ...kv, get: async () => { throw new Error("KV down"); } }, async () => reading(["$1"]))).rejects.toThrow("KV down");
    expect(store.get(PRICE_HISTORY_KEY)).toBe(before);
  });
});

describe("history pages", () => {
  const changed = run(reading(["$10/user"]), reading(["$12/user"], ["<b>pro"]), reading(["$12/user"], ["<b>pro"]));

  it("shows the record, escapes page text, and hands the page to the watchlist", () => {
    const html = getPriceHistoryHtml(linear, changed);
    const { document } = parseHTML(html);
    expect(document.querySelector(".changes")!.textContent).toContain("January 2, 2027");
    expect(document.querySelector(".changes")!.textContent).toContain("Prices added: $12/user");
    expect(html).not.toContain("<b>pro");
    expect(document.querySelector("[data-watch]")!.getAttribute("href")).toBe("/watch?type=pricing_page&target=https%3A%2F%2Flinear.app%2Fpricing");
    expect(html).not.toContain("noindex");
  });

  it("keeps pages without a record out of search", () => {
    expect(getPriceHistoryHtml(linear, undefined)).toContain("noindex");
    expect(priceHistorySitemapEntries({})).toEqual([{ path: "/pricing-history" }]);
    expect(priceHistorySitemapEntries({ linear: changed })[1]).toEqual({ path: "/pricing-history/linear", lastmod: at(2) });
  });

  it("lists changes on the index and in a well-formed feed", () => {
    expect(getPriceHistoryIndexHtml({ linear: changed })).toContain("Prices removed: $10/user");
    const feed = getPriceHistoryFeed({ linear: changed });
    expect(feed.match(/<entry>/g)).toHaveLength(1);
    expect(feed).toContain("Linear pricing changed");
    expect(feed).not.toContain("<b>pro");
    expect(getPriceHistoryFeed({})).toContain("<updated>");
  });
});

import { describe, expect, it } from "vitest";
import { parseHTML } from "linkedom";
import { canTakePayments } from "./product-contract";
import { COMPARE_TOPICS, getComparePageHtml, getCompareTopicHtml, parseComparePages, renderComparison, toCompareReading, type CompareReading } from "./compare";

const checkedAt = "2026-12-22T10:00:00.000Z";
const readings = (count: number): CompareReading[] => Array.from({ length: count }, (_, index) => ({
  url: `https://vendor${index}.test/pricing`, name: `Vendor ${index}`, prices: ["$0", "$10/user"], plans: ["free", "pro"], hasFreeOption: true, hasFreeTrial: false,
}));
const watchLinks = (html: string) => [...parseHTML(`<body>${html}</body>`).document.querySelectorAll("a[data-watch]")]
  .map(link => ({ text: link.textContent!, targets: new URL(link.getAttribute("href")!, "https://gt.test").searchParams.getAll("target") }));

describe("checkout", () => {
  it("never sells on the public site with a Stripe test key", () => {
    expect(canTakePayments("sk_test_example", "app.example.com")).toBe(false);
    expect(canTakePayments("rk_test_example", "app.example.com")).toBe(false);
    expect(canTakePayments("sk_test_example", "localhost")).toBe(true);
    expect(canTakePayments("sk_live_example", "app.example.com")).toBe(true);
  });
});

describe("comparing pricing pages", () => {
  it("accepts bare domains, drops duplicates, and explains bad input", () => {
    expect(parseComparePages(["linear.app/pricing", " https://asana.com/pricing#plans ", "https://linear.app/pricing"])).toEqual(["https://linear.app/pricing", "https://asana.com/pricing"]);
    expect(parseComparePages(["a.com", "https://a.com/"])).toContain("two different");
    expect(parseComparePages(["a.com", "b.com", "c.com", "d.com", "e.com", "f.com"])).toContain("up to 5");
    for (const bad of ["javascript:alert(1)", "ftp://a.com", "http://localhost", "https://me:pw@a.com"]) expect(parseComparePages([bad, "b.com"])).toContain("isn't a public web address");
    expect(parseComparePages("a.com")).toContain("at least two");
  });

  it("offers a free watch for three pages and the paid plan for more", () => {
    expect(watchLinks(renderComparison(readings(3), checkedAt))).toEqual([{ text: "Watch all 3 free", targets: readings(3).map(reading => reading.url) }]);
    const paid = watchLinks(renderComparison(readings(5), checkedAt));
    expect(paid.map(link => link.text)).toEqual(["Watch all 5 for $9/month", "Watch the first 3 free"]);
    expect(paid.map(link => link.targets.length)).toEqual([5, 3]);
  });

  it("escapes page-supplied text and never offers to watch an unreadable page", () => {
    const hostile = { ...readings(1)[0], name: "<img src=x onerror=alert(1)>", plans: ["<script>"] };
    const unreadable = toCompareReading("https://js-only.test/pricing", "JS only", { status: "baseline_ready", baseline: { pricesFound: [] } });
    const html = renderComparison([hostile, unreadable], checkedAt);
    expect(html).not.toMatch(/<img|<script>/);
    expect(html).toContain("No prices found");
    expect(watchLinks(html)[0].targets).toEqual([hostile.url]);
  });

  it("claims a free plan only when the page lists $0", () => {
    const trialOnly = { ...readings(1)[0], prices: ["$25/seat", "$0.39"], hasFreeTrial: true };
    const html = renderComparison([trialOnly], checkedAt);
    expect(html).toContain("Mentions a free trial");
    expect(html).not.toContain("$0 listed");
    expect(renderComparison(readings(1), checkedAt)).toContain("$0 listed");
  });

  it("serves readable category pages without JavaScript", () => {
    for (const slug of Object.keys(COMPARE_TOPICS)) {
      const { document } = parseHTML(getCompareTopicHtml(slug, readings(3), checkedAt));
      expect(document.querySelectorAll("tbody tr")).toHaveLength(3);
      expect(document.querySelector('link[rel="canonical"]')!.getAttribute("href")).toMatch(new RegExp(`/compare/${slug}$`));
    }
    expect(parseHTML(getComparePageHtml()).document.querySelectorAll("#compare input")).toHaveLength(5);
  });
});

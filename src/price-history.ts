/**
 * Public price-history pages: a dated record of what well-known pricing pages list.
 *
 * These pages make claims about other companies, so a difference is published
 * only after two separate checks agree on it. One odd response (an A/B test, a
 * regional page, a half-rendered deploy) never becomes a "price change".
 */
import { COMPARE_TOPICS, escapeHtml, priceHistorySlug, watchSetUrl, type CompareReading } from "./compare";
import { PRICING_EXTRACTOR_VERSION, describeMonitorChange } from "./monitor-signals";
import { PUBLIC_APP_ORIGIN, shell } from "./site-pages";

export const PRICE_HISTORY_KEY = "price-history:v1";
export const PRICE_HISTORY_BATCH = 5;
const HOUR_MS = 60 * 60 * 1000;
/** A little under a day, so an hourly cron doesn't drift later every day. */
const CHECK_EVERY_MS = 23 * HOUR_MS;
const RECHECK_AFTER_MS = 6 * HOUR_MS;
const MAX_CHANGES = 200;
const FEED_ENTRIES = 50;

export interface TrackedProduct { slug: string; name: string; url: string; topic: string }

export const TRACKED_PRODUCTS: TrackedProduct[] = Object.entries(COMPARE_TOPICS)
  .flatMap(([topic, { pages }]) => pages.map(page => ({ slug: priceHistorySlug(page.name), name: page.name, url: page.url, topic })));

interface Listing { prices: string[]; plans: string[] }
export interface PriceChange { at: string; lines: string[] }
export interface PriceHistory extends Listing {
  extractor: number;
  startedAt: string;
  /** Last check that could read the page. */
  checkedAt: string;
  /** Last check of any kind, used for scheduling. */
  attemptedAt: string;
  failing: boolean;
  /** A difference seen once and waiting for a second check. */
  pending: (Listing & { at: string }) | null;
  /** Newest first. */
  changes: PriceChange[];
}
/** Products that have never been read successfully only carry the attempt time. */
export type PriceHistories = Record<string, PriceHistory | { attemptedAt: string }>;

export function isRecorded(entry: PriceHistories[string] | undefined): entry is PriceHistory {
  return entry !== undefined && "startedAt" in entry;
}

const sameItems = (a: string[], b: string[]) => a.length === b.length && [...a].sort().join("\n") === [...b].sort().join("\n");
const sameListing = (a: Listing, b: Listing) => sameItems(a.prices, b.prices) && sameItems(a.plans, b.plans);
const currencies = (listing: Listing) => new Set(listing.prices.map(price => price[0]));

/** Fold one check into a product's history. */
export function recordReading(entry: PriceHistories[string] | undefined, reading: CompareReading, now: string): PriceHistories[string] {
  const listing: Listing = { prices: reading.prices, plans: reading.plans };
  if (reading.error || !reading.prices.length) return isRecorded(entry) ? { ...entry, attemptedAt: now, failing: true } : { attemptedAt: now };
  if (!isRecorded(entry)) {
    return { ...listing, extractor: PRICING_EXTRACTOR_VERSION, startedAt: now, checkedAt: now, attemptedAt: now, failing: false, pending: null, changes: [] };
  }
  // New reading rules see the page differently; that isn't the company changing its prices.
  if (entry.extractor !== PRICING_EXTRACTOR_VERSION) return { ...entry, ...listing, extractor: PRICING_EXTRACTOR_VERSION, checkedAt: now, attemptedAt: now, failing: false, pending: null };
  // Another currency means the site served another region's page.
  if (![...currencies(listing)].some(currency => currencies(entry).has(currency))) return { ...entry, attemptedAt: now, failing: true };

  const seen = { ...entry, checkedAt: now, attemptedAt: now, failing: false };
  if (sameListing(entry, listing)) return { ...seen, pending: null };
  if (!entry.pending || !sameListing(entry.pending, listing)) return { ...seen, pending: { ...listing, at: now } };
  const asReading = ({ prices, plans }: Listing) => JSON.stringify({ pricesFound: prices, plansDetected: plans, extractor: PRICING_EXTRACTOR_VERSION });
  const change = { at: entry.pending.at, lines: describeMonitorChange(asReading(entry), asReading(listing)) };
  return { ...seen, ...listing, pending: null, changes: [change, ...entry.changes].slice(0, MAX_CHANGES) };
}

/** The products to check now, longest-waiting first. */
export function dueProducts(histories: PriceHistories, now: number): TrackedProduct[] {
  const attempted = (product: TrackedProduct) => Date.parse(histories[product.slug]?.attemptedAt ?? "") || 0;
  return TRACKED_PRODUCTS
    .filter(product => {
      const entry = histories[product.slug];
      const recheck = isRecorded(entry) && (entry.pending !== null || entry.failing);
      return now - attempted(product) >= (recheck ? RECHECK_AFTER_MS : CHECK_EVERY_MS);
    })
    .sort((a, b) => attempted(a) - attempted(b))
    .slice(0, PRICE_HISTORY_BATCH);
}

/** Check whatever is due and save it. A failed load throws, so it can't be mistaken for an empty history and overwrite it. */
export async function updatePriceHistories(kv: Pick<KVNamespace, "get" | "put">, read: (url: string, name: string) => Promise<CompareReading>, now = new Date()): Promise<number> {
  const histories = await kv.get(PRICE_HISTORY_KEY, "json") as PriceHistories | null ?? {};
  const due = dueProducts(histories, now.getTime());
  if (!due.length) return 0;
  const readings = await Promise.all(due.map(product => read(product.url, product.name)));
  due.forEach((product, index) => { histories[product.slug] = recordReading(histories[product.slug], readings[index], now.toISOString()); });
  await kv.put(PRICE_HISTORY_KEY, JSON.stringify(histories));
  return due.length;
}

const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
const time = (iso: string) => `<time datetime="${iso}">${day(iso)}</time>`;
const FEED_LINK = `<link rel="alternate" type="application/atom+xml" title="SaaS pricing changes" href="${PUBLIC_APP_ORIGIN}/pricing-history/feed.xml">`;
const STYLE = `
    .row{display:flex;flex-wrap:wrap;gap:12px;margin-top:16px}
    .changes{list-style:none;padding:0;margin:0}.changes li{padding:14px 0;border-bottom:1px solid var(--line)}.changes ul{padding-left:18px;color:var(--muted)}.changes ul li{padding:2px 0;border:0}
    .links{padding:0;list-style:none;display:grid;gap:10px}`;
const WATCH_SCRIPT = `
document.addEventListener("click",function(event){
  var link=event.target.closest("[data-watch]");if(!link)return;
  if(new URLSearchParams(location.search).get("gt_test")==="1"&&link.href.indexOf("gt_test")===-1)link.href+="&gt_test=1";
  try{fetch("/api/event",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:"compare_watch_click"}),keepalive:true}).catch(function(){})}catch(error){}
});`;

const changeItem = (change: PriceChange, name = "") => `<li><strong>${name}${time(change.at)}</strong><ul>${change.lines.map(line => `<li>${escapeHtml(line)}</li>`).join("")}</ul></li>`;

function allChanges(histories: PriceHistories): { product: TrackedProduct; change: PriceChange }[] {
  return TRACKED_PRODUCTS
    .flatMap(product => {
      const entry = histories[product.slug];
      return isRecorded(entry) ? entry.changes.map(change => ({ product, change })) : [];
    })
    .sort((a, b) => b.change.at.localeCompare(a.change.at));
}

export function getPriceHistoryIndexHtml(histories: PriceHistories): string {
  const recent = allChanges(histories).slice(0, 20);
  const rows = TRACKED_PRODUCTS.map(product => {
    const entry = histories[product.slug];
    const last = !isRecorded(entry) ? "Not recorded yet" : entry.changes.length ? time(entry.changes[0].at) : `None since ${time(entry.startedAt)}`;
    return `<tr><th scope="row"><a href="/pricing-history/${product.slug}">${escapeHtml(product.name)}</a></th><td>${last}</td></tr>`;
  }).join("");
  return shell({
    title: "SaaS pricing changes: a dated history",
    description: `Price and plan changes on ${TRACKED_PRODUCTS.length} SaaS pricing pages, checked daily and dated. Free to read, with a feed.`,
    path: "/pricing-history",
    head: FEED_LINK,
    style: STYLE,
    body: `
    <h1>SaaS pricing changes, dated.</h1>
    <p class="lead">Ground Truth reads ${TRACKED_PRODUCTS.length} pricing pages about once a day and records when the listed prices or plan names change. A change appears after two checks agree.</p>
    <section><h2>Latest changes</h2>${recent.length ? `<ul class="changes">${recent.map(({ product, change }) => changeItem(change, `<a href="/pricing-history/${product.slug}">${escapeHtml(product.name)}</a>, `)).join("")}</ul>` : "<p>No changes recorded yet. Recording has only just started.</p>"}
    <p class="hint"><a href="/pricing-history/feed.xml">Follow the feed</a> in a reader or Slack.</p></section>
    <section><h2>Pages on record</h2><table><thead><tr><th scope="col">Product</th><th scope="col">Last change</th></tr></thead><tbody>${rows}</tbody></table></section>
    <section><h2>Not on the list?</h2><p>Watch any public pricing page yourself. Three are free, with no signup.</p><div class="row"><a class="button" href="/watch">Watch a page free</a></div></section>`,
  });
}

export function getPriceHistoryHtml(product: TrackedProduct, entry: PriceHistories[string] | undefined): string {
  const name = escapeHtml(product.name);
  const path = `/pricing-history/${product.slug}`;
  const title = `${product.name} pricing history: listed prices and changes`;
  const description = `The prices and plan names on ${product.name}'s pricing page, and the dates they changed. Checked about once a day.`;
  const recorded = isRecorded(entry);
  const list = (items: string[]) => escapeHtml(items.join(", ")) || "None found";
  const related = TRACKED_PRODUCTS.filter(other => other.topic === product.topic && other.slug !== product.slug);
  // A page with nothing recorded has nothing for a searcher.
  const head = recorded
    ? `${FEED_LINK}<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@type": "WebPage", name: title, url: PUBLIC_APP_ORIGIN + path, dateModified: entry.changes[0]?.at ?? entry.startedAt, description })}</script>`
    : `<meta name="robots" content="noindex">`;
  return shell({
    title, description, path, head,
    style: STYLE,
    body: `
    <h1>${name} pricing history</h1>
    ${recorded ? `<p class="lead">${entry.changes.length ? `The last change on ${name}'s pricing page was recorded on ${time(entry.changes[0].at)}.` : `No changes recorded on ${name}'s pricing page since ${time(entry.startedAt)}, when this record began.`}</p>
    <section><h2>Listed on the page</h2><table><tbody><tr><th scope="row">Prices</th><td>${list(entry.prices)}</td></tr><tr><th scope="row">Plan names</th><td>${list(entry.plans)}</td></tr><tr><th scope="row">Last read</th><td>${time(entry.checkedAt)}</td></tr><tr><th scope="row">Source</th><td><a href="${escapeHtml(product.url)}" rel="nofollow noopener" target="_blank">${escapeHtml(product.url)}</a></td></tr></tbody></table>
    <p class="hint">Prices are listed as found and can include add-ons, usage rates or annual-billing prices. Check the source before you quote one.</p></section>
    ${entry.changes.length ? `<section><h2>Changes</h2><ul class="changes">${entry.changes.map(change => changeItem(change)).join("")}</ul></section>` : ""}` : `<p class="lead">This page hasn't been recorded yet. Checks run about once a day.</p>`}
    <section><h2>Know when ${name} changes its pricing</h2><p>Add this page to a free watchlist. It's checked every day, with no card or signup.</p><div class="row"><a class="button" data-watch href="${escapeHtml(watchSetUrl([product.url]))}">Watch this page free</a><a class="button quiet" href="/compare/${product.topic}">Compare with alternatives</a></div></section>
    <section><h2>Related pricing histories</h2><ul class="links">${related.map(other => `<li><a href="/pricing-history/${other.slug}">${escapeHtml(other.name)} pricing history</a></li>`).join("")}<li><a href="/pricing-history">All pricing changes</a></li></ul>
    <p class="hint">Ground Truth isn't affiliated with ${name}. A change is published after two checks agree, and dated to the first.</p></section>`,
    script: WATCH_SCRIPT,
  });
}

export function getPriceHistoryFeed(histories: PriceHistories): string {
  const entries = allChanges(histories).slice(0, FEED_ENTRIES);
  const started = TRACKED_PRODUCTS.map(product => histories[product.slug]).filter(isRecorded).map(entry => entry.startedAt).sort();
  const home = `${PUBLIC_APP_ORIGIN}/pricing-history`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>SaaS pricing changes</title>
  <id>${home}</id>
  <link href="${home}"/>
  <link rel="self" href="${home}/feed.xml"/>
  <updated>${entries[0]?.change.at ?? started[0] ?? "2026-12-22T00:00:00.000Z"}</updated>
  <author><name>Ground Truth</name></author>
${entries.map(({ product, change }) => `  <entry>
    <title>${escapeHtml(`${product.name} pricing changed`)}</title>
    <id>${home}/${product.slug}#${change.at}</id>
    <link href="${home}/${product.slug}"/>
    <updated>${change.at}</updated>
    <content type="text">${escapeHtml(change.lines.join("\n"))}</content>
  </entry>`).join("\n")}
</feed>
`;
}

/** Only pages with a record belong in the sitemap. */
export function priceHistorySitemapEntries(histories: PriceHistories): { path: string; lastmod?: string }[] {
  const pages = TRACKED_PRODUCTS.flatMap(product => {
    const entry = histories[product.slug];
    return isRecorded(entry) ? [{ path: `/pricing-history/${product.slug}`, lastmod: entry.changes[0]?.at ?? entry.startedAt }] : [];
  });
  return [{ path: "/pricing-history" }, ...pages];
}

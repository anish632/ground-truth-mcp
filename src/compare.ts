import { FREE_MONITOR_LIMIT, PAID_PLANS, PAID_PLAN_ORDER } from "./product-contract";
import { PUBLIC_APP_ORIGIN, shell } from "./site-pages";

export const COMPARE_MIN_PAGES = 2;
export const COMPARE_MAX_PAGES = 5;
const PRICES_SHOWN = 10;

/** Funnel events a browser may report. Everything else sent to /api/event is refused. */
export const COMPARE_CLIENT_EVENTS = ["compare_shared", "compare_watch_click", "compare_watch_created", "compare_checkout_click"] as const;
/** The demand-test funnel in order, as reported by /stats. */
export const COMPARE_FUNNEL_EVENTS = ["history_view", "compare_view", "compare_completed", ...COMPARE_CLIENT_EVENTS] as const;

export interface CompareReading {
  url: string;
  name: string;
  prices: string[];
  plans: string[];
  hasFreeOption: boolean;
  hasFreeTrial: boolean;
  error?: string;
}

export interface CompareTopic {
  title: string;
  heading: string;
  intro: string;
  pages: { name: string; url: string }[];
}

// Only pages whose prices are in the served HTML; checked by hand on 2026-12-22.
export const COMPARE_TOPICS: Record<string, CompareTopic> = {
  "project-management": {
    title: "Project management pricing: Linear, Asana, Notion, ClickUp, Trello",
    heading: "Project management pricing, side by side",
    intro: "The prices and plan names on five project management pricing pages.",
    pages: [
      { name: "Linear", url: "https://linear.app/pricing" },
      { name: "Asana", url: "https://asana.com/pricing" },
      { name: "Notion", url: "https://www.notion.com/pricing" },
      { name: "ClickUp", url: "https://clickup.com/pricing" },
      { name: "Trello", url: "https://trello.com/pricing" },
    ],
  },
  "help-desk": {
    title: "Help desk pricing: Zendesk, Intercom, Front",
    heading: "Help desk pricing, side by side",
    intro: "The prices and plan names on three customer support pricing pages.",
    pages: [
      { name: "Zendesk", url: "https://www.zendesk.com/pricing/" },
      { name: "Intercom", url: "https://www.intercom.com/pricing" },
      { name: "Front", url: "https://front.com/pricing" },
    ],
  },
  "email-api": {
    title: "Email API pricing: Resend, Postmark, Loops",
    heading: "Email API pricing, side by side",
    intro: "The prices and plan names on three developer email pricing pages.",
    pages: [
      { name: "Resend", url: "https://resend.com/pricing" },
      { name: "Postmark", url: "https://postmarkapp.com/pricing" },
      { name: "Loops", url: "https://loops.so/pricing" },
    ],
  },
  "managed-database": {
    title: "Managed database pricing: Supabase, PlanetScale, Turso",
    heading: "Managed database pricing, side by side",
    intro: "The prices and plan names on three managed database pricing pages.",
    pages: [
      { name: "Supabase", url: "https://supabase.com/pricing" },
      { name: "PlanetScale", url: "https://planetscale.com/pricing" },
      { name: "Turso", url: "https://turso.tech/pricing" },
    ],
  },
};

export function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

export function priceHistorySlug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
}

export function hostName(url: string): string {
  return new URL(url).hostname.replace(/^www\./, "");
}

/** Returns 2-5 distinct http(s) URLs, or a sentence telling the visitor what to fix. */
export function parseComparePages(input: unknown): string[] | string {
  const values = Array.isArray(input) ? input.filter((value): value is string => typeof value === "string" && value.trim() !== "") : [];
  const urls = new Set<string>();
  for (const value of values) {
    const trimmed = value.trim();
    try {
      const url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
      if (!/^https?:$/.test(url.protocol) || !url.hostname.includes(".") || url.username || url.password) throw new Error("unsupported");
      url.hash = "";
      urls.add(url.toString());
    } catch {
      return `"${trimmed.slice(0, 80)}" isn't a public web address.`;
    }
  }
  if (urls.size < COMPARE_MIN_PAGES) return "Add at least two different pricing pages.";
  if (urls.size > COMPARE_MAX_PAGES) return `Compare up to ${COMPARE_MAX_PAGES} pages at a time.`;
  return [...urls];
}

/** Turn a monitor preview response into a reading. */
export function toCompareReading(url: string, name: string, preview: Record<string, unknown> | null): CompareReading {
  const baseline = (preview?.baseline && typeof preview.baseline === "object" ? preview.baseline : {}) as Record<string, unknown>;
  const strings = (value: unknown) => Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
  const reading: CompareReading = {
    url, name,
    prices: strings(baseline.pricesFound),
    plans: strings(baseline.plansDetected),
    hasFreeOption: baseline.hasFreeOption === true,
    hasFreeTrial: baseline.hasFreeTrial === true,
  };
  if (preview?.status !== "baseline_ready") reading.error = /HTTP 40[13]/.test(String(preview?.error)) ? "This site doesn't allow automated reading." : "This page couldn't be read.";
  else if (!reading.prices.length) reading.error = "No prices found. They may load through JavaScript.";
  return reading;
}

export function watchSetUrl(urls: string[], utmSource?: string | null): string {
  const params = new URLSearchParams({ type: "pricing_page" });
  urls.forEach(url => params.append("target", url));
  if (utmSource) params.set("utm_source", utmSource);
  return `/watch?${params}`;
}

/** The comparison table and its next step. Shared by the API and the category pages. */
export function renderComparison(readings: CompareReading[], checkedAt: string, utmSource?: string | null): string {
  const rows = readings.map(reading => {
    const source = `<th scope="row"><a href="${escapeHtml(reading.url)}" rel="nofollow noopener" target="_blank">${escapeHtml(reading.name)}</a></th>`;
    if (reading.error) return `<tr>${source}<td colspan="3">${escapeHtml(reading.error)}</td></tr>`;
    const more = reading.prices.length - PRICES_SHOWN;
    // The page-level "free" signal also fires on free trials and add-ons, so a free plan is only claimed from a listed $0.
    const zero = reading.prices.some(price => /^[$€£]0(?:\.0+)?(?:\/|$)/.test(price));
    const free = [zero ? "$0 listed" : "", reading.hasFreeTrial ? "Mentions a free trial" : ""].filter(Boolean).join(", ") || "Not found";
    return `<tr>${source}<td data-label="Prices on the page">${escapeHtml(reading.prices.slice(0, PRICES_SHOWN).join(", "))}${more > 0 ? ` <span class="more">and ${more} more</span>` : ""}</td><td data-label="Plan words found">${escapeHtml(reading.plans.join(", ") || "None found")}</td><td data-label="Free">${free}</td></tr>`;
  }).join("");
  const watchable = readings.filter(reading => !reading.error).map(reading => reading.url);
  const entry = PAID_PLANS[PAID_PLAN_ORDER[0]];
  const link = (urls: string[], label: string, className: string) => `<a class="${className}" data-watch href="${escapeHtml(watchSetUrl(urls, utmSource))}">${label}</a>`;
  let next = "";
  if (watchable.length > FREE_MONITOR_LIMIT) {
    next = `<h2>Know when any of these change</h2><p>Watching all ${watchable.length} daily takes the ${entry.name} plan, $${entry.priceUsd} a month for ${entry.activeMonitorLimit} pages. Or start with ${FREE_MONITOR_LIMIT} free.</p><div class="row">${link(watchable, `Watch all ${watchable.length} for $${entry.priceUsd}/month`, "button")}${link(watchable.slice(0, FREE_MONITOR_LIMIT), `Watch the first ${FREE_MONITOR_LIMIT} free`, "button quiet")}</div>`;
  } else if (watchable.length > 0) {
    next = `<h2>Know when ${watchable.length === 1 ? "this changes" : "any of these change"}</h2><p>Ground Truth can check ${watchable.length === 1 ? "this page" : "these pages"} every day and keep a history of what changed. No card or signup.</p><div class="row">${link(watchable, watchable.length === 1 ? "Watch this page free" : `Watch all ${watchable.length} free`, "button")}</div>`;
  }
  return `<table><thead><tr><th scope="col">Page</th><th scope="col">Prices on the page</th><th scope="col">Plan words found</th><th scope="col">Free</th></tr></thead><tbody>${rows}</tbody></table>
    <p class="hint">Read from the live pages on <time datetime="${checkedAt}">${checkedAt.slice(0, 16).replace("T", " ")} UTC</time>. Prices are listed as found and can include add-ons or usage rates, so check the source before you quote one.</p>
    <div class="next">${next}</div>`;
}

const COMPARE_STYLE = `
    #inputs{display:grid;gap:10px;margin-bottom:14px}
    #inputs input{width:100%;border:1px solid #3a4457;background:#0a0d13;color:var(--text);border-radius:9px;padding:13px 14px}
    .row{display:flex;flex-wrap:wrap;gap:12px;margin-top:16px}
    #comparison{margin-top:36px}thead th{width:auto;font-size:.88rem}tbody th{width:150px}
    #share{margin-top:16px}#comparison{scroll-margin-top:20px}.more{color:var(--muted)}.next{margin-top:36px}
    .topics{padding:0;list-style:none;display:grid;gap:10px}
    @media(max-width:600px){thead{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}tbody tr{display:block;padding:14px 0;border-bottom:1px solid var(--line)}tbody th,tbody td{display:block;width:auto;border:0;padding:3px 0}td[data-label]::before{content:attr(data-label) ": ";color:var(--muted)}}`;

const COMPARE_SCRIPT = `
(function(){
  var query=new URLSearchParams(location.search),form=document.getElementById("compare"),out=document.getElementById("comparison"),share=document.getElementById("share");
  function track(name){try{fetch("/api/event",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:name}),keepalive:true}).catch(function(){})}catch(error){}}
  out.addEventListener("click",function(event){var link=event.target.closest("[data-watch]");if(!link)return;if(query.get("gt_test")==="1"&&link.href.indexOf("gt_test")===-1)link.href+="&gt_test=1";track("compare_watch_click")});
  share.addEventListener("click",async function(){
    var label=share.textContent;
    try{await navigator.clipboard.writeText(share.dataset.url);share.textContent="Link copied";track("compare_shared")}
    catch(error){share.textContent="Copy the address bar instead"}
    setTimeout(function(){share.textContent=label},2500);
  });
  if(!form)return;
  var inputs=Array.from(form.querySelectorAll("input")),button=document.getElementById("run"),message=document.getElementById("message");
  async function run(){
    var pages=inputs.map(function(input){return input.value.trim()}).filter(Boolean);
    button.disabled=true;button.textContent="Reading pages…";message.textContent="Reading the live pages. This can take a few seconds.";share.hidden=true;out.replaceChildren();
    try{
      var response=await fetch("/api/compare",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({pages:pages,utm_source:query.get("utm_source")})}),data=await response.json();
      if(!response.ok)throw new Error(data.message||"The pages couldn't be read. Try again.");
      // Built and escaped on the server by the same renderer as the category pages.
      out.innerHTML=data.html;message.textContent="";
      var link=new URLSearchParams();pages.forEach(function(page){link.append("page",page)});
      var address="/compare?"+link;if(query.get("gt_test")==="1")address+="&gt_test=1";
      history.replaceState(null,"",address+(query.get("utm_source")?"&utm_source="+encodeURIComponent(query.get("utm_source")):""));
      share.dataset.url=location.origin+"/compare?"+link+"&utm_source=share";share.hidden=false;out.scrollIntoView({block:"start"});
    }catch(error){message.textContent=error.message}
    finally{button.disabled=false;button.textContent="Compare pricing"}
  }
  form.addEventListener("submit",function(event){event.preventDefault();run()});
  var shared=query.getAll("page").slice(0,inputs.length);
  shared.forEach(function(page,index){inputs[index].value=page});
  if(shared.length>1)run();
})();`;

function topicLinks(exclude?: string): string {
  return `<ul class="topics">${Object.entries(COMPARE_TOPICS).filter(([slug]) => slug !== exclude).map(([slug, topic]) => `<li><a href="/compare/${slug}">${topic.title}</a></li>`).join("")}</ul>`;
}

export function getComparePageHtml(): string {
  const placeholders = ["yourproduct.com/pricing", "competitor-one.com/pricing", "competitor-two.com/pricing", "Optional", "Optional"];
  return shell({
    title: "Compare competitor pricing pages side by side, free",
    description: "Paste two to five pricing pages and see their prices, plan names, and free offers in one table. No signup. Share the result or watch it for changes.",
    path: "/compare",
    style: COMPARE_STYLE,
    body: `
    <h1>Compare competitor pricing in one table.</h1>
    <p class="lead">Paste two to five pricing pages. Ground Truth reads them live and lists the prices, plan names, and free offers on each.</p>
    <form class="panel" id="compare">
      <div id="inputs" role="group" aria-label="Pricing pages to compare">${placeholders.map((placeholder, index) => `<input type="text" inputmode="url" spellcheck="false" autocomplete="off" aria-label="Pricing page ${index + 1}" placeholder="${placeholder}"${index < COMPARE_MIN_PAGES ? " required" : ""}>`).join("")}</div>
      <button class="button" id="run" type="submit">Compare pricing</button>
      <p class="hint" id="message" role="status" aria-live="polite">No signup. The pages you enter aren't saved unless you choose to watch them.</p>
    </form>
    <div id="comparison"></div>
    <button class="button quiet" id="share" type="button" hidden>Copy link to this comparison</button>
    <section><h2>See a finished comparison</h2>${topicLinks()}</section>
    <section><h2>Recent pricing changes</h2><p>A dated record of price and plan changes on well-known SaaS pages.</p><div class="row"><a class="button quiet" href="/pricing-history">See pricing changes</a></div></section>`,
    script: COMPARE_SCRIPT,
  });
}

export function getCompareTopicHtml(slug: string, readings: CompareReading[], checkedAt: string, utmSource?: string | null): string {
  const topic = COMPARE_TOPICS[slug];
  const url = `${PUBLIC_APP_ORIGIN}/compare/${slug}`;
  return shell({
    title: topic.title,
    description: `${topic.intro} Read from the live pages, with the date of each check.`,
    path: `/compare/${slug}`,
    head: `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@type": "WebPage", name: topic.title, url, dateModified: checkedAt, description: topic.intro })}</script>`,
    style: COMPARE_STYLE,
    body: `
    <h1>${topic.heading}</h1>
    <p class="lead">${topic.intro} Refreshed about twice a day. Ground Truth isn't affiliated with these companies.</p>
    <div id="comparison">${renderComparison(readings, checkedAt, utmSource)}</div>
    <div class="row"><button class="button quiet" id="share" type="button" data-url="${url}?utm_source=share">Copy link to this comparison</button></div>
    <section><h2>Compare your own competitors</h2><p>Paste any two to five public pricing pages. No signup.</p><div class="row"><a class="button quiet" href="/compare">Start a comparison</a></div></section>
    <section><h2>Pricing histories</h2><p>See when these pages last changed.</p><ul class="topics">${topic.pages.map(page => `<li><a href="/pricing-history/${priceHistorySlug(page.name)}">${page.name} pricing history</a></li>`).join("")}</ul></section>
    <section><h2>Other comparisons</h2>${topicLinks(slug)}</section>`,
    script: COMPARE_SCRIPT,
  });
}

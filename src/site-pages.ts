import { FREE_MONITOR_LIMIT, FREE_MONITOR_MONTHLY_QUOTA, FREE_TRIAL_LIMITS, PAID_PLANS, PAID_PLAN_ORDER } from "./product-contract";

export const PUBLIC_APP_ORIGIN = "https://ground-truth-mcp.anishdasmail.workers.dev";
const REPOSITORY_URL = "https://github.com/anish632/ground-truth-mcp";
const SERVER_NAME = "ground-truth";

/** Canonical, Open Graph, and Twitter tags shared by every public page. */
export function pageMeta(page: { title: string; description: string; path: string }): string {
  const url = `${PUBLIC_APP_ORIGIN}${page.path}`;
  return `<title>${page.title}</title>
  <meta name="description" content="${page.description}">
  <link rel="canonical" href="${url}">
  <link rel="icon" href="/icon.svg" type="image/svg+xml">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Ground Truth">
  <meta property="og:title" content="${page.title}">
  <meta property="og:description" content="${page.description}">
  <meta property="og:url" content="${url}">
  <meta name="twitter:card" content="summary">`;
}

const STYLE = `
    :root{color-scheme:dark;--bg:#0b0e14;--panel:#121722;--line:#28303f;--text:#f2f4f8;--muted:#a3adbf;--accent:#9db0ff;--button:#f1eee8;--ok:#7edca7;--bad:#ff9f8f}
    *{box-sizing:border-box}
    body{margin:0;background:var(--bg);color:var(--text);font:16px/1.6 Inter,ui-sans-serif,system-ui,-apple-system,sans-serif}
    a{color:var(--accent)}
    button,input{font:inherit}
    :focus-visible{outline:2px solid var(--accent);outline-offset:2px}
    .shell{max-width:920px;margin:0 auto;padding:24px 22px 64px}
    nav{display:flex;flex-wrap:wrap;justify-content:space-between;gap:10px 20px;margin-bottom:64px}
    nav a{color:var(--muted);text-decoration:none}nav a:hover{color:var(--text)}
    nav .brand{color:var(--text);font-weight:800}nav div{display:flex;flex-wrap:wrap;gap:8px 20px}
    h1{font-size:clamp(2.1rem,5.5vw,3.5rem);line-height:1.06;letter-spacing:-.035em;margin:0 0 18px;max-width:17ch;text-wrap:balance}
    h2{font-size:1.45rem;line-height:1.25;letter-spacing:-.015em;margin:0 0 10px}
    h3{font-size:1rem;margin:0 0 4px}
    p{margin:0 0 14px;max-width:65ch;color:var(--muted)}
    .lead{font-size:1.13rem}
    section{margin-top:68px}
    .panel{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:22px}
    label{display:block;font-weight:650;margin-bottom:8px}
    .ask{display:flex;gap:10px}
    .ask input{flex:1;min-width:0;border:1px solid #3a4457;background:#0a0d13;color:var(--text);border-radius:9px;padding:13px 14px}
    .button{display:inline-block;border:0;border-radius:9px;padding:13px 18px;font-weight:750;cursor:pointer;background:var(--button);color:#11151d;text-decoration:none;white-space:nowrap}
    .button:disabled{opacity:.55;cursor:wait}
    .quiet{background:transparent;color:var(--text);border:1px solid #3a4457}
    .hint{font-size:.88rem;margin:10px 0 0}
    table{width:100%;border-collapse:collapse;margin:0 0 18px}
    th,td{text-align:left;vertical-align:top;padding:11px 14px 11px 0;border-bottom:1px solid var(--line);overflow-wrap:anywhere}
    th{width:150px;color:var(--muted);font-weight:600}
    pre{margin:0;background:#080b10;border:1px solid var(--line);border-radius:9px;padding:14px;white-space:pre-wrap;overflow-wrap:anywhere;color:#dbe2ef;font:13.5px/1.6 ui-monospace,SFMono-Regular,Menlo,monospace}
    code{font:.92em ui-monospace,SFMono-Regular,Menlo,monospace;color:#dbe2ef}
    footer{margin-top:80px;padding-top:22px;border-top:1px solid var(--line);display:flex;flex-wrap:wrap;gap:8px 20px;font-size:.92rem}
    footer a{color:var(--muted)}
    @media(max-width:600px){nav{margin-bottom:44px}.ask{flex-direction:column}th{width:104px}section{margin-top:52px}}
    @media(prefers-reduced-motion:no-preference){html{scroll-behavior:smooth}}`;

export function shell(page: { title: string; description: string; path: string; head?: string; style?: string; body: string; script?: string }): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta name="base:app_id" content="69956c02e0d5d2cf831b5fc8" />
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  ${pageMeta(page)}
  ${page.head ?? ""}
  <style>${STYLE}${page.style ?? ""}
  </style>
</head>
<body><div class="shell">
  <nav aria-label="Main"><a class="brand" href="/">Ground Truth</a><div><a href="/compare">Compare</a><a href="/watch">Watchlist</a><a href="/connect">Connect an agent</a><a href="/pricing">Pricing</a></div></nav>
  <main>${page.body}</main>
  <footer><a href="/compare">Compare pricing</a><a href="/pricing-history">Pricing changes</a><a href="/watch">Watchlist</a><a href="/connect">Connect an agent</a><a href="/pricing">Pricing</a><a href="/privacy">Privacy</a><a href="${REPOSITORY_URL}">GitHub</a></footer>
</div>${page.script ? `<script>${page.script}</script>` : ""}</body></html>`;
}

const entryPlan = PAID_PLANS[PAID_PLAN_ORDER[0]];

export function getHomepageHtml(): string {
  const description = `Paste a competitor's pricing page. Ground Truth reads its prices and plans, checks again every day, and shows what changed. ${FREE_MONITOR_LIMIT} monitors free, no signup.`;
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "Ground Truth",
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    url: `${PUBLIC_APP_ORIGIN}/`,
    description,
    offers: [
      { "@type": "Offer", name: "Free", price: "0", priceCurrency: "USD" },
      ...PAID_PLAN_ORDER.map(id => ({ "@type": "Offer", name: PAID_PLANS[id].name, price: String(PAID_PLANS[id].priceUsd), priceCurrency: "USD" })),
    ],
  };
  return shell({
    title: "Ground Truth: competitor pricing monitor for people and AI agents",
    description,
    path: "/",
    head: `<script type="application/ld+json">${JSON.stringify(structuredData)}</script>`,
    style: `
    #check{margin-top:32px}
    #reading{margin-top:22px;padding-top:20px;border-top:1px solid var(--line)}
    #reading[hidden]{display:none}
    .alert{border-left:3px solid var(--ok);padding-left:18px}
    .alert ul{margin:8px 0 0;padding-left:20px}
    .split{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:40px}
    dl{margin:0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:22px 40px}
    dt{font-weight:700}dd{margin:2px 0 0;color:var(--muted)}
    .row{display:flex;flex-wrap:wrap;gap:12px;margin-top:20px}
    @media(max-width:720px){.split,dl{grid-template-columns:1fr}.split{gap:28px}}`,
    body: `
    <h1>Know when a competitor changes their pricing.</h1>
    <p class="lead">Paste a pricing page. Ground Truth reads the prices and plans on it, checks again every day, and shows you exactly what changed.</p>
    <form class="panel" id="check">
      <label for="target">Competitor pricing page</label>
      <div class="ask"><input id="target" name="target" type="text" inputmode="url" autocomplete="url" spellcheck="false" placeholder="competitor.com/pricing" required><button class="button" id="read" type="submit">Read this page</button></div>
      <p class="hint">No signup. Nothing is saved until you choose to watch it. <a href="#" id="example">Try it with Linear</a>, or <a href="/compare">compare several pages</a>.</p>
      <div id="reading" role="status" aria-live="polite" hidden></div>
    </form>

    <section class="split">
      <div><h2>You get the difference, not another page to reread</h2><p>Each check compares the prices, plan names, and free offers a visitor can see. Redesigns, ads, and script updates don't count as changes.</p><p>Send alerts to Slack or any webhook, or share a read-only link to the evidence.</p></div>
      <div class="panel"><p class="hint" style="margin:0 0 12px">Example alert</p><div class="alert"><h3>Acme pricing changed</h3><ul><li>Prices added: $12/user</li><li>Prices removed: $10/user</li><li>Plans added: business</li></ul></div></div>
    </section>

    <section>
      <h2>Or let your agent do the checking</h2>
      <p>Ground Truth is a remote MCP server. Connect it to Claude, Cursor, VS Code, or any MCP client, then ask in plain language. The first checks need no key.</p>
      <pre>Check linear.app/pricing with Ground Truth, then watch it daily and tell me what changes.</pre>
      <div class="row"><a class="button" href="/connect">Connect an agent</a></div>
    </section>

    <section>
      <h2>Watch more than prices</h2>
      <dl>
        <div><dt>Words on a page</dt><dd>Know when “SSO” or “annual billing” appears or disappears.</dd></div>
        <div><dt>Public claims</dt><dd>Check that a vendor's page still says what you're relying on.</dd></div>
        <div><dt>Packages</dt><dd>See new npm and PyPI versions.</dd></div>
        <div><dt>Endpoints</dt><dd>Catch a changed status before your agent depends on it.</dd></div>
      </dl>
    </section>

    <section>
      <h2>Free for ${FREE_MONITOR_LIMIT} sources. From $${entryPlan.priceUsd} a month for ${entryPlan.activeMonitorLimit}.</h2>
      <p>Free monitors run daily or weekly and keep their history. Paid plans add hourly checks, more sources, and the research tools. Upgrading keeps the same monitors and evidence.</p>
      <div class="row"><a class="button" href="/watch">Start a free watchlist</a><a class="button quiet" href="/pricing">Compare plans</a></div>
      <p class="hint" style="margin-top:22px">Ground Truth reads public pages as the server sends them. Prices that load only through JavaScript, or sit behind a login, can't be read; the check above tells you before you save anything.</p>
    </section>`,
    script: `
(function(){
  var form=document.getElementById("check"),input=document.getElementById("target"),button=document.getElementById("read"),out=document.getElementById("reading");
  var ref=new URLSearchParams(location.search).get("ref");
  function el(tag,text,className){var node=document.createElement(tag);if(text)node.textContent=text;if(className)node.className=className;return node}
  function show(){out.replaceChildren.apply(out,arguments);out.hidden=false}
  function normalize(value){value=value.trim();return /^https?:\\/\\//i.test(value)?value:"https://"+value}
  form.addEventListener("submit",async function(event){
    event.preventDefault();var target=normalize(input.value);button.disabled=true;button.textContent="Reading…";show(el("p","Reading the live page…"));
    try{
      var response=await fetch("/api/preview-monitor",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({target_type:"pricing_page",target_value:target})});
      var data=await response.json();
      if(!response.ok||data.status!=="baseline_ready")throw new Error(data.message||data.error||"The page could not be read.");
      var reading=data.baseline||{},prices=reading.pricesFound||[],plans=reading.plansDetected||[];
      if(!prices.length){show(el("h3","No prices found on this page"),el("p","Its prices may load through JavaScript, or this may not be the pricing page. Try the exact pricing URL."));return}
      var table=document.createElement("table");
      [["Prices",prices.join(", ")],["Plans",plans.join(", ")||"None named"],["Free option",reading.hasFreeOption?"Yes":"Not found"],["Free trial",reading.hasFreeTrial?"Yes":"Not found"]].forEach(function(row){var tr=document.createElement("tr"),th=el("th",row[0]);th.scope="row";tr.append(th,el("td",row[1]));table.append(tr)});
      var params=new URLSearchParams({type:"pricing_page",target:target});if(ref)params.set("ref",ref);
      var link=el("a","Watch this page daily, free","button");link.href="/watch?"+params;
      show(el("h3","What the page says right now"),table,link);
    }catch(error){show(el("h3","That page couldn't be read"),el("p",error.message))}
    finally{button.disabled=false;button.textContent="Read this page"}
  });
  document.getElementById("example").addEventListener("click",function(event){event.preventDefault();input.value="linear.app/pricing";form.requestSubmit()});
})();`,
  });
}

/** Install steps per MCP client. `key` is the caller's own watch key, only ever filled in by their browser. */
const CONNECT_SCRIPT = `
(function(){
  var name=${JSON.stringify(SERVER_NAME)},url=location.origin+"/mcp",stored=null,include=document.getElementById("include-key");
  try{stored=localStorage.getItem("ground_truth_watch_key")}catch(error){}
  if(stored){document.getElementById("key-option").hidden=false;include.checked=new URLSearchParams(location.search).get("workspace")==="1"}
  function set(id,text){document.getElementById(id).textContent=text}
  function render(){
    var key=stored&&include.checked?stored:null,headers=key?{"X-API-Key":key}:null;
    var cursor={url:url},code={name:name,type:"http",url:url};if(headers){cursor.headers=headers;code.headers=headers}
    set("claude-code",'claude mcp add --transport http '+name+' '+url+(key?' --header "X-API-Key: '+key+'"':""));
    set("claude-url",key?url+"?key="+encodeURIComponent(key):url);
    set("cursor-json",JSON.stringify({mcpServers:{"ground-truth":cursor}},null,2));
    set("vscode-json",JSON.stringify({servers:{"ground-truth":{type:"http",url:url,headers:headers||undefined}}},null,2));
    set("other-url",key?url+"?key="+encodeURIComponent(key):url);
    document.getElementById("cursor-link").href="cursor://anysphere.cursor-deeplink/mcp/install?name="+name+"&config="+encodeURIComponent(btoa(JSON.stringify(cursor)));
    document.getElementById("vscode-link").href="vscode:mcp/install?"+encodeURIComponent(JSON.stringify(code));
    document.getElementById("key-warning").hidden=!key;
  }
  include.addEventListener("change",render);
  document.querySelectorAll("[data-copy]").forEach(function(button){button.addEventListener("click",async function(){
    var original=button.textContent;
    try{await navigator.clipboard.writeText(document.getElementById(button.dataset.copy).textContent);button.textContent="Copied"}
    catch(error){button.textContent="Select the text to copy it"}
    setTimeout(function(){button.textContent=original},2000);
  })});
  render();
})();`;

export function getConnectPageHtml(): string {
  const mcpUrl = `${PUBLIC_APP_ORIGIN}/mcp`;
  const copy = (id: string, label: string) => `<button class="button quiet" type="button" data-copy="${id}">${label}</button>`;
  return shell({
    title: "Connect Ground Truth to Claude, Cursor, or VS Code",
    description: "Add the Ground Truth MCP server to Claude, Claude Code, Cursor, VS Code, or any MCP client. No key needed for the first checks.",
    path: "/connect",
    style: `
    .client{margin-top:36px;padding-top:30px;border-top:1px solid var(--line)}
    .client .row{display:flex;flex-wrap:wrap;gap:10px;margin:12px 0 0}
    .client ol{margin:0 0 14px;padding-left:20px;color:var(--muted)}
    #key-option{margin-top:26px}#key-option[hidden]{display:none}
    #key-option label{display:flex;gap:10px;align-items:center;margin:0}#key-option input{width:18px;height:18px}
    details{margin-top:14px;color:var(--muted)}summary{cursor:pointer;margin-bottom:10px}`,
    body: `
    <h1>Connect your agent</h1>
    <p class="lead">Pick your client. The first checks work without a key, and your agent can create a free watchlist for you.</p>
    <div class="panel" id="key-option" hidden><label><input type="checkbox" id="include-key"> Use the watchlist saved in this browser</label><p class="hint" id="key-warning" hidden>The commands below now contain your private key. Don't paste them into a shared repository.</p></div>

    <div class="client"><h2>Claude Code</h2><p>Run this in your terminal.</p><pre id="claude-code">claude mcp add --transport http ${SERVER_NAME} ${mcpUrl}</pre><div class="row">${copy("claude-code", "Copy command")}</div></div>

    <div class="client"><h2>Claude on web and desktop</h2><ol><li>Open Settings, then Connectors.</li><li>Choose Add custom connector.</li><li>Paste this URL and select Add.</li></ol><pre id="claude-url">${mcpUrl}</pre><div class="row">${copy("claude-url", "Copy URL")}</div><p class="hint">Remote servers don't work through <code>claude_desktop_config.json</code>; that file is for local servers only.</p></div>

    <div class="client"><h2>Cursor</h2><p>Install with one click, or add the config yourself.</p><div class="row"><a class="button" id="cursor-link" href="/connect">Add to Cursor</a></div><details><summary>Edit .cursor/mcp.json instead</summary><pre id="cursor-json"></pre><div class="row">${copy("cursor-json", "Copy config")}</div></details></div>

    <div class="client"><h2>VS Code</h2><p>Install with one click, or add the config yourself.</p><div class="row"><a class="button" id="vscode-link" href="/connect">Add to VS Code</a></div><details><summary>Edit .vscode/mcp.json instead</summary><pre id="vscode-json"></pre><div class="row">${copy("vscode-json", "Copy config")}</div></details></div>

    <div class="client"><h2>Any other MCP client</h2><p>Use the Streamable HTTP transport with this URL.</p><pre id="other-url">${mcpUrl}</pre><div class="row">${copy("other-url", "Copy URL")}</div></div>

    <section><h2>Then ask for something real</h2><pre id="prompt">Use Ground Truth to read linear.app/pricing. Show me the prices and plans, then watch it daily for free.</pre><div class="row" style="margin-top:12px">${copy("prompt", "Copy prompt")}</div>
    <p style="margin-top:22px">Without a key you get 100 basic checks, ${FREE_TRIAL_LIMITS.check_pricing} pricing checks, and ${FREE_TRIAL_LIMITS.verify_claim} claim checks each month, plus ${FREE_MONITOR_LIMIT} free monitors. <a href="/pricing">See what paid plans add</a>.</p></section>`,
    script: CONNECT_SCRIPT,
  });
}

export function getPrivacyPageHtml(): string {
  return shell({
    title: "Privacy at Ground Truth",
    description: "What Ground Truth stores when you check a page, create a monitor, or connect an MCP client.",
    path: "/privacy",
    style: `main h2{margin-top:38px}main ul{color:var(--muted);max-width:65ch;padding-left:20px}`,
    body: `
    <h1>Privacy</h1>
    <p class="lead">You can use Ground Truth without an account. This page describes what the service stores.</p>
    <h2>What you ask us to check</h2>
    <p>One-off checks fetch the public page you name and may cache its content for about five minutes. If you create a monitor, we store its name, source, instructions, schedule, alert destination, and the evidence from each check. Deleting a monitor deletes its evidence history. Share links you've already created keep working until they expire, within 30 days.</p>
    <h2>Your key</h2>
    <p>A free watchlist is identified by a private key saved in your browser. Anyone with that key can open the watchlist, so treat it like a password.</p>
    <h2>Usage analytics</h2>
    <p>We record which tool was used, whether it worked, the plan, the client app, the browser's user agent, and the referring page. On comparison pages we also count when someone copies a link, starts watching, or opens checkout. Users are counted with a one-way hash of their key or network address. Analytics don't include the contents of your requests, and event records are removed after about 45 days. Monthly usage counts and a hashed first-use marker are kept longer to enforce limits.</p>
    <h2>Services involved</h2>
    <ul><li>Cloudflare hosts the service and its storage.</li><li>Stripe handles payments. Card details go to Stripe and never reach Ground Truth. We store your billing email and subscription status.</li><li>Alerts go to the Slack, webhook, or email address you enter.</li></ul>
    <h2>Questions or deletion requests</h2>
    <p>Use the contact address on the <a href="/pricing">pricing page</a>.</p>`,
  });
}

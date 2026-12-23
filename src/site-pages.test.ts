import { describe, expect, it } from "vitest";
import { parseHTML } from "linkedom";
import { runInNewContext } from "node:vm";
import { getConnectPageHtml, getHomepageHtml, getPrivacyPageHtml } from "./site-pages";

function connectPage(options: { key?: string; search?: string } = {}) {
  const { document } = parseHTML(getConnectPageHtml());
  runInNewContext(document.querySelector("body > script")!.textContent!, {
    document, URLSearchParams, btoa, setTimeout, navigator: {},
    location: { origin: "https://groundtruth.test", search: options.search ?? "" },
    localStorage: { getItem: () => options.key ?? null },
  });
  const text = (id: string) => document.getElementById(id)!.textContent!;
  const href = (id: string) => document.getElementById(id)!.getAttribute("href")!;
  return { document, text, href };
}

describe("connect page", () => {
  it("builds install steps each client accepts", () => {
    const { text, href } = connectPage();
    expect(text("claude-code")).toBe("claude mcp add --transport http ground-truth https://groundtruth.test/mcp");
    const cursor = new URL(href("cursor-link"));
    expect(JSON.parse(atob(cursor.searchParams.get("config")!))).toEqual({ url: "https://groundtruth.test/mcp" });
    expect(JSON.parse(decodeURIComponent(href("vscode-link").split("?")[1]))).toEqual({ name: "ground-truth", type: "http", url: "https://groundtruth.test/mcp" });
  });

  it("includes the private key only when the visitor chooses their saved watchlist", () => {
    const key = "gt_free_private";
    const plain = connectPage({ key });
    expect(plain.document.getElementById("key-option")!.hidden).toBe(false);
    expect(plain.text("claude-code")).not.toContain(key);
    const chosen = connectPage({ key, search: "?workspace=1" });
    expect(chosen.text("claude-code")).toContain(`--header "X-API-Key: ${key}"`);
    expect(chosen.text("claude-url")).toBe(`https://groundtruth.test/mcp?key=${key}`);
    expect(chosen.document.getElementById("key-warning")!.hidden).toBe(false);
  });
});

describe("public pages", () => {
  it.each([["/", getHomepageHtml()], ["/connect", getConnectPageHtml()], ["/privacy", getPrivacyPageHtml()]])("%s has canonical and share metadata", (path, html) => {
    const { document } = parseHTML(html);
    expect(document.querySelector('link[rel="canonical"]')!.getAttribute("href")).toMatch(new RegExp(`${path}$`));
    expect(document.querySelector('meta[property="og:title"]')!.getAttribute("content")).toBe(document.querySelector("title")!.textContent);
    expect(document.querySelectorAll("h1")).toHaveLength(1);
  });

  it("publishes valid structured data with every plan price", () => {
    const { document } = parseHTML(getHomepageHtml());
    const data = JSON.parse(document.querySelector('script[type="application/ld+json"]')!.textContent!);
    expect(data.offers.map((offer: { price: string }) => offer.price)).toEqual(["0", "9", "29", "99"]);
  });
});

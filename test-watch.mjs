// Creates an isolated test workspace, exercises monitoring, and deletes its monitors.
// Synthetic headers keep these checks out of the product analytics funnel.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const origin = process.argv[2] || "http://localhost:8787";
const headers = {
  "Content-Type": "application/json",
  "X-Ground-Truth-Test": "true",
  "X-Anonymous-Client-Id": `ground-truth-usage-test-${randomUUID()}`,
};
let passed = 0;
const monitors = [];
function pass(message) { passed++; console.log(`PASS ${message}`); }
async function request(path, body) {
  const response = await fetch(origin + path, { method: "POST", headers, body: JSON.stringify(body), signal: AbortSignal.timeout(30000) });
  return { status: response.status, data: await response.json() };
}
async function action(name, args = {}) {
  return request("/api/watch/action", { action: name, arguments: args });
}

try {
  const page = await fetch(origin + "/watch", { headers }).then(r => r.text());
  assert.match(page, /See a live example first/);
  assert.match(page, /Choose your monthly plan/);
  assert.doesNotMatch(page, /id="target" value="https:\/\/example.com/);
  pass("deployed dashboard has preview and explicit plan selection");

  const preview = await request("/api/preview-monitor", { target_type: "pricing_page", target_value: origin + "/pricing" });
  assert.equal(preview.status, 200);
  assert.equal(preview.data.status, "baseline_ready");
  assert.ok(preview.data.baseline.pricesFound.length > 0);
  pass("live pricing preview captures prices");

  const missing = await request("/api/preview-monitor", { target_type: "pricing_page", target_value: origin + "/missing-growth-test-page" });
  assert.equal(missing.data.status, "error");
  assert.match(missing.data.error, /HTTP 404/);
  pass("404 pricing source cannot become a successful baseline");

  const access = await request("/api/watch/access", {});
  assert.equal(access.status, 201);
  assert.deepEqual(access.data.allowedSchedules, ["manual", "daily", "weekly"]);
  headers["X-API-Key"] = access.data.apiKey;
  headers["X-Ground-Truth-Key"] = access.data.apiKey;
  pass("free workspace receives the correct entitlements");

  const denied = await action("create_monitor", { name: "Synthetic hourly", target_type: "pricing_page", target_value: origin + "/pricing", schedule: "hourly" });
  assert.equal(denied.status, 403);
  assert.equal(denied.data.error, "hourly_schedule_requires_upgrade");
  pass("free hourly requests are rejected server-side");

  const created = await action("create_monitor", { name: "Synthetic deployment verification", target_type: "pricing_page", target_value: origin + "/pricing", schedule: "daily" });
  assert.equal(created.status, 200);
  assert.ok(created.data.id);
  monitors.push(created.data.id);
  const first = await action("run_monitor_now", { monitor_id: created.data.id });
  assert.equal(first.status, 200);
  assert.equal(first.data.error, undefined);
  assert.equal(first.data.status, "unchanged");
  assert.ok(JSON.parse(first.data.new_value).pricesFound.length > 0);
  pass("persistent daily monitor creates and captures its baseline");

  const second = await action("run_monitor_now", { monitor_id: created.data.id });
  assert.equal(second.data.status, "unchanged");
  const history = await action("get_monitor_result", { monitor_id: created.data.id });
  assert.equal(history.data.total, 2);
  pass("second run preserves evidence history without a false change");

  const list = await action("list_monitors");
  assert.equal(list.data.total, 1);
  assert.equal(list.data.monitors[0].schedule, "daily");
  assert.ok(list.data.monitors[0].last_run_at);
  pass("watchlist returns the saved cadence and last check");

  const shared = await action("create_share_link", { monitor_id: created.data.id });
  assert.ok(shared.data.share_url);
  const sharePath = new URL(shared.data.share_url).pathname;
  const evidence = await fetch(origin + sharePath, { headers });
  assert.equal(evidence.status, 200);
  assert.match(await evidence.text(), /Synthetic deployment verification/);
  pass("share link resolves the same account's evidence");
} finally {
  for (const id of monitors) {
    const deleted = await action("delete_monitor", { monitor_id: id });
    assert.equal(deleted.data.deleted, true);
    pass("test monitor and evidence cleaned up");
  }
}
console.log(`${passed} checks passed at ${origin}`);

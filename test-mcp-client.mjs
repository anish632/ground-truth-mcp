// Calls tools through the official MCP SDK client, which validates each result's
// structuredContent against the tool's outputSchema, as Claude Desktop and Claude Code do.
// Synthetic headers keep these checks out of the product analytics funnel.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const origin = process.argv[2] || "http://localhost:8787";
const headers = {
  "X-Ground-Truth-Test": "true",
  "X-Anonymous-Client-Id": `ground-truth-sdk-test-${randomUUID()}`,
};
let passed = 0;
function pass(message) { passed++; console.log(`PASS ${message}`); }

const client = new Client({ name: "ground-truth-sdk-test", version: "1.0.0" });
await client.connect(new StreamableHTTPClientTransport(new URL(origin + "/mcp"), { requestInit: { headers } }));

async function call(name, args) {
  const result = await client.callTool({ name, arguments: args });
  assert.notEqual(result.isError, true, `${name} failed: ${result.content?.[0]?.text}`);
  assert.ok(result.structuredContent, `${name} returned no structuredContent`);
  pass(`${name} result passes SDK output-schema validation`);
  return result.structuredContent;
}

let monitorId;
try {
  const { tools } = await client.listTools();
  assert.ok(tools.every(tool => tool.outputSchema), "every tool declares an outputSchema");
  pass(`tools/list returns ${tools.length} tools with output schemas`);

  await call("check_endpoint", { url: "https://example.com" });
  await call("preflight_endpoint", { url: "https://example.com" });
  await call("inspect_security_headers", { url: "https://example.com" });
  await call("list_resources", {});
  await call("check_pricing", { url: origin + "/pricing" });
  await call("preview_monitor", { target_type: "pricing_page", target_value: origin + "/pricing" });

  const created = await call("create_monitor", { name: "SDK client test", target_type: "pricing_page", target_value: origin + "/pricing", schedule: "manual" });
  monitorId = JSON.stringify(created).match(/mon_[0-9a-f]+/)?.[0];
  assert.ok(monitorId, "keyless create_monitor returns a monitor id");
  await call("list_monitors", {});
  await call("run_monitor_now", { monitor_id: monitorId });
  await call("get_monitor_result", { monitor_id: monitorId });
} finally {
  if (monitorId) {
    await client.callTool({ name: "delete_monitor", arguments: { monitor_id: monitorId } });
  }
  await client.close();
}

console.log(`\n${passed} MCP SDK client checks passed against ${origin}`);

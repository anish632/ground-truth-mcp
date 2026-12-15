#!/bin/bash

set -euo pipefail

SERVER_URL="${1:-${GROUND_TRUTH_URL:-http://localhost:8787/mcp}}"
ACTIVE_TEAM_KEY="${ACTIVE_TEAM_KEY:-${ACTIVE_PRO_KEY:-}}"
INACTIVE_TEAM_KEY="${INACTIVE_TEAM_KEY:-${INACTIVE_PRO_KEY:-}}"
TMP_RESPONSE_FILE="$(mktemp)"
TMP_HEADERS_FILE="$(mktemp)"
MCP_SESSION_ID=""

cleanup() {
  rm -f "$TMP_RESPONSE_FILE"
  rm -f "$TMP_HEADERS_FILE"
}

trap cleanup EXIT

initialize_session() {
  local status

  status="$(
    curl -s -D "$TMP_HEADERS_FILE" -o "$TMP_RESPONSE_FILE" -w "%{http_code}" \
      -X POST "$SERVER_URL" \
      -H "Accept: application/json, text/event-stream" \
      -H "Content-Type: application/json" \
      -d '{"jsonrpc":"2.0","method":"initialize","params":{"protocolVersion":"2025-03-26","capabilities":{},"clientInfo":{"name":"ground-truth-usage-test","version":"1.0.0"}},"id":0}'
  )"

  if [ "$status" != "200" ]; then
    echo "FAIL: MCP initialize"
    echo "Expected: 200"
    echo "Actual:   $status"
    echo "Response:"
    cat "$TMP_RESPONSE_FILE"
    exit 1
  fi

  MCP_SESSION_ID="$(
    tr -d '\r' < "$TMP_HEADERS_FILE" | awk 'tolower($1) == "mcp-session-id:" { print $2 }'
  )"

  if [ -z "$MCP_SESSION_ID" ]; then
    echo "FAIL: MCP initialize did not return mcp-session-id"
    echo "Headers:"
    cat "$TMP_HEADERS_FILE"
    exit 1
  fi
}

post_json() {
  local payload="$1"
  shift || true

  curl -s -o "$TMP_RESPONSE_FILE" -w "%{http_code}" \
    -X POST "$SERVER_URL" \
    -H "Accept: application/json, text/event-stream" \
    -H "Content-Type: application/json" \
    -H "Mcp-Session-Id: $MCP_SESSION_ID" \
    "$@" \
    -d "$payload"
}

assert_status() {
  local expected="$1"
  local actual="$2"
  local label="$3"

  if [ "$expected" = "$actual" ]; then
    echo "PASS: $label ($actual)"
    return
  fi

  echo "FAIL: $label"
  echo "Expected: $expected"
  echo "Actual:   $actual"
  echo "Response:"
  cat "$TMP_RESPONSE_FILE"
  exit 1
}

assert_body_contains() {
  local pattern="$1"
  local label="$2"

  if grep -q "$pattern" "$TMP_RESPONSE_FILE"; then
    echo "PASS: $label"
    return
  fi

  echo "FAIL: $label"
  echo "Expected body to contain: $pattern"
  echo "Response:"
  cat "$TMP_RESPONSE_FILE"
  exit 1
}

# Gated tool calls answer HTTP 200 with an in-band MCP tool error so clients
# show the next steps to the model; the gate's code sits in the JSON detail.
assert_tool_error() {
  local status="$1"
  local code="$2"
  local label="$3"

  assert_status "200" "$status" "$label (in-band)"
  assert_body_contains '"isError":true' "$label marked isError"
  if grep -qF "\\\"error\\\":\\\"$code\\\"" "$TMP_RESPONSE_FILE"; then
    echo "PASS: $label error code $code"
    return
  fi
  echo "FAIL: $label"
  echo "Expected error code: $code"
  echo "Response:"
  cat "$TMP_RESPONSE_FILE"
  exit 1
}

echo "Ground Truth usage enforcement checks"
echo "Server: $SERVER_URL"
echo ""

initialize_session

free_payload='{"jsonrpc":"2.0","method":"tools/call","params":{"name":"check_endpoint","arguments":{"url":"https://example.com"}},"id":1}'
paid_payload='{"jsonrpc":"2.0","method":"tools/call","params":{"name":"estimate_market","arguments":{"query":"edge orm","registry":"npm"}},"id":2}'
invalid_key_payload='{"jsonrpc":"2.0","method":"tools/call","params":{"name":"compare_competitors","arguments":{"packages":["react","vue"],"registry":"npm"}},"id":3}'
inactive_key_payload='{"jsonrpc":"2.0","method":"tools/call","params":{"name":"verify_claim","arguments":{"claim":"Stripe has a free tier","evidence_urls":["https://stripe.com/pricing"],"keywords":["free"]}},"id":4}'

echo "1. Free check_endpoint works"
status="$(post_json "$free_payload" -H "X-Anonymous-Client-Id: free-smoke-$(date +%s)")"
assert_status "200" "$status" "free check_endpoint"

echo ""
echo "2. Unpaid paid-tool requests return a paid-plan upgrade response"
status="$(post_json "$paid_payload")"
assert_tool_error "$status" "payment_required" "unpaid paid-tool request"
assert_body_contains 'upgradeUrl' "checkout URL present"
assert_body_contains 'from $9/mo' "paid plan price present"

echo ""
echo "3. Invalid team API key is rejected"
status="$(post_json "$invalid_key_payload" -H "X-API-Key: gt_live_invalid")"
assert_tool_error "$status" "invalid_api_key" "invalid team API key"

echo ""
echo "4. Inactive team subscription is rejected"
if [ -n "$INACTIVE_TEAM_KEY" ]; then
  status="$(post_json "$paid_payload" -H "X-API-Key: $INACTIVE_TEAM_KEY")"
  assert_tool_error "$status" "billing_inactive" "inactive team subscription"
else
  echo "SKIP: set INACTIVE_TEAM_KEY (or INACTIVE_PRO_KEY) to verify inactive billing is refused"
fi

echo ""
echo "5. Free monthly quota is refused after 100 requests"
quota_client_id="free-quota-$(date +%s)"
for i in $(seq 1 100); do
  status="$(post_json "$free_payload" -H "X-Anonymous-Client-Id: $quota_client_id")"
  if [ "$status" != "200" ]; then
    echo "FAIL: free quota warm-up request $i returned $status"
    cat "$TMP_RESPONSE_FILE"
    exit 1
  fi
done
status="$(post_json "$free_payload" -H "X-Anonymous-Client-Id: $quota_client_id")"
assert_tool_error "$status" "quota_exceeded" "free monthly quota enforcement"

echo ""
echo "6. Monitor tools without a key point to the free watch key"
status="$(post_json '{"jsonrpc":"2.0","method":"tools/call","params":{"name":"list_monitors","arguments":{}},"id":10}')"
assert_tool_error "$status" "missing_api_key" "monitor tool without key"
assert_body_contains 'Start free, no card' "free watch path present"

echo ""
echo "7. check_pricing allows ${CHECK_PRICING_TRIAL:-5} keyless calls, then points to monitors and plans"
trial_client_id="pricing-trial-$(date +%s)"
pricing_payload='{"jsonrpc":"2.0","method":"tools/call","params":{"name":"check_pricing","arguments":{"url":"https://example.com"}},"id":11}'
for i in $(seq 1 "${CHECK_PRICING_TRIAL:-5}"); do
  status="$(post_json "$pricing_payload" -H "X-Anonymous-Client-Id: $trial_client_id")"
  assert_status "200" "$status" "check_pricing trial call $i"
  if grep -q '"isError":true' "$TMP_RESPONSE_FILE"; then
    echo "FAIL: check_pricing trial call $i was refused"
    cat "$TMP_RESPONSE_FILE"
    exit 1
  fi
done
status="$(post_json "$pricing_payload" -H "X-Anonymous-Client-Id: $trial_client_id")"
assert_tool_error "$status" "quota_exceeded" "check_pricing after the free allowance"

echo ""
echo "8. A key in the MCP URL is treated like X-API-Key"
status="$(curl -s -o "$TMP_RESPONSE_FILE" -w "%{http_code}" -X POST "${SERVER_URL}?key=gt_live_invalid" \
  -H "Accept: application/json, text/event-stream" -H "Content-Type: application/json" -H "Mcp-Session-Id: $MCP_SESSION_ID" \
  -d "$invalid_key_payload")"
assert_tool_error "$status" "invalid_api_key" "query-string key"

echo ""
echo "9. Batched tool calls cannot bypass gating"
status="$(post_json "[$paid_payload]")"
assert_status "400" "$status" "batched tools/call rejected"
assert_body_contains 'batch_tool_calls_unsupported' "batch rejection code present"

echo ""
echo "10. Keyless create_monitor starts a free workspace that the session keeps using"
watch_client_id="session-watch-$(date +%s)"
status="$(post_json '{"jsonrpc":"2.0","method":"tools/call","params":{"name":"create_monitor","arguments":{"name":"Session smoke monitor","target_type":"url","target_value":"https://example.com","schedule":"manual"}},"id":12}' -H "X-Anonymous-Client-Id: $watch_client_id")"
assert_status "200" "$status" "keyless create_monitor"
assert_body_contains 'Free watch key created for this MCP session' "free watch key returned"
if grep -q '"isError":true' "$TMP_RESPONSE_FILE"; then
  echo "FAIL: keyless create_monitor was refused"
  cat "$TMP_RESPONSE_FILE"
  exit 1
fi
monitor_id="$(grep -o 'mon_[0-9a-f]*' "$TMP_RESPONSE_FILE" | head -1)"
status="$(post_json '{"jsonrpc":"2.0","method":"tools/call","params":{"name":"list_monitors","arguments":{}},"id":13}' -H "X-Anonymous-Client-Id: $watch_client_id")"
assert_status "200" "$status" "list_monitors in the same session without a key"
assert_body_contains "$monitor_id" "session lists the monitor it created"
status="$(post_json "{\"jsonrpc\":\"2.0\",\"method\":\"tools/call\",\"params\":{\"name\":\"delete_monitor\",\"arguments\":{\"monitor_id\":\"$monitor_id\"}},\"id\":14}" -H "X-Anonymous-Client-Id: $watch_client_id")"
assert_status "200" "$status" "session monitor cleaned up"

echo ""
echo "11. Active team key can call all paid tools"
if [ -n "$ACTIVE_TEAM_KEY" ]; then
  status="$(post_json "$free_payload" -H "X-API-Key: $ACTIVE_TEAM_KEY")"
  assert_status "200" "$status" "check_endpoint with active team key"

  status="$(post_json "$paid_payload" -H "X-API-Key: $ACTIVE_TEAM_KEY")"
  assert_status "200" "$status" "estimate_market with active team key"

  status="$(post_json '{"jsonrpc":"2.0","method":"tools/call","params":{"name":"check_pricing","arguments":{"url":"https://stripe.com/pricing"}},"id":5}' -H "X-API-Key: $ACTIVE_TEAM_KEY")"
  assert_status "200" "$status" "check_pricing with active team key"

  status="$(post_json '{"jsonrpc":"2.0","method":"tools/call","params":{"name":"inspect_security_headers","arguments":{"url":"https://example.com"}},"id":6}' -H "X-API-Key: $ACTIVE_TEAM_KEY")"
  assert_status "200" "$status" "inspect_security_headers with active team key"

  status="$(post_json '{"jsonrpc":"2.0","method":"tools/call","params":{"name":"compare_pricing_pages","arguments":{"pages":[{"name":"Stripe","url":"https://stripe.com/pricing"},{"name":"Vercel","url":"https://vercel.com/pricing"}]}},"id":7}' -H "X-API-Key: $ACTIVE_TEAM_KEY")"
  assert_status "200" "$status" "compare_pricing_pages with active team key"

  status="$(post_json "$invalid_key_payload" -H "X-API-Key: $ACTIVE_TEAM_KEY")"
  assert_status "200" "$status" "compare_competitors with active team key"

  status="$(post_json "$inactive_key_payload" -H "X-API-Key: $ACTIVE_TEAM_KEY")"
  assert_status "200" "$status" "verify_claim with active team key"

  status="$(post_json '{"jsonrpc":"2.0","method":"tools/call","params":{"name":"assess_compliance_posture","arguments":{"url":"https://stripe.com/security"}},"id":8}' -H "X-API-Key: $ACTIVE_TEAM_KEY")"
  assert_status "200" "$status" "assess_compliance_posture with active team key"

  status="$(post_json '{"jsonrpc":"2.0","method":"tools/call","params":{"name":"test_hypothesis","arguments":{"hypothesis":"GitHub API is reachable","tests":[{"description":"GitHub API endpoint exists","type":"endpoint_exists","url":"https://api.github.com"}]}},"id":9}' -H "X-API-Key: $ACTIVE_TEAM_KEY")"
  assert_status "200" "$status" "test_hypothesis with active team key"
else
  echo "SKIP: set ACTIVE_TEAM_KEY (or ACTIVE_PRO_KEY) to verify team access across all paid tools"
fi

echo ""
echo "Done."

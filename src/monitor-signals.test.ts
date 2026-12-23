import { describe, expect, it } from "vitest";
import { describeMonitorChange, detectMonitorChanges, extractPricingSignals } from "./monitor-signals";

const reading = (pricesFound: string[], extra: Record<string, unknown> = {}) =>
  JSON.stringify({ pricesFound, plansDetected: ["free", "pro"], hasFreeOption: true, hasFreeTrial: false, extractor: 2, ...extra });

describe("pricing extraction", () => {
  it("reads only prices and plans a visitor can see", () => {
    const signals = extractPricingSignals(`
      <script>self.__next_f.push(["$1","$L12",{"price":"$82"}])</script><style>.a{content:"$5"}</style><!-- $77 -->
      <h2>Free</h2><p>$0</p><h2>Business plan</h2><span>$</span><span>16</span> per user
      <p>We free your team to scale. Trusted by companies that raised $10M and earn $1.5 million.</p>`);
    expect(signals.pricesFound).toEqual(["$0", "$16/user"]);
    expect(signals.plansDetected).toEqual(["free", "business"]);
    expect(signals.hasFreeOption).toBe(true);
  });

  it("keeps sub-cent amounts, thousands, periods, and other currencies intact", () => {
    expect(extractPricingSignals("<p>$0.0025, $1,870 / month, €9 per seat, &pound;12/yr</p>").pricesFound)
      .toEqual(["$0.0025", "$1,870/mo", "€9/seat", "£12/yr"]);
  });
});

describe("change detection", () => {
  it("reports real differences in plain language", () => {
    const before = reading(["$10", "$20"]);
    const after = reading(["$12", "$20"], { plansDetected: ["free", "pro", "team"] });
    expect(detectMonitorChanges(before, after).changed).toBe(true);
    expect(describeMonitorChange(before, after)).toEqual(["Prices added: $12", "Prices removed: $10", "Plans added: team"]);
  });

  it("ignores reordering, page size, and readings from an older extractor", () => {
    expect(detectMonitorChanges(reading(["$10", "$20"]), reading(["$20", "$10"])).changed).toBe(false);
    expect(detectMonitorChanges(JSON.stringify({ allFound: true, pageLength: 100 }), JSON.stringify({ allFound: true, pageLength: 140 })).changed).toBe(false);
    const legacy = JSON.stringify({ pricesFound: ["$1", "$82"], plansDetected: ["team"] });
    expect(detectMonitorChanges(legacy, reading(["$10"])).changed).toBe(false);
    expect(describeMonitorChange(legacy, reading(["$10"]))).toEqual([]);
  });

  it("flags unreadable prices as something to confirm, not a price removal", () => {
    expect(describeMonitorChange(reading(["$10"]), reading([]))[0]).toContain("No prices were readable");
  });

  it("describes keyword, version, and status changes", () => {
    const keywords = (found: boolean) => JSON.stringify({ matchResults: [{ keyword: "sso", found }], allFound: found, anyFound: found });
    expect(describeMonitorChange(keywords(false), keywords(true))).toEqual(['"sso" now appears on the page']);
    expect(describeMonitorChange('{"version":"1.0.0","name":"x"}', '{"version":"1.1.0","name":"x"}')).toEqual(["Version: 1.0.0 → 1.1.0"]);
    expect(describeMonitorChange('{"status":200,"accessible":true}', '{"status":503,"accessible":false}')).toEqual(["HTTP status: 200 → 503", "Reachable: yes → no"]);
  });
});

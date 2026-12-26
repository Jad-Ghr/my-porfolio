import { describe, expect, it } from "vitest";
import { TtlCache } from "../../src/utils/cache.js";

describe("TtlCache", () => {
  it("returns fresh data inside the TTL and stale data after it", () => {
    const cache = new TtlCache<string>(1_000, 10_000);
    cache.set("profile", 1_000);
    expect(cache.get(1_500)).toEqual({ value: "profile", stale: false });
    expect(cache.get(2_500)).toEqual({ value: "profile", stale: true });
    expect(cache.get(12_000)).toBeNull();
  });
});

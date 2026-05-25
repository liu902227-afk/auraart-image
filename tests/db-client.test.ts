import { describe, expect, it } from "vitest";

import { normalizeMysqlDate, toMysqlUtcDateTime } from "@/lib/db/client";

describe("database date helpers", () => {
  it("serializes UTC dates for MySQL datetime fields", () => {
    expect(toMysqlUtcDateTime(new Date("2026-05-18T08:00:00.000Z"))).toBe("2026-05-18 08:00:00");
  });

  it("normalizes MySQL datetime strings as UTC instants", () => {
    expect(normalizeMysqlDate("2026-05-18 08:00:00")).toBe("2026-05-18T08:00:00Z");
  });
});

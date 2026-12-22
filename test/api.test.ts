import { describe, expect, it } from "vitest";
import { buildDigestQuery } from "../src/api";

describe("digest archive query", () => {
  it("selects only the latest run for an archived day and edition", () => {
    const query = buildDigestQuery("2026-12-13", "abend");
    expect(query.sql).toContain("d.run_id = (");
    expect(query.sql).toContain("ORDER BY latest.created_at DESC");
    expect(query.sql).toContain("date(latest.created_at) = date(?)");
    expect(query.sql).toContain("latest.edition = ?");
    expect(query.bindings).toEqual(["2026-12-13", "abend"]);
  });

  it("still constrains the unfiltered endpoint to one newest run", () => {
    const query = buildDigestQuery();
    expect(query.sql).toContain("d.run_id = (");
    expect(query.bindings).toEqual([]);
  });
});

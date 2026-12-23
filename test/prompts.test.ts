import { describe, expect, it } from "vitest";
import { summaryPrompt } from "../src/prompts";
import type { NewsItem } from "../src/types";

describe("summary prompt", () => {
  it("bounds duplicate source data from busy categories", () => {
    const items = Array.from({ length: 10 }, (_, cluster) =>
      Array.from({ length: 8 }, (_, source) => ({
        category: "wirtschaft",
        sourceId: `source-${cluster}-${source}`,
        sourceName: `Quelle ${source}`,
        title: `Eindeutiges Wirtschaftsthema ${cluster} Quelle ${source}`,
        teaser: "x".repeat(300),
        url: `https://example.com/${cluster}/${source}`,
        publishedAt: "2026-12-23T12:00:00.000Z"
      } satisfies NewsItem))
    ).flat();

    const prompt = summaryPrompt("wirtschaft", items);
    const payload = JSON.parse(prompt.split("Meldungen (JSON-Daten): ")[1]) as Array<{
      teaser: string;
      quellen: unknown[];
    }>;

    expect(payload.length).toBeGreaterThan(0);
    expect(payload.every((group) => group.teaser.length <= 220 && group.quellen.length <= 4)).toBe(true);
  });
});

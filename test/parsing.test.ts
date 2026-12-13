import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseOpenInsider } from "../src/adapters";
import { clusterItems, parseFeed, stripHtml, titleSimilarity } from "../src/parsing";
import type { NewsItem } from "../src/types";

const fixture = readFileSync("test/fixtures/rss.xml", "utf8");

describe("feed parsing", () => {
  it("extracts valid RSS entries and normalizes teaser HTML", () => {
    const [item] = parseFeed(fixture, "test", "Testquelle", "politik-de", new Date("2025-12-13T00:00:00Z"));
    expect(item).toEqual({
      sourceId: "test",
      sourceName: "Testquelle",
      category: "politik-de",
      title: "Bundestag beschließt Haushalt",
      teaser: 'Der Bundestag hat den "Haushalt" beschlossen.',
      url: "https://example.com/budget",
      publishedAt: "2025-12-12T08:00:00.000Z"
    });
  });

  it("strips HTML and truncates compact whitespace", () => {
    expect(stripHtml("<p>A&nbsp; &amp; <b>B</b></p>")).toBe("A & B");
  });
});

describe("title clustering", () => {
  const item = (title: string, url: string): NewsItem => ({
    sourceId: "test", sourceName: "Test", category: "welt", title, url,
    teaser: "", publishedAt: "2025-12-13T00:00:00Z"
  });

  it("groups coverage of the same event", () => {
    const first = item("Europa einigt sich auf neues Klimaabkommen", "https://a.test/1");
    const duplicate = item("Neues Klimaabkommen: Europa erzielt Einigung", "https://b.test/1");
    const separate = item("Basketballteam gewinnt Pokal", "https://c.test/1");
    expect(titleSimilarity(first.title, duplicate.title)).toBeGreaterThanOrEqual(0.6);
    expect(clusterItems([first, duplicate, separate])).toHaveLength(2);
  });
});

describe("insider adapter", () => {
  it("reads purchase rows from the OpenInsider table shape", () => {
    const html = `<table><tr>${[
      "icon", "12/12/2025 10:00", "12/11/2025", "ACME", "Acme Corp", "Ada Beispiel",
      "CEO", "D", "Purchase", "1.00", "100", "10,000", "$10,000", "direct"
    ].map((value) => `<td>${value}</td>`).join("")}<td><a href="/filing/1">Filing</a></td></tr></table>`;
    expect(parseOpenInsider(html)).toMatchObject([{
      market: "US", ticker: "ACME", person: "Ada Beispiel", type: "buy", value: 10000
    }]);
  });
});

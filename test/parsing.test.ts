import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { clusterItems, parseFeed, stripHtml, titleSimilarity } from "../src/parsing";
import { SOURCES } from "../src/sources";
import type { NewsItem } from "../src/types";

const fixture = readFileSync("test/fixtures/rss.xml", "utf8");

describe("feed parsing", () => {
  it("uses only news feeds as sources", () => {
    expect(SOURCES).not.toContainEqual(expect.objectContaining({ category: "scores" }));
    expect(SOURCES).not.toContainEqual(expect.objectContaining({ category: "insider" }));
    expect(SOURCES.every((source) => source.type === "rss" || source.type === "atom")).toBe(true);
  });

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
  it("strips escaped Google-style RSS markup", () => {
    const description = "&lt;a href=&quot;https://news.google.com/rss/articles/example&quot;&gt;Geschäft bleibt stabil&lt;/a&gt;&nbsp;&lt;font color=&quot;#6f6f6f&quot;&gt;Wirtschaftsblatt&lt;/font&gt;";
    expect(stripHtml(description)).toBe("Geschäft bleibt stabil Wirtschaftsblatt");
    expect(stripHtml(description.replaceAll("&lt;", "&amp;lt;").replaceAll("&gt;", "&amp;gt;"))).toBe("Geschäft bleibt stabil Wirtschaftsblatt");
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

import type { Category, Source } from "./types";

export const SOURCES: readonly Source[] = [
  { id: "apollo", name: "Apollo News", category: "politik-de", type: "rss", url: "https://apollo-news.net/feed/" },
  { id: "nius", name: "NIUS", category: "politik-de", type: "rss", url: "https://www.nius.de/rss" },
  { id: "tagesschau-inland", name: "Tagesschau", category: "politik-de", type: "rss", url: "https://www.tagesschau.de/index~rss2.xml" },
  { id: "dw-de", name: "DW Deutsch", category: "politik-de", type: "rss", url: "https://rss.dw.com/xml/rss-de-all" },
  { id: "tagesschau-ausland", name: "Tagesschau Ausland", category: "welt", type: "rss", url: "https://www.tagesschau.de/ausland/index~rss2.xml" },
  { id: "bbc-world", name: "BBC World", category: "welt", type: "rss", url: "https://feeds.bbci.co.uk/news/world/rss.xml" },
  { id: "tagesschau-wirtschaft", name: "Tagesschau Wirtschaft", category: "wirtschaft", type: "rss", url: "https://www.tagesschau.de/wirtschaft/index~rss2.xml" },
  { id: "handelsblatt", name: "Handelsblatt", category: "wirtschaft", type: "rss", url: "https://www.handelsblatt.com/contentexport/feed/top-themen" },
  { id: "cnbc", name: "CNBC", category: "wirtschaft", type: "rss", url: "https://www.cnbc.com/id/100003114/device/rss/rss.html" },
  { id: "eurohoops", name: "Eurohoops", category: "basketball", type: "rss", url: "https://www.eurohoops.net/en/feed/" },
  { id: "espn-nba-news", name: "ESPN NBA", category: "basketball", type: "rss", url: "https://www.espn.com/espn/rss/nba/news" },
  { id: "google-euroleague", name: "Google News Euroleague", category: "basketball", type: "rss", url: "https://news.google.com/rss/search?q=Euroleague&hl=de&gl=DE&ceid=DE:de" },
];

export const NEWS_CATEGORIES: readonly Category[] = ["politik-de", "welt", "wirtschaft", "basketball"];

export function sourceById(id: string): Source {
  const source = SOURCES.find((candidate) => candidate.id === id);
  if (!source) throw new Error(`Unknown source: ${id}`);
  return source;
}

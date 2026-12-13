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
  { id: "nba-scores", name: "ESPN NBA Ergebnisse", category: "scores", type: "json", url: "https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard", adapter: "espn" },
  { id: "euroleague-scores", name: "Euroleague Ergebnisse", category: "scores", type: "json", url: "https://api-live.euroleague.net/v2/competitions/E/seasons/E2026/games", adapter: "euroleague" },
  { id: "openinsider", name: "OpenInsider", category: "insider", type: "html", url: "http://openinsider.com/latest-insider-purchases-25k", adapter: "openinsider" },
  { id: "bafin", name: "BaFin Directors' Dealings", category: "insider", type: "csv", url: "https://portal.mvp.bafin.de/database/DealingsInfo/sucheForm.do?meldepflichtigerName=&zeitraum=1&d-4000784-e=1&emittentButton=Suche+Emittent&emittentName=&zeitraumVon=&emittentIsin=&6578706f7274=1&zeitraumBis=", adapter: "bafin" },
  { id: "sec-form-4", name: "SEC Form 4", category: "insider", type: "atom", url: "https://www.sec.gov/cgi-bin/browse-edgar?action=getcurrent&type=4&output=atom", adapter: "sec" },
  { id: "congress", name: "CongressInvests", category: "insider", type: "json", url: "https://congressinvests.com/api/trades", adapter: "congress" }
];

export const NEWS_CATEGORIES: readonly Category[] = ["politik-de", "welt", "wirtschaft", "basketball"];

export function sourceById(id: string): Source {
  const source = SOURCES.find((candidate) => candidate.id === id);
  if (!source) throw new Error(`Unknown source: ${id}`);
  return source;
}

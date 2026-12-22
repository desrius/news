# Source Catalogue (verified 2026-12-13 from a Linux host with curl)

Legend: ✅ works, ⚠️ works with caveats, ❌ not usable

## Politics / Germany & Opinion (your favourites)
| Source | URL | Type | Status | Notes |
|---|---|---|---|---|
| Apollo News | https://apollo-news.net/feed/ | RSS (WordPress) | ✅ | 10 items per fetch; has `content:encoded` (only use the teaser) |
| NIUS | https://www.nius.de/rss | RSS | ✅ | Redirects to nius.de/rss; 50 items with long descriptions, so truncate to 300 chars. `/feed` is a 404 |
| Tagesschau | https://www.tagesschau.de/index~rss2.xml | RSS | ✅ | Neutral counterweight |
| DW Deutsch | https://rss.dw.com/xml/rss-de-all | RSS | ✅ | DE + world |

## World
| Source | URL | Type | Status |
|---|---|---|---|
| Tagesschau Ausland | https://www.tagesschau.de/ausland/index~rss2.xml | RSS | ✅ |
| BBC World | https://feeds.bbci.co.uk/news/world/rss.xml | RSS | ✅ (English; AI translates) |
| Google News (topic queries) | `https://news.google.com/rss/search?q=<query>&hl=de&gl=DE&ceid=DE:de` | RSS | ✅ Flexible catch-all; links are Google redirect URLs |

## Economy / Markets
| Source | URL | Type | Status |
|---|---|---|---|
| Tagesschau Wirtschaft | https://www.tagesschau.de/wirtschaft/index~rss2.xml | RSS | ✅ |
| Handelsblatt Top-Themen | https://www.handelsblatt.com/contentexport/feed/top-themen | RSS | ✅ (some articles paywalled; teaser is enough) |
| CNBC Top News | https://www.cnbc.com/id/100003114/device/rss/rss.html | RSS | ✅ |
| Google News Europa | https://news.google.com/rss/search?q=europa+wirtschaft&hl=de&gl=DE&ceid=DE:de | RSS | ✅ |
| Google News Deutschland | https://news.google.com/rss/search?q=deutschland+wirtschaft&hl=de&gl=DE&ceid=DE:de | RSS | ✅ |
| Google News Litauen | https://news.google.com/rss/search?q=lithuania+economy&hl=en&gl=LT&ceid=LT:en | RSS | ✅ (English; AI translates) |
| finanzen.net | https://www.finanzen.net/rss/news | RSS | ❌ 403 bot protection |

## Basketball
| Source | URL | Type | Status | Notes |
|---|---|---|---|---|
| Eurohoops | https://www.eurohoops.net/en/feed/ | RSS | ✅ | Euroleague news |
| Google News "Euroleague" | see Google News pattern | RSS | ✅ | German-language coverage |
| ESPN NBA news | https://www.espn.com/espn/rss/nba/news | RSS | ✅ | |
| Euroleague RSS | https://www.euroleaguebasketball.net/rss | RSS | ❌ 429 rate limited |
| basketnews.com RSS | https://basketnews.com/rss/news.rss | — | ❌ Returns HTML, not RSS |

## Positive news
| Source | URL | Type | Status |
|---|---|---|---|
| Good News Network | https://www.goodnewsnetwork.org/feed/ | RSS | ✅ (English; AI translates) |
| Google News Positive Nachrichten | https://news.google.com/rss/search?q=positive+nachrichten&hl=de&gl=DE&ceid=DE:de | RSS | ✅ (the summarizer filters for genuinely positive stories) |

## Fetch etiquette
- User-Agent: `MeinBriefing/1.0 (+https://<your-domain>; <your-email>)`.
- Only 2 runs per day. Send `If-Modified-Since`/`ETag` where supported and store them per source in D1.
- Each adapter has a 10 s timeout, fails independently, and records its status in the `runs` table.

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
| finanzen.net | https://www.finanzen.net/rss/news | RSS | ❌ 403 bot protection |

## Basketball
| Source | URL | Type | Status | Notes |
|---|---|---|---|---|
| Eurohoops | https://www.eurohoops.net/en/feed/ | RSS | ✅ | Euroleague news |
| Google News "Euroleague" | see Google News pattern | RSS | ✅ | German-language coverage |
| ESPN NBA news | https://www.espn.com/espn/rss/nba/news | RSS | ✅ | |
| **NBA scores** | https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard (`?dates=YYYYMMDD`) | JSON | ⚠️ | 403 without a browser-like User-Agent, 200 with one. Unofficial API |
| **Euroleague results** | `https://api-live.euroleague.net/v2/competitions/E/seasons/E2026/games` | JSON | ✅ | Official public API, about 760 KB for the whole season. Filter by date and cache. Season code changes yearly (E2026 = 2026/27) |
| Euroleague RSS | https://www.euroleaguebasketball.net/rss | RSS | ❌ 429 rate limited |
| basketnews.com RSS | https://basketnews.com/rss/news.rss | — | ❌ Returns HTML, not RSS |

## Insider Trading
| Source | URL | Type | Status | Notes |
|---|---|---|---|---|
| SEC EDGAR Form 4 (latest) | https://www.sec.gov/cgi-bin/browse-edgar?action=getcurrent&type=4&output=atom | Atom | ✅ | **The User-Agent must include a contact email** (SEC policy). The feed is high-volume and only lists filings, so use it for big-name filters only |
| OpenInsider – latest purchases ≥$25k | http://openinsider.com/latest-insider-purchases-25k | HTML table | ⚠️ | Best curated US data (ticker, insider, title, $ value). Parse with HTMLRewriter. `/rss` does not exist |
| BaFin Directors' Dealings (Art. 19 MAR) | `https://portal.mvp.bafin.de/database/DealingsInfo/sucheForm.do?meldepflichtigerName=&zeitraum=1&d-4000784-e=1&emittentButton=Suche+Emittent&emittentName=&zeitraumVon=&emittentIsin=&6578706f7274=1&zeitraumBis=` | CSV | ✅ | Official CSV export (`zeitraum=1` = recent). German insider buys/sells |
| US Congress trades – CongressInvests | https://congressinvests.com/ (API) | JSON | ⚠️ | Free, 100 req/day, no key needed. Third-party and may disappear |
| US Congress trades – Bargo | https://www.bargo.ai/free-apis/congress | JSON | ⚠️ | Free, open CORS, last 3 months. Third-party fallback |
| House/Senate Stock Watcher S3 | — | — | ❌ 403 (project discontinued) |
| Capitol Trades | https://www.capitoltrades.com/trades | HTML | ❌ 429 / bot checkpoint |
| Quiver / Finnhub congress | — | API | ❌ Requires a paid key |

## Fetch etiquette
- User-Agent: `MeinBriefing/1.0 (+https://<your-domain>; <your-email>)`. For ESPN, a browser-like UA is needed.
- Only 2 runs per day. Send `If-Modified-Since`/`ETag` where supported and store them per source in D1.
- Each adapter has a 10 s timeout, fails independently, and records its status in the `runs` table.

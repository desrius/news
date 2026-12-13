# Architecture & Feasibility

## 1. Cloudflare Free Tier: Fit Check (limits as of Dec 2026)
| Resource | Free limit | Our usage | OK? |
|---|---|---|---|
| Worker requests | 100,000/day | Dashboard views + about 60 queue/cron invocations per day | ✅ |
| CPU per invocation (HTTP & cron) | **10 ms** | Parsing one feed per invocation (fan-out). Network wait does not count | ⚠️ main risk; see §3 |
| Subrequests per invocation | 50 | 1–3 per invocation thanks to fan-out | ✅ |
| Cron Triggers | Available | 2 schedules | ✅ |
| Queues | 10,000 ops/day | About 3 ops × 30 messages × 2 runs ≈ 200 | ✅ |
| D1 | 5M rows read / 100K written per day, 5 GB | A few hundred writes per run | ✅ |
| KV | 100K reads / 1K writes per day | Optional cache for ETags/latest digest | ✅ |
| Workers AI | 10K neurons/day | Fallback only | ✅ |
| Pages / static assets | Unlimited static requests | Dashboard | ✅ |
| Cloudflare Access (Zero Trust) | Free ≤ 50 users | 1 user (you) | ✅ |

**Conclusion:** This is feasible on the free tier if the work is split into small invocations.

## 2. Components
```
            ┌──────────── Cron (05:00 & 17:00 UTC ≈ 06/18 Uhr Berlin, winter) ────────────┐
            ▼                                                                             │
   [scheduler] ──enqueue──► Queue "fetch" ──► [fetch-consumer] ──► D1 items / trades / games
                                                         │
                                     after fetch window: enqueue (delaySeconds staggered)
                                                         ▼
                                   Queue "summarize" ──► [summarize-consumer] ──► Groq API
                                                         │                       (fallback: Workers AI)
                                                         ▼
                                               D1 digests (JSON per category)
                                                         │
   Browser ──(Cloudflare Access)──► Worker static assets (dashboard) ──► /api/* ──► D1
```
- One Worker script handles `scheduled`, `queue` and `fetch`, so a single deploy covers everything.
- Stack: TypeScript, Wrangler, no heavy framework. The UI is plain HTML/CSS plus a small TS bundle, or Preact if needed.

## 3. Staying within 10 ms CPU
- **One source per invocation** (queue batch size 1).
- Parse with **HTMLRewriter** (native, streaming, very cheap) or a small regex-based RSS extractor instead of a DOM/XML library.
- Truncate teasers early (≤300 chars) and keep only items newer than `last_seen` for the source.
- Euroleague's season JSON (760 KB) is the heaviest. Use a per-round endpoint if available, or fetch at most once per day and cache it in KV.
- The AI call happens in its own invocation, and waiting for Groq costs almost no CPU. JSON.parse of about 3 KB is cheap.
- Cloudflare tolerates occasional small overruns, but we design for the limit and log `cpuTime` during testing (`wrangler tail`).
- **Plan B** if limits are still hit: run the same TypeScript pipeline as a Node script in **GitHub Actions** (cron `0 5,17 * * *`) and POST the results to a secret-protected `/api/ingest` endpoint. Both paths share the same code modules.

## 4. AI Budget (Groq Free, `openai/gpt-oss-120b`)
- Limits: 8K tokens/min, 200K tokens/day, 1,000 req/day, 30 RPM.
- Per run: 6 category calls (Politik DE, Welt, Wirtschaft, Basketball, Insider-Radar, Top-Überblick).
  - Input ≤ about 5K tokens (about 40 items × 120 tokens), output ≤ about 1.5K. Total ≤ about 6.5K per call.
  - **Calls are ≥ 65 s apart** (queue `delaySeconds`) to respect TPM.
- Total ≈ 40K tokens/run × 2 ≈ **80K/day**, which is about 40% of the daily quota and leaves headroom for retries.
- 429 handling: read the `retry-after` header and re-enqueue with a delay. After 2 failures, switch to `gpt-oss-20b`, then Workers AI.
- The "Top-Überblick" call uses only the already-produced category summaries, so its input is small.

## 5. Prompt Design (German output)
System prompt (outline):
- "Du bist ein Nachrichtenredakteur. Schreibe auf Deutsch in einfacher, klarer Sprache (kurze Sätze, Fachbegriffe kurz erklären)."
- "Nutze NUR die gelieferten Meldungen. Erfinde nichts. Wenn unklar, sag es."
- "Fasse Meldungen zum selben Thema zusammen. Nenne alle Quellen als Links."
- "Kennzeichne Meinungsbeiträge/Kommentare als solche; trenne Fakten von Meinung."
- "Bewerte Wichtigkeit 1–5 nach Relevanz für einen Leser in Deutschland, der sich für Politik, Wirtschaft, Basketball und Börse interessiert."
- Output must be **strict JSON** (Groq `response_format: json_object`), validated with a schema and retried once on failure:
```json
{ "stories": [ { "titel": "", "zusammenfassung": "", "warum_wichtig": "", "wichtigkeit": 1, "ist_meinung": false, "quellen": [{"name": "", "url": ""}] } ] }
```
- Insider-Radar: the trades table is computed deterministically. The AI only adds 3–5 sentences, for example "Auffällig: mehrere Vorstände von X kaufen".
- Basketball: the scores table is deterministic. The AI writes a short recap from the news items.

## 6. Data Model (D1)
- `sources(id, name, category, type, url, etag, last_modified, last_fetch_at, last_status)`
- `items(id, source_id, category, url_hash UNIQUE, url, title, teaser, published_at, fetched_at, run_id)`
- `insider_trades(id, market[US|DE|CONGRESS], ticker/isin, company, person, role, type[buy|sell], value, currency, trade_date, filed_date, url, UNIQUE(...))`
- `games(id, league[NBA|EL], game_date, home, away, home_score, away_score, status, UNIQUE(league, external_id))`
- `digests(id, run_id, created_at, edition[morgen|abend], category, model, json)`
- `runs(id, started_at, finished_at, status, log_json)`
- Retention: delete `items` older than 14 days and keep `digests` for the archive.

## 7. Dashboard
- Sections: **Top-Überblick**, Politik, Welt, Wirtschaft, Basketball (results + news), Insider-Radar (US / DE / Kongress tabs).
- Each story shows a title, a 2–4 sentence summary, "Warum wichtig", importance dots, an opinion badge and source links.
- Header shows the edition switch (Morgen/Abend), a date picker for the archive, and the "zuletzt aktualisiert" timestamp.
- Mobile-first, dark mode, no tracking, no external fonts.

## 8. Security
- Cloudflare Access protects the whole hostname except `/api/run` and `/api/ingest`, which use a bearer secret (`wrangler secret`).
- `GROQ_API_KEY` is stored only as a Worker secret and never in the repo.
- CSP headers are set and stored AI text is HTML-escaped (render it as text, not HTML).

## 9. Deployment Steps (high level)
1. Create a free Cloudflare account, add your domain, and create a Groq account and API key.
2. `npm create cloudflare@latest`, then run `wrangler d1 create news`, `wrangler queues create fetch`, `wrangler queues create summarize`.
3. `wrangler secret put GROQ_API_KEY` and `wrangler secret put RUN_TOKEN`.
4. `wrangler d1 migrations apply news --remote`, then `wrangler deploy`.
5. Set up a custom domain route, then create a Zero Trust Access application with an email-OTP policy for your address.
6. Trigger `POST /api/run` once and check `wrangler tail`.

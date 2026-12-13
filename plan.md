# Plan: Personal German News Dashboard ("Mein Briefing") on Cloudflare Free Tier

## Problem
A private dashboard on a Cloudflare-hosted domain that twice a day collects news on:
- Politics (DE + world), with Apollo News and NIUS as preferred sources
- Economy / markets
- Basketball (Euroleague and NBA), including scores and results
- Insider trades: US (SEC Form 4 / OpenInsider), Germany (BaFin Directors' Dealings), US Congress trades
- Major world events

A free LLM then writes an **easy-to-read German digest** that links to the original articles.
Budget: €0 (Cloudflare Free + Groq Free).

Companion docs (same folder):
- `sources.md`: verified source catalogue (URLs tested 2026-12-13)
- `architecture.md`: Cloudflare design, limits, AI budget, prompt design, data model

## Decision 1: RSS/APIs + AI summarizing, NOT "let the AI do everything"
| Option | Verdict |
|---|---|
| **A. Fetch RSS/APIs ourselves → AI only ranks & summarizes** | ✅ **Chosen.** Deterministic sources (incl. Apollo/NIUS), real links, cheap in tokens, no hallucinated news. |
| B. AI with web search (e.g. Groq `compound`) | ❌ Can't guarantee Apollo/NIUS, small and unclear free quota, can invent or misdate stories, no stable links. |
| C. Scrape full article pages | ❌ Not needed. Expensive in CPU/tokens, legal grey area, paywalls/bot protection. RSS teasers are enough for a digest. |

## Decision 2: AI provider
- **Primary: Groq Free.** Llama 3.3 70B is **no longer free** (moved to Enterprise on 2026-12-01). Use `openai/gpt-oss-120b` (best quality, good German). Free limits per model: 30 RPM, 1,000 req/day, **8K tokens/min, 200K tokens/day**.
- **Fallback 1:** `openai/gpt-oss-20b` on Groq (separate per-model quota).
- **Fallback 2:** Cloudflare Workers AI `@cf/meta/llama-3.3-70b-instruct-fp8-fast` (10K neurons/day free; enough for about 1 emergency digest).
- The OpenAI-compatible API means one small client with a model/base-URL list.

## Decision 3: Hosting is feasible on Cloudflare Free
- **Worker + Cron Triggers** (2 runs per day: 06:00 and 18:00 Europe/Berlin, written as UTC cron).
- **Queues** fan the work out, so each invocation stays under the **10 ms CPU** and **50 subrequest** free limits. Network wait does not count as CPU time.
- **D1** (SQLite) stores items, digests and scores. **Pages / Worker static assets** serve the dashboard.
- **Cloudflare Access (Zero Trust Free, ≤50 users)** keeps the dashboard private (only you, via email OTP).
- Main risk: 10 ms CPU while parsing large feeds. Mitigations are in `architecture.md`. If a run still fails, the **plan B** is to run the fetch and AI pipeline in **GitHub Actions cron** (free) and push results into D1 through a small authenticated Worker endpoint. The dashboard stays on Cloudflare.

## Run pipeline (twice a day)
1. `cron` → enqueue one message per source (about 20 sources).
2. `fetch-consumer` → fetch one source, parse it lightly, normalize items `{source, category, title, teaser≤300 chars, url, published}`, dedupe by URL hash, and insert new items into D1.
3. After fetching, `summarize` messages go out per category, **staggered with queue delays (≥60 s)** to respect 8K TPM.
4. For each category: select items since the last digest, prefilter and cluster them (same story across sources), then send one Groq call that returns strict JSON (top stories, German summary, why it matters, source links).
5. `compose` → store the digest in D1, including the "Insider-Radar" and "Basketball-Ergebnisse" sections, which are data tables with a short AI comment.
6. The dashboard reads the latest digest and the archive from D1 through a JSON API.

## Todos
1. **scaffold**: Create a TypeScript Workers project (wrangler, D1, Queues, cron, static assets), lint/test setup, README.
2. **schema**: D1 schema and migrations (sources, items, digests, insider_trades, games, runs).
3. **source-config**: Source catalogue as code (`sources.ts`) from `sources.md`, with category, type (rss/json/csv/html) and limits.
4. **fetchers**: Lightweight RSS/Atom parser plus adapters for SEC Form 4 Atom, OpenInsider HTML (HTMLRewriter), BaFin CSV, Congress API, Euroleague JSON and ESPN NBA JSON.
5. **dedupe-filter**: URL hashing, title similarity clustering, keyword and recency prefilter, per-category caps.
6. **ai-client**: Groq client with model fallback chain, 429/retry handling, token estimation, JSON-mode output validation.
7. **prompts**: German "Leichte Sprache-nah" system prompt and per-category prompts with neutrality and no-invention rules (see `architecture.md`).
8. **pipeline**: Cron → queue fan-out → fetch consumers → staggered summarize → compose; run bookkeeping and error logging.
9. **dashboard**: Mobile-first static UI (categories as tabs/cards, scores table, Insider-Radar table, links, archive by date).
10. **api**: `GET /api/digest/latest`, `/api/digest/:date`, `/api/scores`, `/api/insider`. Protect the manual trigger `POST /api/run` with a secret.
11. **access**: Domain/route setup and Cloudflare Access policy (only your email), with docs.
12. **deploy-docs**: Step-by-step deployment guide (accounts, `wrangler secret put GROQ_API_KEY`, D1/Queue creation, Access), plus plan B for GitHub Actions.
13. **tests**: Unit tests for parsers (fixture feeds), dedupe and prompt JSON validation, plus a local `wrangler dev` dry run.

Dependencies: schema, source-config → fetchers → dedupe-filter → pipeline; ai-client, prompts → pipeline; pipeline → api → dashboard; access and deploy-docs come last; tests run alongside each module.

## Notes / Considerations
- **Neutral German summaries:** Apollo and NIUS are opinion-heavy. The prompt asks the AI to label opinion pieces ("Kommentar") and to separate facts from commentary, while keeping your sources.
- **Copyright:** Store only titles, short teasers, our own summaries and links. Do not republish full texts.
- **Politeness:** Fetch only twice a day, use a descriptive User-Agent (SEC **requires** one with a contact email), and honor 429 responses.
- **Fragile sources:** OpenInsider (HTML), Congress third-party APIs and BaFin CSV may change. Each adapter fails independently, and the digest marks a section as "Quelle nicht verfügbar".
- **Euroleague RSS returned 429.** Use the official `api-live.euroleague.net` JSON for results and Eurohoops/Google News for news.
- **Out of scope for v1:** push notifications, personalization learning, full-text scraping, and multi-user accounts.

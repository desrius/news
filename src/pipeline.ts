import { parseSource } from "./adapters";
import { AiClientError, generateDigest } from "./ai";
import { persistAdapterResult, selectRecentItems } from "./db";
import { clusterItems } from "./parsing";
import { overviewPrompt, summaryPrompt } from "./prompts";
import { NEWS_CATEGORIES, SOURCES, sourceById } from "./sources";
import type { Category, Digest, FetchMessage, SummaryMessage } from "./types";

export async function startRun(env: Env, runId = crypto.randomUUID()): Promise<string> {
  await env.DB.batch(SOURCES.map((source) => env.DB.prepare(
    "INSERT OR IGNORE INTO sources (id, name, category, type, url) VALUES (?, ?, ?, ?, ?)"
  ).bind(source.id, source.name, source.category, source.type, source.url)));
  await env.DB.prepare(
    "INSERT INTO runs (id, started_at, status, expected_sources) VALUES (?, ?, 'running', ?)"
  ).bind(runId, new Date().toISOString(), SOURCES.length).run();
  await Promise.all(SOURCES.map((source) => env.FETCH_QUEUE.send({ kind: "fetch", runId, sourceId: source.id } satisfies FetchMessage)));
  return runId;
}

export async function fetchSource(env: Env, message: FetchMessage): Promise<void> {
  const source = sourceById(message.sourceId);
  const state = await env.DB.prepare(
    "SELECT etag, last_modified FROM sources WHERE id = ?"
  ).bind(source.id).first<{ etag: string | null; last_modified: string | null }>();
  const headers: HeadersInit = { "User-Agent": `MeinBriefing/1.0 (+${env.PUBLIC_ORIGIN}; ${env.CONTACT_EMAIL})` };
  if (state?.etag) headers["If-None-Match"] = state.etag;
  if (state?.last_modified) headers["If-Modified-Since"] = state.last_modified;
  try {
    const response = await fetch(source.url, { headers, signal: AbortSignal.timeout(10_000) });
    if (response.status !== 304 && !response.ok) throw new Error(`HTTP ${response.status}`);
    if (response.status !== 304) {
      const parsed = await parseSource(source, await response.text());
      await persistAdapterResult(env.DB, source.id, message.runId, parsed);
    }
    await env.DB.batch([
      env.DB.prepare("UPDATE sources SET etag=?, last_modified=?, last_fetch_at=?, last_status='ok' WHERE id=?")
        .bind(
          response.headers.get("etag") ?? (response.status === 304 ? state?.etag ?? null : null),
          response.headers.get("last-modified") ?? (response.status === 304 ? state?.last_modified ?? null : null),
          new Date().toISOString(), source.id
        ),
      env.DB.prepare(
        "INSERT OR REPLACE INTO run_sources (run_id, source_id, status, completed_at) VALUES (?, ?, 'ok', ?)"
      ).bind(message.runId, source.id, new Date().toISOString())
    ]);
  } catch (error) {
    const failure = error instanceof Error ? error.message.slice(0, 300) : "unknown error";
    await env.DB.prepare("UPDATE sources SET last_fetch_at=?, last_status=? WHERE id=?")
      .bind(new Date().toISOString(), failure, source.id).run();
    await env.DB.batch([
      env.DB.prepare(
        "INSERT OR REPLACE INTO run_sources (run_id, source_id, status, error, completed_at) VALUES (?, ?, 'error', ?, ?)"
      ).bind(message.runId, source.id, failure, new Date().toISOString()),
      env.DB.prepare("UPDATE runs SET log_json=json_insert(log_json, '$[#]', ?) WHERE id=?")
        .bind(JSON.stringify({ source: source.id, status: "error", error: failure, at: new Date().toISOString() }), message.runId)
    ]);
    await maybeEnqueueSummaries(env, message.runId);
    return;
  }
  await env.DB.prepare("UPDATE runs SET log_json=json_insert(log_json, '$[#]', ?) WHERE id=?")
    .bind(JSON.stringify({ source: source.id, status: "ok", at: new Date().toISOString() }), message.runId).run();
  await maybeEnqueueSummaries(env, message.runId);
}

async function maybeEnqueueSummaries(env: Env, runId: string): Promise<void> {
  await env.DB.prepare(
    "UPDATE runs SET completed_sources=(SELECT count(*) FROM run_sources WHERE run_id=?) WHERE id=?"
  ).bind(runId, runId).run();
  const claim = await env.DB.prepare(
    "UPDATE runs SET status='summarizing' WHERE id=? AND status='running' AND completed_sources=expected_sources"
  ).bind(runId).run();
  if (claim.meta.changes) await enqueueSummaries(env, runId);
}

async function enqueueSummaries(env: Env, runId: string): Promise<void> {
  for (let index = 0; index < NEWS_CATEGORIES.length; index++) {
    await env.SUMMARY_QUEUE.send(
      { kind: "summarize", runId, category: NEWS_CATEGORIES[index] } satisfies SummaryMessage,
      { delaySeconds: index * 65 }
    );
  }
  await env.SUMMARY_QUEUE.send({ kind: "finalize", runId } satisfies SummaryMessage, { delaySeconds: NEWS_CATEGORIES.length * 65 });
}

export async function summarizeCategory(env: Env, message: Extract<SummaryMessage, { kind: "summarize" }>): Promise<void> {
  const items = await selectRecentItems(env.DB, message.category, message.runId);
  const digest = items.length
    ? await generateDigest(env, summaryPrompt(message.category, items), items.map((item) => item.url))
    : { digest: { stories: [] }, model: "no-items" };
  await storeDigest(env, message.runId, message.category, digest.digest, digest.model);
}

export async function finalizeRun(env: Env, message: Extract<SummaryMessage, { kind: "finalize" }>): Promise<void> {
  const { results } = await env.DB.prepare(
    "SELECT category, json FROM digests WHERE run_id=? AND category != 'top'"
  ).bind(message.runId).all<{ category: Category; json: string }>();
  if (results.length < NEWS_CATEGORIES.length) {
    const attempt = (message.attempt ?? 0) + 1;
    if (attempt <= 6) {
      await env.SUMMARY_QUEUE.send({ ...message, attempt } satisfies SummaryMessage, { delaySeconds: 90 });
      return;
    }
    const completed = new Set(results.map((result) => result.category));
    const missing = NEWS_CATEGORIES.filter((category) => !completed.has(category));
    for (const category of missing) {
      await storeUnavailableDigest(env, message.runId, category, "Category summary did not finish after queue retries");
    }
    console.error("Run completed with unavailable categories", message.runId, missing);
  }
  const available = [...results];
  for (const category of NEWS_CATEGORIES) {
    if (!available.some((result) => result.category === category)) {
      available.push({ category, json: JSON.stringify({ stories: [] }) });
    }
  }
  const categories = available.map((row) => ({ category: row.category, stories: (JSON.parse(row.json) as Digest).stories }));
  const sourceUrls = categories.flatMap((category) => category.stories.flatMap((story) => story.quellen.map((source) => source.url)));
  const overview = await generateDigest(env, overviewPrompt(categories), sourceUrls);
  const edition = new Date().getUTCHours() < 12 ? "morgen" : "abend";
  await digestStatement(env.DB, message.runId, "top", overview.model, overview.digest, edition).run();
  await env.DB.prepare("UPDATE runs SET finished_at=?, status='complete' WHERE id=?")
    .bind(new Date().toISOString(), message.runId).run();
}

async function storeDigest(env: Env, runId: string, category: Category, digest: Digest, model: string): Promise<void> {
  const edition = new Date().getUTCHours() < 12 ? "morgen" : "abend";
  await digestStatement(env.DB, runId, category, model, digest, edition).run();
}

export async function storeUnavailableSummary(
  env: Env,
  runId: string,
  category: Category,
  cause: unknown
): Promise<void> {
  const failure = errorMessage(cause);
  const items = await selectRecentItems(env.DB, category, runId);
  const digest: Digest = {
    stories: clusterItems(items).slice(0, 7).map((group) => {
      const lead = group[0];
      return {
        titel: lead.title,
        zusammenfassung: lead.teaser || `${lead.sourceName} meldet: ${lead.title}`,
        warum_wichtig: `Aktuelle Meldung von ${lead.sourceName}.`,
        wichtigkeit: 3,
        ist_meinung: false,
        quellen: group.map((item) => ({ name: item.sourceName, url: item.url })).slice(0, 8)
      };
    })
  };
  await storeDigest(env, runId, category, digest, items.length ? "rss-fallback" : "unavailable");
  console.error("Category summary unavailable", runId, category, failure);
  await env.DB.prepare("UPDATE runs SET log_json=json_insert(log_json, '$[#]', ?) WHERE id=?")
    .bind(JSON.stringify({ category, status: "unavailable", error: failure, at: new Date().toISOString() }), runId)
    .run();
}

async function storeUnavailableDigest(env: Env, runId: string, category: Category, failure: string): Promise<void> {
  console.error("Category summary unavailable", runId, category, failure);
  await storeDigest(env, runId, category, { stories: [] }, "unavailable");
}

export async function finishRunWithFallback(env: Env, runId: string, cause: unknown): Promise<void> {
  const { results } = await env.DB.prepare(
    "SELECT category, json FROM digests WHERE run_id=? AND category != 'top' ORDER BY created_at"
  ).bind(runId).all<{ category: Category; json: string }>();
  const stories = results
    .flatMap((row) => (JSON.parse(row.json) as Digest).stories[0] ?? [])
    .filter((story) => story)
    .slice(0, 5);
  const edition = new Date().getUTCHours() < 12 ? "morgen" : "abend";
  const failure = errorMessage(cause);
  await digestStatement(env.DB, runId, "top", "rss-fallback", { stories }, edition).run();
  await env.DB.prepare(
    "UPDATE runs SET finished_at=?, status='complete', log_json=json_insert(log_json, '$[#]', ?) WHERE id=?"
  ).bind(
    new Date().toISOString(),
    JSON.stringify({ status: "fallback-complete", error: failure, at: new Date().toISOString() }),
    runId
  ).run();
}

function digestStatement(db: D1Database, runId: string, category: string, model: string, value: unknown, edition: string): D1PreparedStatement {
  return db.prepare(
    "INSERT INTO digests (run_id, created_at, edition, category, model, json) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(run_id, category) DO UPDATE SET created_at=excluded.created_at, edition=excluded.edition, model=excluded.model, json=excluded.json"
  ).bind(runId, new Date().toISOString(), edition, category, model, JSON.stringify(value));
}

export function aiRetryDelay(error: unknown): number {
  return error instanceof AiClientError && error.status === 429
    ? Math.max(60, error.retryAfter ?? 120)
    : 60;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message.slice(0, 300) : "unknown error";
}

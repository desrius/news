import type { AdapterResult } from "./adapters";
import type { NewsItem } from "./types";

async function hash(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
export async function persistAdapterResult(db: D1Database, sourceId: string, runId: string, result: AdapterResult): Promise<void> {
  const statements: D1PreparedStatement[] = [];
  for (const item of result.items.slice(0, 60)) {
    statements.push(db.prepare(
      "INSERT OR IGNORE INTO items (source_id, category, url_hash, url, title, teaser, published_at, fetched_at, run_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
    ).bind(sourceId, item.category, `${item.category}:${await hash(item.url)}`, item.url, item.title, item.teaser, item.publishedAt, new Date().toISOString(), runId));
  }
  if (statements.length) await db.batch(statements);
}

export async function selectRecentItems(db: D1Database, category: NewsItem["category"], runId: string): Promise<Array<NewsItem & { fetchedAt: string }>> {
  const { results } = await db.prepare(`
    SELECT sourceId, sourceName, category, url, title, teaser, publishedAt, fetchedAt FROM (
      SELECT i.source_id AS sourceId, s.name AS sourceName, i.category, i.url, i.title, i.teaser,
             i.published_at AS publishedAt, i.fetched_at AS fetchedAt,
             ROW_NUMBER() OVER (PARTITION BY i.source_id ORDER BY julianday(i.published_at) DESC) AS source_rank
      FROM items i JOIN sources s ON s.id = i.source_id
      WHERE i.category = ? AND julianday(i.published_at) >= julianday('now', '-36 hours')
        AND (i.run_id = ? OR julianday(i.fetched_at) >= julianday('now', '-36 hours'))
    )
    ORDER BY source_rank, julianday(publishedAt) DESC LIMIT 50
  `).bind(category, runId).all();
  return results as unknown as Array<NewsItem & { fetchedAt: string }>;
}

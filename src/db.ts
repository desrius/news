import type { AdapterResult } from "./adapters";
import type { Game, InsiderTrade, NewsItem } from "./types";

async function hash(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function persistAdapterResult(db: D1Database, sourceId: string, runId: string, result: AdapterResult): Promise<void> {
  const statements: D1PreparedStatement[] = [];
  for (const item of result.items.slice(0, 60)) {
    statements.push(db.prepare(
      "INSERT OR IGNORE INTO items (source_id, category, url_hash, url, title, teaser, published_at, fetched_at, run_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
    ).bind(sourceId, item.category, await hash(item.url), item.url, item.title, item.teaser, item.publishedAt, new Date().toISOString(), runId));
  }
  for (const game of result.games) {
    statements.push(db.prepare(
      "INSERT INTO games (league, external_id, game_date, home, away, home_score, away_score, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(league, external_id) DO UPDATE SET game_date=excluded.game_date, home_score=excluded.home_score, away_score=excluded.away_score, status=excluded.status"
    ).bind(game.league, game.externalId, game.gameDate, game.home, game.away, game.homeScore ?? null, game.awayScore ?? null, game.status));
  }
  for (const trade of result.trades) {
    statements.push(db.prepare(
      "INSERT OR IGNORE INTO insider_trades (market, ticker, isin, company, person, role, type, value, currency, trade_date, filed_date, url) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    ).bind(trade.market, trade.ticker ?? null, trade.isin ?? null, trade.company, trade.person, trade.role ?? null, trade.type, trade.value ?? null, trade.currency, trade.tradeDate ?? null, trade.filedDate ?? null, trade.url));
  }
  if (statements.length) await db.batch(statements);
}

export async function selectRecentItems(db: D1Database, category: NewsItem["category"], runId: string): Promise<Array<NewsItem & { fetchedAt: string }>> {
  const { results } = await db.prepare(`
    SELECT i.source_id AS sourceId, s.name AS sourceName, i.category, i.url, i.title, i.teaser,
           i.published_at AS publishedAt, i.fetched_at AS fetchedAt
    FROM items i JOIN sources s ON s.id = i.source_id
    WHERE i.category = ? AND i.published_at >= datetime('now', '-36 hours')
      AND (i.run_id = ? OR i.fetched_at >= datetime('now', '-36 hours'))
    ORDER BY i.published_at DESC LIMIT 50
  `).bind(category, runId).all();
  return results as unknown as Array<NewsItem & { fetchedAt: string }>;
}

export async function selectGames(db: D1Database): Promise<Game[]> {
  const { results } = await db.prepare(`
    SELECT league, external_id AS externalId, game_date AS gameDate, home, away,
           home_score AS homeScore, away_score AS awayScore, status
    FROM games WHERE game_date >= datetime('now', '-3 days') ORDER BY game_date DESC LIMIT 30
  `).all();
  return results as unknown as Game[];
}

export async function selectTrades(db: D1Database): Promise<InsiderTrade[]> {
  const { results } = await db.prepare(`
    SELECT market, ticker, isin, company, person, role, type, value, currency,
           trade_date AS tradeDate, filed_date AS filedDate, url
    FROM insider_trades
    WHERE COALESCE(trade_date, filed_date) >= date('now', '-14 days')
    ORDER BY COALESCE(trade_date, filed_date) DESC LIMIT 80
  `).all();
  return results as unknown as InsiderTrade[];
}

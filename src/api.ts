function json(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
  });
}

export async function getDigestResponse(db: D1Database, date?: string, edition?: string): Promise<Response> {
  const { sql, bindings } = buildDigestQuery(date, edition);
  const { results } = await db.prepare(sql).bind(...bindings).all<{ runId: string; createdAt: string; edition: string; category: string; model: string; json: string }>();
  return json({
    updatedAt: results[0]?.createdAt ?? null,
    edition: results[0]?.edition ?? null,
    runId: results[0]?.runId ?? null,
    categories: Object.fromEntries(results.map((row) => [row.category, JSON.parse(row.json)])),
    availableDates: (await db.prepare(
      "SELECT DISTINCT date(created_at) AS date FROM digests ORDER BY date DESC LIMIT 30"
    ).all<{ date: string }>()).results.map((row) => row.date)
  });
}

export function buildDigestQuery(date?: string, edition?: string): { sql: string; bindings: string[] } {
  const bindings: string[] = [];
  let filter = "";
  if (date) {
    filter += " AND date(created_at) = date(?)";
    bindings.push(date);
  }
  if (edition) {
    filter += " AND edition = ?";
    bindings.push(edition);
  }
  return {
    sql: `
      SELECT d.run_id AS runId, d.created_at AS createdAt, d.edition, d.category, d.model, d.json
      FROM digests d
      WHERE d.category NOT IN ('insider', 'scores')
        AND d.run_id = (
          SELECT latest.run_id
          FROM digests latest
          WHERE 1=1${filter}
          ORDER BY latest.created_at DESC
          LIMIT 1
        )
      ORDER BY CASE d.category WHEN 'top' THEN 0 ELSE 1 END
    `,
    bindings
  };
}

export async function getScoresResponse(db: D1Database, date?: string, edition?: string): Promise<Response> {
  const latest = await latestSpecialDigest(db, "scores", date, edition);
  return json(latest ?? { comment: "", games: [] });
}

export async function getInsiderResponse(db: D1Database, date?: string, edition?: string): Promise<Response> {
  const latest = await latestSpecialDigest(db, "insider", date, edition);
  return json(latest ?? { comment: "", trades: [] });
}

async function latestSpecialDigest(db: D1Database, category: string, date?: string, edition?: string): Promise<Record<string, unknown> | null> {
  const values: string[] = [category];
  let sql = "SELECT json FROM digests WHERE category=?";
  if (date) {
    sql += " AND date(created_at)=date(?)";
    values.push(date);
  }
  if (edition) {
    sql += " AND edition=?";
    values.push(edition);
  }
  const row = await db.prepare(`${sql} ORDER BY created_at DESC LIMIT 1`).bind(...values).first<{ json: string }>();
  return row ? JSON.parse(row.json) as Record<string, unknown> : null;
}

export { json };

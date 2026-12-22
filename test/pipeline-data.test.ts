import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it } from "vitest";
import { getDigestResponse } from "../src/api";
import { persistAdapterResult, selectRecentItems } from "../src/db";
import type { Category, NewsItem } from "../src/types";

function database() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(readFileSync("migrations/0001_init.sql", "utf8"));
  const db = {
    prepare(sql: string) {
      let bindings: unknown[] = [];
      return {
        bind(...values: unknown[]) {
          bindings = values;
          return this;
        },
        async all() {
          return { results: sqlite.prepare(sql).all(...bindings as (string | number | null)[]) };
        },
        async run() {
          return sqlite.prepare(sql).run(...bindings as (string | number | null)[]);
        }
      };
    },
    async batch(statements: Array<{ run(): Promise<unknown> }>) {
      return Promise.all(statements.map((statement) => statement.run()));
    }
  } as unknown as D1Database;
  return { sqlite, db };
}

const databases: DatabaseSync[] = [];
afterEach(() => {
  for (const sqlite of databases.splice(0)) sqlite.close();
});

function setup() {
  const result = database();
  databases.push(result.sqlite);
  return result;
}

function item(category: Category, sourceId: string, url: string, publishedAt = new Date().toISOString()): NewsItem {
  return { category, sourceId, sourceName: sourceId, url, title: url, teaser: "", publishedAt };
}

describe("news storage", () => {
  it("migrates existing hashes and retains the same article in different categories", async () => {
    const { sqlite, db } = setup();
    sqlite.exec("INSERT INTO sources (id, name, category, type, url, etag, last_modified) VALUES ('general', 'General', 'politik-de', 'rss', 'https://example.com', 'old-etag', 'old-date'), ('economy', 'Economy', 'wirtschaft', 'rss', 'https://example.com', 'old-etag', 'old-date')");
    const url = "https://example.com/story";
    const hash = Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(url))).toString("hex");
    sqlite.prepare("INSERT INTO items (source_id, category, url_hash, url, title, published_at, fetched_at, run_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
      .run("general", "politik-de", hash, url, "Existing", new Date().toISOString(), new Date().toISOString(), "old");
    sqlite.exec(readFileSync("migrations/0003_category_item_deduplication.sql", "utf8"));
    expect(sqlite.prepare("SELECT count(*) AS count FROM sources WHERE etag IS NOT NULL OR last_modified IS NOT NULL").get()?.count).toBe(0);

    await persistAdapterResult(db, "general", "new", { items: [item("politik-de", "general", url)] });
    await persistAdapterResult(db, "economy", "new", { items: [item("wirtschaft", "economy", url)] });

    expect(sqlite.prepare("SELECT category FROM items ORDER BY category").all().map((row) => row.category))
      .toEqual(["politik-de", "wirtschaft"]);
  });

  it("includes quieter sources before a busy feed fills the summary input", async () => {
    const { sqlite, db } = setup();
    sqlite.exec("INSERT INTO sources (id, name, category, type, url) VALUES ('busy', 'Busy', 'wirtschaft', 'rss', 'https://example.com'), ('litauen', 'Litauen', 'wirtschaft', 'rss', 'https://example.com')");
    const recent = new Date().toISOString();
    const older = new Date(Date.now() - 3_600_000).toISOString();
    await persistAdapterResult(db, "busy", "run", {
      items: Array.from({ length: 20 }, (_, index) => item("wirtschaft", "busy", `https://example.com/${index}`, recent))
    });
    await persistAdapterResult(db, "litauen", "run", { items: [item("wirtschaft", "litauen", "https://example.com/litauen", older)] });

    const selected = await selectRecentItems(db, "wirtschaft", "run");
    expect(selected.slice(0, 12).some((entry) => entry.sourceId === "litauen")).toBe(true);
  });

  it("excludes articles older than 36 hours even when they were fetched in this run", async () => {
    const { sqlite, db } = setup();
    sqlite.exec("INSERT INTO sources (id, name, category, type, url) VALUES ('source', 'Source', 'welt', 'rss', 'https://example.com')");
    const stale = new Date(Date.now() - 37 * 3_600_000).toISOString();
    const recent = new Date(Date.now() - 35 * 3_600_000).toISOString();
    await persistAdapterResult(db, "source", "run", {
      items: [item("welt", "source", "https://example.com/stale", stale), item("welt", "source", "https://example.com/recent", recent)]
    });

    expect((await selectRecentItems(db, "welt", "run")).map((entry) => entry.url))
      .toEqual(["https://example.com/recent"]);
  });
});

describe("published editions", () => {
  it("keeps the previous complete run visible until the new run is complete", async () => {
    const { sqlite, db } = setup();
    sqlite.exec(`
      INSERT INTO runs (id, started_at, status) VALUES
        ('old', '2026-01-01T00:00:00Z', 'complete'),
        ('new', '2026-01-02T00:00:00Z', 'summarizing');
      INSERT INTO digests (run_id, created_at, edition, category, model, json) VALUES
        ('old', '2026-01-01T08:00:00Z', 'morgen', 'top', 'test', '{"stories":[]}'),
        ('old', '2026-01-01T08:00:00Z', 'morgen', 'basketball', 'test', '{"stories":[]}'),
        ('new', '2026-01-02T08:00:00Z', 'morgen', 'politik-de', 'test', '{"stories":[]}'),
        ('new', '2026-01-02T08:01:00Z', 'morgen', 'welt', 'test', '{"stories":[]}'),
        ('new', '2026-01-02T08:02:00Z', 'morgen', 'wirtschaft', 'test', '{"stories":[]}'),
        ('new', '2026-01-02T08:03:00Z', 'morgen', 'basketball', 'test', '{"stories":[]}'),
        ('new', '2026-01-02T08:04:00Z', 'morgen', 'positiv', 'test', '{"stories":[]}'),
        ('new', '2026-01-02T08:05:00Z', 'morgen', 'top', 'test', '{"stories":[]}');
    `);
    const before = await (await getDigestResponse(db)).json() as { runId: string; availableDates: string[] };
    expect(before.runId).toBe("old");
    expect(before.availableDates).toEqual(["2026-01-01"]);
    expect((await (await getDigestResponse(db, "2026-01-02")).json() as { runId: string | null }).runId).toBeNull();

    sqlite.exec("UPDATE runs SET status = 'complete' WHERE id = 'new'");
    const after = await (await getDigestResponse(db, "2026-01-02", "morgen")).json() as { runId: string; categories: Record<string, unknown> };
    expect(after.runId).toBe("new");
    expect(Object.keys(after.categories).sort()).toEqual(["basketball", "politik-de", "positiv", "top", "welt", "wirtschaft"]);
  });
});

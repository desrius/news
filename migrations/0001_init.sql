CREATE TABLE sources (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  type TEXT NOT NULL,
  url TEXT NOT NULL,
  etag TEXT,
  last_modified TEXT,
  last_fetch_at TEXT,
  last_status TEXT
);

CREATE TABLE items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source_id TEXT NOT NULL,
  category TEXT NOT NULL,
  url_hash TEXT NOT NULL UNIQUE,
  url TEXT NOT NULL,
  title TEXT NOT NULL,
  teaser TEXT NOT NULL DEFAULT '',
  published_at TEXT NOT NULL,
  fetched_at TEXT NOT NULL,
  run_id TEXT NOT NULL,
  FOREIGN KEY (source_id) REFERENCES sources(id)
);
CREATE INDEX items_category_published ON items(category, published_at DESC);
CREATE INDEX items_run ON items(run_id);

CREATE TABLE runs (
  id TEXT PRIMARY KEY,
  started_at TEXT NOT NULL,
  finished_at TEXT,
  status TEXT NOT NULL,
  expected_sources INTEGER NOT NULL DEFAULT 0,
  completed_sources INTEGER NOT NULL DEFAULT 0,
  log_json TEXT NOT NULL DEFAULT '[]'
);

CREATE TABLE run_sources (
  run_id TEXT NOT NULL,
  source_id TEXT NOT NULL,
  status TEXT NOT NULL,
  error TEXT,
  completed_at TEXT NOT NULL,
  PRIMARY KEY (run_id, source_id)
);

CREATE TABLE digests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  edition TEXT NOT NULL,
  category TEXT NOT NULL,
  model TEXT NOT NULL,
  json TEXT NOT NULL,
  UNIQUE(run_id, category)
);
CREATE INDEX digests_created_category ON digests(created_at DESC, category);

CREATE TABLE insider_trades (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  market TEXT NOT NULL CHECK (market IN ('US', 'DE', 'CONGRESS')),
  ticker TEXT,
  isin TEXT,
  company TEXT NOT NULL,
  person TEXT NOT NULL,
  role TEXT,
  type TEXT NOT NULL CHECK (type IN ('buy', 'sell', 'other')),
  value REAL,
  currency TEXT NOT NULL DEFAULT 'USD',
  trade_date TEXT,
  filed_date TEXT,
  url TEXT NOT NULL,
  UNIQUE(market, url, person, trade_date)
);
CREATE INDEX insider_trades_market_date ON insider_trades(market, trade_date DESC);

CREATE TABLE games (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  league TEXT NOT NULL CHECK (league IN ('NBA', 'EL')),
  external_id TEXT NOT NULL,
  game_date TEXT NOT NULL,
  home TEXT NOT NULL,
  away TEXT NOT NULL,
  home_score INTEGER,
  away_score INTEGER,
  status TEXT NOT NULL,
  UNIQUE(league, external_id)
);
CREATE INDEX games_date ON games(game_date DESC);

import { parseCsvLine, parseFeed, stripHtml } from "./parsing";
import type { Game, InsiderTrade, NewsItem, Source } from "./types";

export interface AdapterResult {
  items: NewsItem[];
  games: Game[];
  trades: InsiderTrade[];
}

function emptyResult(): AdapterResult {
  return { items: [], games: [], trades: [] };
}

function parseNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value !== "string") return undefined;
  let normalized = value.replace(/[^\d.,-]/g, "");
  const comma = normalized.lastIndexOf(",");
  const dot = normalized.lastIndexOf(".");
  if (comma >= 0 && dot >= 0) {
    if (comma > dot) normalized = normalized.replace(/\./g, "").replace(",", ".");
    else normalized = normalized.replace(/,/g, "");
  } else if (comma >= 0) {
    normalized = /,\d{3}$/.test(normalized) ? normalized.replace(/,/g, "") : normalized.replace(",", ".");
  } else if (dot >= 0 && /\.\d{3}$/.test(normalized) && value.includes("€")) {
    normalized = normalized.replace(/\./g, "");
  }
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function asObject(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" ? value as Record<string, unknown> : {};
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

export function parseEspnScores(value: unknown): Game[] {
  const data = asObject(value);
  return asArray(data.events).flatMap((eventValue) => {
    const event = asObject(eventValue);
    const competition = asObject(asArray(event.competitions)[0]);
    const competitors = asArray(competition.competitors).map(asObject);
    const home = competitors.find((team) => team.homeAway === "home");
    const away = competitors.find((team) => team.homeAway === "away");
    if (!home || !away) return [];
    const homeTeam = asObject(home.team);
    const awayTeam = asObject(away.team);
    const status = asObject(asObject(competition.status).type);
    return [{
      league: "NBA" as const,
      externalId: String(event.id ?? ""),
      gameDate: String(event.date ?? new Date().toISOString()),
      home: String(homeTeam.displayName ?? "Unbekannt"),
      away: String(awayTeam.displayName ?? "Unbekannt"),
      homeScore: parseNumber(home.score),
      awayScore: parseNumber(away.score),
      status: String(status.shortDetail ?? status.description ?? "Unbekannt")
    }];
  }).filter((game) => game.externalId);
}

export function parseEuroleagueScores(value: unknown): Game[] {
  const data = asObject(value);
  const games = asArray(data.games).length ? asArray(data.games) : asArray(data.data);
  return games.flatMap((gameValue) => {
    const game = asObject(gameValue);
    const date = String(game.date ?? game.gameDate ?? "");
    if (!date) return [];
    const home = asObject(game.home ?? game.homeTeam);
    const away = asObject(game.away ?? game.awayTeam);
    return [{
      league: "EL" as const,
      externalId: String(game.gameId ?? game.id ?? `${date}-${home.name}-${away.name}`),
      gameDate: new Date(date).toISOString(),
      home: String(home.name ?? home.teamName ?? "Unbekannt"),
      away: String(away.name ?? away.teamName ?? "Unbekannt"),
      homeScore: parseNumber(game.homeScore ?? home.score),
      awayScore: parseNumber(game.awayScore ?? away.score),
      status: String(game.status ?? game.gameStatus ?? "Unbekannt")
    }];
  });
}

export function parseOpenInsider(html: string): InsiderTrade[] {
  const rows = html.match(/<tr\b[\s\S]*?<\/tr>/gi) ?? [];
  return rows.flatMap((row) => {
    const cells = [...row.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map((match) => stripHtml(match[1]));
    if (cells.length < 12) return [];
    const ticker = cells[3]?.split(/\s/)[0];
    const person = cells[5] ?? "";
    const purchaseType = cells[8]?.toLowerCase();
    const link = row.match(/href=["']([^"']+)["']/i)?.[1];
    if (!ticker || !person || !link) return [];
    return [{
      market: "US" as const,
      ticker,
      company: cells[4] ?? ticker,
      person,
      role: cells[6],
      type: purchaseType.includes("sell") ? "sell" as const : "buy" as const,
      value: parseNumber(cells[12] ?? cells[11]),
      currency: "USD",
      tradeDate: parseAmericanDate(cells[2]),
      filedDate: parseAmericanDate(cells[1]),
      url: link.startsWith("http") ? link : `http://openinsider.com${link}`
    }];
  });
}

export function parseBafin(text: string): InsiderTrade[] {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter(Boolean);
  if (lines.length < 2) return [];
  const headers = parseCsvLine(lines[0]).map((header) => header.toLowerCase());
  return lines.slice(1, 101).flatMap((line) => {
    const values = parseCsvLine(line);
    const get = (...terms: string[]) => {
      const index = headers.findIndex((header) => terms.some((term) => header.includes(term)));
      return index >= 0 ? values[index] ?? "" : "";
    };
    const company = get("emittent");
    const person = get("meldepflichtige", "person");
    if (!company || !person) return [];
    const deal = get("art des", "geschäft");
    return [{
      market: "DE" as const,
      isin: get("isin"),
      company,
      person,
      role: get("funktion", "position"),
      type: /verkauf|veräußer|sell/i.test(deal) ? "sell" as const : "buy" as const,
      value: parseNumber(get("volumen", "gesamt")),
      currency: get("währung") || "EUR",
      tradeDate: parseGermanDate(get("geschäftsdatum", "datum")),
      filedDate: parseGermanDate(get("melde", "veröffentlich")),
      url: "https://portal.mvp.bafin.de/"
    }];
  });
}

export function parseCongress(value: unknown): InsiderTrade[] {
  const data = asObject(value);
  const rows = Array.isArray(value) ? value : asArray(data.trades).concat(asArray(data.data));
  return rows.flatMap((rowValue) => {
    const row = asObject(rowValue);
    const person = String(row.politician ?? row.person ?? row.representative ?? row.name ?? "");
    const company = String(row.asset_description ?? row.company ?? row.asset ?? "");
    const action = String(row.type ?? row.transaction_type ?? row.action ?? "");
    if (!person || !company) return [];
    return [{
      market: "CONGRESS" as const,
      ticker: String(row.ticker ?? row.symbol ?? ""),
      company,
      person,
      role: String(row.chamber ?? row.role ?? ""),
      type: /sale|sell|veräußer|verkauf/i.test(action) ? "sell" as const : /purchase|buy|kauf/i.test(action) ? "buy" as const : "other" as const,
      value: parseNumber(row.amount ?? row.value),
      currency: "USD",
      tradeDate: String(row.transaction_date ?? row.trade_date ?? ""),
      filedDate: String(row.disclosure_date ?? row.filed_date ?? ""),
      url: String(row.url ?? row.link ?? "https://congressinvests.com/")
    }];
  });
}

function parseAmericanDate(value?: string): string | undefined {
  if (!value) return undefined;
  const parsed = new Date(value);
  return Number.isNaN(parsed.valueOf()) ? undefined : parsed.toISOString().slice(0, 10);
}

function parseGermanDate(value?: string): string | undefined {
  const match = value?.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  return match ? `${match[3]}-${match[2].padStart(2, "0")}-${match[1].padStart(2, "0")}` : undefined;
}

export async function parseSource(source: Source, text: string): Promise<AdapterResult> {
  const result = emptyResult();
  if (source.type === "rss" || source.type === "atom") {
    if (source.category !== "insider") {
      result.items = parseFeed(text, source.id, source.name, source.category as NewsItem["category"]);
    } else if (source.adapter === "sec") {
      const filings = parseFeed(text, source.id, source.name, "wirtschaft").slice(0, 25);
      result.trades = filings.map((item) => ({
        market: "US",
        company: item.title.split("-").slice(-1)[0]?.trim() || item.title,
        person: item.title.split("-")[0]?.trim() || "SEC filing",
        type: "other",
        currency: "USD",
        filedDate: item.publishedAt.slice(0, 10),
        url: item.url
      }));
    }
  } else if (source.adapter === "espn") {
    result.games = parseEspnScores(JSON.parse(text));
  } else if (source.adapter === "euroleague") {
    result.games = parseEuroleagueScores(JSON.parse(text));
  } else if (source.adapter === "openinsider") {
    result.trades = parseOpenInsider(text);
  } else if (source.adapter === "bafin") {
    result.trades = parseBafin(text);
  } else if (source.adapter === "congress") {
    result.trades = parseCongress(JSON.parse(text));
  }
  return result;
}

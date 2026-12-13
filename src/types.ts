export type Category = "politik-de" | "welt" | "wirtschaft" | "basketball";
export type SourceType = "rss" | "atom" | "json" | "html" | "csv";

export interface Source {
  id: string;
  name: string;
  category: Category | "insider" | "scores";
  type: SourceType;
  url: string;
  maxItems?: number;
  adapter?: "espn" | "euroleague" | "openinsider" | "bafin" | "congress" | "sec";
}

export interface NewsItem {
  sourceId: string;
  sourceName: string;
  category: Category;
  title: string;
  teaser: string;
  url: string;
  publishedAt: string;
}

export interface StorySource {
  name: string;
  url: string;
}

export interface Story {
  titel: string;
  zusammenfassung: string;
  warum_wichtig: string;
  wichtigkeit: number;
  ist_meinung: boolean;
  quellen: StorySource[];
}

export interface Digest {
  stories: Story[];
}

export interface InsiderTrade {
  market: "US" | "DE" | "CONGRESS";
  ticker?: string;
  isin?: string;
  company: string;
  person: string;
  role?: string;
  type: "buy" | "sell" | "other";
  value?: number;
  currency: string;
  tradeDate?: string;
  filedDate?: string;
  url: string;
}

export interface Game {
  league: "NBA" | "EL";
  externalId: string;
  gameDate: string;
  home: string;
  away: string;
  homeScore?: number;
  awayScore?: number;
  status: string;
}

export type FetchMessage = { kind: "fetch"; runId: string; sourceId: string };
export type SummaryMessage =
  | { kind: "summarize"; runId: string; category: Category }
  | { kind: "finalize"; runId: string; attempt?: number }
  | { kind: "supplement"; runId: string; target: "insider" | "scores" }
  | { kind: "complete"; runId: string; attempt?: number };

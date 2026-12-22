export type Category = "politik-de" | "welt" | "wirtschaft" | "basketball" | "positiv";
export type SourceType = "rss" | "atom";

export interface Source {
  id: string;
  name: string;
  category: Category;
  type: SourceType;
  url: string;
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

export type FetchMessage = { kind: "fetch"; runId: string; sourceId: string };
export type SummaryMessage =
  | { kind: "summarize"; runId: string; category: Category }
  | { kind: "finalize"; runId: string; attempt?: number };

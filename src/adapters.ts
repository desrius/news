import { parseFeed } from "./parsing";
import type { NewsItem, Source } from "./types";

export interface AdapterResult {
  items: NewsItem[];
}

function emptyResult(): AdapterResult {
  return { items: [] };
}

export async function parseSource(source: Source, text: string): Promise<AdapterResult> {
  const result = emptyResult();
  result.items = parseFeed(text, source.id, source.name, source.category);
  return result;
}

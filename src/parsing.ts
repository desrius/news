import type { Category, NewsItem } from "./types";

const HTML_ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " "
};

export function stripHtml(value: string): string {
  let decoded = value;
  for (let pass = 0; pass < 2; pass++) {
    const next = decodeEntities(decoded);
    if (next === decoded) break;
    decoded = next;
  }
  return decoded
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function decodeEntities(value: string): string {
  return value.replace(/&(#\d+|#x[\da-f]+|\w+);/gi, (match, entity) => {
    if (entity.startsWith("#x")) return String.fromCodePoint(Number.parseInt(entity.slice(2), 16));
    if (entity.startsWith("#")) return String.fromCodePoint(Number.parseInt(entity.slice(1), 10));
    return HTML_ENTITIES[entity.toLowerCase()] ?? match;
  });
}

function tagText(block: string, name: string): string {
  const match = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i"));
  return match ? stripHtml(match[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")) : "";
}

export function parseFeed(xml: string, sourceId: string, sourceName: string, category: Category, now = new Date()): NewsItem[] {
  const entryPattern = /<(item|entry)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/gi;
  const result: NewsItem[] = [];
  let match: RegExpExecArray | null;
  while ((match = entryPattern.exec(xml))) {
    const entry = match[2];
    const linkMatch = entry.match(/<link(?:\s[^>]*)?href=["']([^"']+)["'][^>]*\/?>/i) ??
      entry.match(/<link(?:\s[^>]*)?>([\s\S]*?)<\/link>/i);
    const url = decodeEntities(linkMatch?.[1]?.trim() ?? "");
    const title = tagText(entry, "title");
    if (!url || !title) continue;
    const publishedRaw = tagText(entry, "pubDate") || tagText(entry, "published") || tagText(entry, "updated");
    const parsedDate = new Date(publishedRaw);
    result.push({
      sourceId,
      sourceName,
      category,
      title,
      teaser: (tagText(entry, "description") || tagText(entry, "summary") || tagText(entry, "content:encoded")).slice(0, 300),
      url,
      publishedAt: Number.isNaN(parsedDate.valueOf()) ? now.toISOString() : parsedDate.toISOString()
    });
  }
  return result;
}

export function normalizeTitle(value: string): string {
  return value.toLocaleLowerCase("de-DE")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\b(das|der|die|den|dem|des|ein|eine|einer|und|mit|von|für|im|in|am|an|zu|on|the|a|an)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function titleSimilarity(left: string, right: string): number {
  const a = new Set(normalizeTitle(left).split(" ").filter((word) => word.length > 2));
  const b = new Set(normalizeTitle(right).split(" ").filter((word) => word.length > 2));
  if (!a.size || !b.size) return 0;
  let intersection = 0;
  for (const word of a) if (b.has(word)) intersection++;
  return intersection / Math.min(a.size, b.size);
}

export function clusterItems(items: NewsItem[]): NewsItem[][] {
  const clusters: NewsItem[][] = [];
  for (const item of items) {
    const cluster = clusters.find((group) => titleSimilarity(item.title, group[0].title) >= 0.6);
    if (cluster) cluster.push(item);
    else clusters.push([item]);
  }
  return clusters;
}

export function parseCsvLine(line: string): string[] {
  const values: string[] = [];
  let current = "";
  let quoted = false;
  for (let index = 0; index < line.length; index++) {
    const char = line[index];
    if (char === '"' && quoted && line[index + 1] === '"') {
      current += '"';
      index++;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (char === ";" && !quoted) {
      values.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }
  values.push(current.trim());
  return values;
}

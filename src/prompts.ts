import type { Category, NewsItem } from "./types";
import { clusterItems } from "./parsing";

export const SUMMARY_SCHEMA_DESCRIPTION = `{
  "stories": [{
    "titel": "string",
    "zusammenfassung": "2 bis 4 kurze Sätze",
    "warum_wichtig": "string",
    "wichtigkeit": 1,
    "ist_meinung": false,
    "quellen": [{"name": "string", "url": "https://..."}]
  }]
}`;

const CATEGORY_NAMES: Record<Category, string> = {
  "politik-de": "Politik in Deutschland",
  welt: "Welt",
  wirtschaft: "Wirtschaft und Märkte",
  basketball: "Basketball"
};

export function summaryPrompt(category: Category, items: NewsItem[]): string {
  const grouped = clusterItems(items).slice(0, 12).map((group) => {
    const lead = group[0];
    return {
      titel: lead.title,
      veroeffentlicht: lead.publishedAt,
      teaser: lead.teaser,
      quellen: group.map((item) => ({ name: item.sourceName, url: item.url, titel: item.title }))
    };
  });
  return [
    `Kategorie: ${CATEGORY_NAMES[category]}.`,
    "Fasse die gelieferten Meldungen zu maximal sieben Themen zusammen.",
    "Sortiere nach Relevanz für einen Leser in Deutschland, der Politik, Wirtschaft, Basketball und Börse verfolgt.",
    "Erfinde keine Fakten, Datumsangaben oder Links. Nutze nur URLs und Aussagen aus den Eingabedaten.",
    "Markiere Kommentare und stark meinungsgeprägte Beiträge mit ist_meinung=true.",
    "Bewerte die Wichtigkeit als Ganzzahl von 1 bis 5 und begründe sie kurz.",
    "Schreibe auf Deutsch in kurzen, klaren Sätzen. Fachbegriffe kurz erklären.",
    `Antworte ausschließlich als JSON nach diesem Schema: ${SUMMARY_SCHEMA_DESCRIPTION}`,
    `Meldungen: ${JSON.stringify(grouped)}`
  ].join("\n");
}

export function overviewPrompt(categoryPayloads: Array<{ category: Category; stories: unknown[] }>): string {
  return [
    "Erstelle aus den bereits geprüften Kategorien einen Top-Überblick mit höchstens fünf Themen.",
    "Nutze nur die gelieferten Zusammenfassungen und Quellen. Erfinde nichts und verdopple dieselbe Meldung nicht.",
    "Schreibe auf Deutsch in kurzen, klaren Sätzen und priorisiere nach Relevanz für Deutschland.",
    `Antworte ausschließlich als JSON nach diesem Schema: ${SUMMARY_SCHEMA_DESCRIPTION}`,
    `Zusammenfassungen: ${JSON.stringify(categoryPayloads)}`
  ].join("\n");
}

export function commentPrompt(kind: "insider" | "basketball", data: unknown): string {
  return [
    kind === "insider"
      ? "Analysiere diese Insider-Transaktionen in drei bis fünf knappen neutralen Sätzen auf Deutsch. Beschreibe nur sichtbare Muster; gib keine Anlageberatung."
      : "Schreibe einen kurzen neutralen Basketball-Rückblick in drei bis fünf Sätzen auf Deutsch, nur auf Basis der Ergebnisse.",
    "Erfinde nichts und nenne Unsicherheiten.",
    `Daten: ${JSON.stringify(data)}`
  ].join("\n");
}

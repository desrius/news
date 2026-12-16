import { createAuthClient } from "@desrius/auth-client";
import { AppShell } from "@desrius/app-shell";
import React from "react";
import { createRoot } from "react-dom/client";
import "@desrius/design-tokens/styles.css";
import "@desrius/app-shell/styles.css";

const state = { tab: "top", digest: null, scores: null, insider: null, market: "US" };
const authUrl = location.hostname === "localhost" || location.hostname === "127.0.0.1"
  ? "http://localhost:8788"
  : "https://auth.imantas.de";
const auth = createAuthClient(authUrl);
const content = document.querySelector("#content");
const datePicker = document.querySelector("#date-picker");
const editionPicker = document.querySelector("#edition-picker");

document.querySelector("#tabs").addEventListener("click", (event) => {
  const button = event.target.closest("[data-tab]");
  if (!button) return;
  state.tab = button.dataset.tab;
  document.querySelectorAll(".tab").forEach((tab) => tab.classList.toggle("active", tab === button));
  render();
});

datePicker.addEventListener("change", loadDigest);
editionPicker.addEventListener("change", loadDigest);
document.querySelector("#latest-button").addEventListener("click", () => {
  datePicker.value = "";
  editionPicker.value = "";
  loadDigest();
});

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

async function fetchJson(url) {
  const response = await auth.authenticatedFetch(url, { headers: { Accept: "application/json" } });
  if (response.status === 401) {
    location.assign(auth.loginUrl());
    return new Promise(() => {});
  }
  if (!response.ok) throw new Error(`Anfrage fehlgeschlagen (${response.status})`);
  return response.json();
}

async function loadDigest() {
  content.replaceChildren(element("div", "state-card", "Inhalte werden geladen…"));
  try {
    const query = editionPicker.value ? `?edition=${encodeURIComponent(editionPicker.value)}` : "";
    const path = datePicker.value ? `/api/digest/${datePicker.value}${query}` : "/api/digest/latest";
    state.digest = await fetchJson(path);
    state.scores = null;
    state.insider = null;
    if (!datePicker.value && state.digest.updatedAt) datePicker.value = state.digest.updatedAt.slice(0, 10);
    const stamp = state.digest.updatedAt ? new Intl.DateTimeFormat("de-DE", { dateStyle: "full", timeStyle: "short" }).format(new Date(state.digest.updatedAt)) : "noch keine Ausgabe";
    document.querySelector("#updated-at").textContent = `Zuletzt aktualisiert: ${stamp}`;
    datePicker.max = new Date().toISOString().slice(0, 10);
    render();
  } catch (error) {
    showError(error);
  }
}

async function loadSpecialData(kind) {
  if (state[kind]) return;
  const query = new URLSearchParams();
  if (datePicker.value) query.set("date", datePicker.value);
  if (editionPicker.value) query.set("edition", editionPicker.value);
  state[kind] = await fetchJson(`/api/${kind === "insider" ? "insider" : "scores"}?${query}`);
}

async function render() {
  content.replaceChildren();
  if (!state.digest) return;
  if (state.tab === "scores" || state.tab === "insider") {
    content.replaceChildren(element("div", "state-card", "Daten werden geladen…"));
    try {
      await loadSpecialData(state.tab);
      if (state.tab === "scores") renderScores();
      else renderInsider();
    } catch (error) {
      showError(error);
    }
    return;
  }
  renderStories(state.digest.categories?.[state.tab]?.stories ?? []);
}

function renderStories(stories) {
  content.replaceChildren();
  if (!stories.length) {
    content.append(element("div", "state-card", "Für diese Kategorie sind keine Meldungen vorhanden."));
    return;
  }
  const list = element("div", "story-list");
  for (const story of stories) {
    const card = element("article", "story");
    if (story.ist_meinung) card.append(element("span", "badge", "Meinungsbeitrag"));
    const head = element("div", "story-head");
    head.append(element("h2", "", story.titel));
    head.append(element("span", "importance", `${"●".repeat(story.wichtigkeit)}${"○".repeat(5 - story.wichtigkeit)}`));
    card.append(head, element("p", "summary", story.zusammenfassung));
    const why = element("p", "why");
    why.append(element("strong", "", "Warum wichtig: "), document.createTextNode(story.warum_wichtig));
    card.append(why);
    const sources = element("div", "sources");
    for (const source of story.quellen) {
      const link = element("a", "", source.name);
      const safeUrl = new URL(source.url, location.origin);
      if (!["http:", "https:"].includes(safeUrl.protocol)) continue;
      link.href = safeUrl.href;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      sources.append(link);
    }
    card.append(sources);
    list.append(card);
  }
  content.append(list);
}

function renderScores() {
  content.replaceChildren(element("div", "comment", state.scores.comment ?? ""));
  const table = makeTable(["Liga", "Datum", "Begegnung", "Ergebnis", "Status"], (state.scores.games ?? []).map((game) => [
    game.league, formatDate(game.gameDate), `${game.home} – ${game.away}`,
    game.homeScore == null ? "–" : `${game.homeScore} : ${game.awayScore}`, game.status
  ]));
  content.append(table);
}

function renderInsider() {
  const segment = element("div", "segment");
  for (const market of ["US", "DE", "CONGRESS"]) {
    const button = element("button", state.market === market ? "active" : "", market === "CONGRESS" ? "Kongress" : market);
    button.addEventListener("click", () => { state.market = market; renderInsider(); });
    segment.append(button);
  }
  content.replaceChildren(element("div", "comment", state.insider.comment ?? ""), segment);
  const rows = (state.insider.trades ?? []).filter((trade) => trade.market === state.market).map((trade) => {
    const source = document.createElement("a");
    source.textContent = "Meldung";
    source.href = trade.url;
    source.target = "_blank";
    source.rel = "noopener noreferrer";
    return [trade.company, trade.person, trade.role || "–", trade.type === "buy" ? "Kauf" : trade.type === "sell" ? "Verkauf" : "Sonstiges", formatValue(trade.value, trade.currency), formatDate(trade.tradeDate || trade.filedDate), source];
  });
  content.append(makeTable(["Unternehmen", "Person", "Funktion", "Art", "Wert", "Datum", "Quelle"], rows));
}

function makeTable(headers, rows) {
  if (!rows.length) {
    const wrap = element("div", "state-card", "Für diesen Zeitraum sind keine Einträge vorhanden.");
    return wrap;
  }
  const wrap = element("div", "table-wrap");
  const table = element("table");
  const head = element("thead");
  const headRow = element("tr");
  headers.forEach((header) => headRow.append(element("th", "", header)));
  head.append(headRow);
  const body = element("tbody");
  for (const values of rows) {
    const row = element("tr");
    values.forEach((value) => {
      const cell = element("td");
      if (value instanceof Node) cell.append(value);
      else cell.textContent = value ?? "–";
      row.append(cell);
    });
    body.append(row);
  }
  table.append(head, body);
  wrap.append(table);
  return wrap;
}

function formatDate(value) {
  if (!value) return "–";
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? value : new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" }).format(date);
}

function formatValue(value, currency) {
  return value == null ? "nicht angegeben" : new Intl.NumberFormat("de-DE", { style: "currency", currency: currency || "USD", maximumFractionDigits: 0 }).format(value);
}

function showError(error) {
  content.replaceChildren(element("div", "state-card", error instanceof Error ? error.message : "Unbekannter Fehler"));
}

async function initialize() {
  try {
    const session = await auth.session();
    if (!session) {
      location.assign(auth.loginUrl());
      return;
    }
    renderAppShell(session.user);
    await loadDigest();
  } catch (error) {
    showError(error);
  }
}

function renderAppShell(user) {
  const root = createRoot(document.querySelector("#app-shell"));
  const signOutButton = React.createElement(
    "button",
    {
      className: "imantas-sign-out",
      type: "button",
      onClick: async () => {
        await auth.signOut();
        location.assign(auth.loginUrl());
      }
    },
    "Abmelden"
  );
  function NewsShell() {
    const contentHost = React.useRef(null);
    React.useLayoutEffect(() => {
      const content = document.querySelector("#news-content");
      if (content) contentHost.current.append(content);
    }, []);
    return React.createElement(AppShell, {
      appId: "news",
      appName: "Briefing",
      accountName: user.name,
      accountAction: signOutButton
    }, React.createElement("div", { ref: contentHost }));
  }
  root.render(React.createElement(NewsShell));
}

void initialize();

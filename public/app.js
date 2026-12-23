import { createAuthClient } from "@desrius/auth-client";
import { AppShell } from "@desrius/app-shell";
import React from "react";
import { createRoot } from "react-dom/client";
import "@desrius/design-tokens/styles.css";
import "@desrius/app-shell/styles.css";

const state = { tab: "top", digest: null };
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
  if (text !== undefined) node.textContent = plainText(text);
  return node;
}

function plainText(value) {
  let decoded = String(value ?? "");
  const decoder = document.createElement("textarea");
  for (let pass = 0; pass < 2; pass++) {
    decoder.innerHTML = decoded;
    const next = decoder.value;
    if (next === decoded) break;
    decoded = next;
  }
  const documentFragment = new DOMParser().parseFromString(decoded, "text/html");
  documentFragment.querySelectorAll("script, style").forEach((node) => node.remove());
  return (documentFragment.body.textContent ?? "").replace(/\s+/g, " ").trim();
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
    if (!datePicker.value && state.digest.updatedAt) datePicker.value = state.digest.updatedAt.slice(0, 10);
    const stamp = state.digest.updatedAt ? new Intl.DateTimeFormat("de-DE", { dateStyle: "full", timeStyle: "short" }).format(new Date(state.digest.updatedAt)) : "noch keine Ausgabe";
    document.querySelector("#updated-at").textContent = `Zuletzt aktualisiert: ${stamp}`;
    datePicker.max = new Date().toISOString().slice(0, 10);
    render();
  } catch (error) {
    showError(error);
  }
}

async function render() {
  content.replaceChildren();
  if (!state.digest) return;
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
    why.append(element("strong", "", "Warum wichtig: "), document.createTextNode(plainText(story.warum_wichtig)));
    card.append(why);
    const sources = element("div", "sources");
    for (const source of story.quellen) {
      const link = element("a", "", plainText(source.name));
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

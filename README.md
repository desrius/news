# Mein Briefing

Privates, deutschsprachiges Nachrichtenbriefing auf Cloudflare Workers. Der Worker sammelt
RSS-Daten, speichert nur kurze Metadaten in D1 und lässt
Groq daraus quellengebundene Zusammenfassungen erstellen. Die Oberfläche ist ohne
externes Tracking oder externe Schriftarten mobilfähig.

## Lokale Entwicklung

1. Node.js 22 oder neuer installieren.
2. GitHub Token mit `read:packages` setzen und `pnpm install` ausführen:

   ```bash
   export NODE_AUTH_TOKEN=github_personal_access_token
   pnpm install
   ```
3. In `.dev.vars` lokale Geheimnisse setzen:

   ```text
   GROQ_API_KEY=...
   RUN_TOKEN=...
   CONTACT_EMAIL=you@example.com
   PUBLIC_ORIGIN=http://localhost:8787
   AUTH_URL=http://localhost:8788
   ```

4. `pnpm exec wrangler d1 migrations apply news --local`
5. `pnpm test` und `pnpm build`
6. `pnpm dev`

Der Browser meldet sich über `https://auth.imantas.de` an. Die Briefing-API akzeptiert nur kurzlebige
JWTs dieser Instanz; `RUN_TOKEN` bleibt ausschließlich für den automatisierten Ingest-Zugriff
zuständig.

Die lokale D1-Datenbank ist leer. Mit einem gültigen `RUN_TOKEN` kann ein Lauf über
`POST /api/run` ausgelöst werden. Cloudflare Queues werden lokal simuliert.

## Cloudflare-Einrichtung

1. Bei Cloudflare anmelden und die D1-Datenbank sowie vier Queues anlegen:

   ```sh
   pnpm exec wrangler d1 create news
   pnpm exec wrangler queues create fetch
   pnpm exec wrangler queues create summarize
   pnpm exec wrangler queues create fetch-dlq
   pnpm exec wrangler queues create summarize-dlq
   ```

2. Die ausgegebene D1-ID, Domain, Kontaktadresse und den korrekten Worker-Namen in
   [wrangler.jsonc](./wrangler.jsonc) eintragen. Der Kontakt wird als SEC-konformer
   User-Agent verwendet.
3. Worker-Geheimnisse setzen:

   ```sh
   pnpm exec wrangler secret put GROQ_API_KEY
   pnpm exec wrangler secret put RUN_TOKEN
   ```

4. Migration anwenden und deployen:

   ```sh
   pnpm exec wrangler d1 migrations apply news --remote
   pnpm deploy
   ```

5. In Cloudflare eine benutzerdefinierte Domain für den Worker einrichten. Benutzerzugriff wird
   durch den zentralen IMANTAS-Auth-Dienst geschützt; eine zusätzliche Access-Anwendung ist nicht
   erforderlich.
6. Einen manuellen Lauf testen:

   ```sh
   curl -X POST -H "Authorization: Bearer $RUN_TOKEN" https://briefing.example.com/api/run
   ```

Die Cron-Ausdrücke in `wrangler.jsonc` laufen um 05:00 und 17:00 UTC
(entspricht 06:00/18:00 in Berlin während der Winterzeit; in der Sommerzeit ist es
eine Stunde später). Cloudflare Cron Trigger kennt keine Zeitzonen; die Zeiten bei
Bedarf saisonal anpassen.

## Betrieb

- Fetches laufen einzeln über die `fetch`-Queue. Fehler bleiben auf die jeweilige Quelle
  begrenzt und werden mit Status im `sources`-Datensatz erfasst.
- Die Oberfläche zeigt die letzte vollständig abgeschlossene Ausgabe; während eines neuen
  Laufs bleibt die vorherige Ausgabe sichtbar. Positive Nachrichten haben eine eigene
  Kategorie; Wirtschaft umfasst zusätzliche Quellen für Europa, Deutschland und Litauen.
- Kategorie-Zusammenfassungen werden um 65 Sekunden versetzt, um das Groq-Limit von
  8.000 Tokens pro Minute einzuhalten.
- Bei 429 wird der vom Anbieter gelieferte Retry-Wert beachtet. Nach dem 120B-Modell
  folgen `gpt-oss-20b` und Workers AI.
- `runs` und `digests` bilden ein Betriebs- und Ausgabeprotokoll. Tabellen können mit
  `wrangler d1 execute news --remote --command "SELECT * FROM runs..."` geprüft werden.
- Volltexte werden bewusst nicht gespeichert. Die Anwendung speichert Titel, kurze
  Teaser und selbst erzeugte Zusammenfassungen sowie Quelllinks.
- Nach Updates vor dem Deploy die ausstehenden D1-Migrationen anwenden. Neue Quellen und
  Kategorien erscheinen nach dem nächsten erfolgreichen Lauf.

## Plan B: GitHub Actions

Falls die 10-ms-CPU-Grenze eines Workers nicht ausreicht, können die reinen Fetch-,
Parser- und AI-Module in ein Node-basiertes Scheduled-Workflow übernommen werden.
Das Workflow sollte ausschließlich Briefings an einem neuen, mit `RUN_TOKEN`
geschützten Ingest-Endpunkt posten. Das Dashboard und D1 bleiben auf Cloudflare.

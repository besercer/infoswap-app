# ADR-011: Der Service Worker cached keine gerenderten Seiten
**Status:** Accepted
**Date:** 2026-08-09

## Context

`public/sw.js` hatte `/` sowohl im Precache (`APP_SHELL`) als auch in der Runtime-Cache-Bedingung. `/` wird pro Nutzer serverseitig gerendert — der Cache enthielt damit das eingeloggte HTML.

Im Browser gegen einen Produktions-Build nachgewiesen, über `caches.match("/")`:

```
'/' present in cache   : true
rootContainsDisplayName: true      // "Administrator"
rootContainsAdminLink  : true      // href="/admin"
```

Der Cache wurde beim Abmelden **nie** geleert. Auf einem geteilten Gerät konnte der Offline-Fallback also die Shell des vorherigen Nutzers zeigen, samt Anzeigename und Admin-Link — lange nachdem dessen Session-Cookie weg war. Ein Cache-Storage-Eintrag überlebt das Cookie.

## Decision

**Der Service Worker cached ausschließlich Build-Artefakte und zwei öffentliche Seiten.**

- `APP_SHELL` = `["/login", "/offline"]`. `/` ist raus. Beide verbleibenden Seiten sehen für jeden gleich aus.
- Runtime-Cache nur für `\.(js|css|png|svg|ico|webmanifest|woff2?)$` und nur bei `response.type === "basic"`.
- **Navigationen werden nie gecached.** Der `fetch`-Handler behandelt sie getrennt: direkt ans Netz, bei Fehlschlag `/offline`.
- Alles andere lässt der Worker durch, ohne `respondWith` — er soll nicht in Antworten hängen, die er ohnehin nie speichern würde.
- `CACHE_NAME` auf `infoswap-v2` gezogen, damit der `activate`-Handler den v1-Cache bei bereits installierten Clients wegräumt. Ohne das behielte jeder existierende Browser sein gecachtes `/` unbegrenzt.

**Abmelden leert den Cache.** `clearAppCaches()` löscht seitenseitig und schickt zusätzlich `CLEAR_CACHES` an den Worker; aufgerufen vor jedem `signOut()` (Header-Button, Passwortwechsel, Account-Löschung). Fehler dabei werden geloggt, blockieren das Abmelden aber nicht — einen Cache nicht zu leeren ist schlecht, nicht abmelden zu können ist schlimmer.

### Nebenbefund: `/sw.js` war gar nicht öffentlich

Beim Nachmessen fiel eine Konsolen-Warnung auf: „The script resource is behind a redirect, which is disallowed." Ursache war nicht der Cache, sondern die Middleware: `/sw.js` stand in keiner Ausnahmeliste, fiel also in die Auth-Prüfung und wurde für nicht angemeldete Anfragen mit **307 auf `/login`** beantwortet.

Folgen: ein ausgeloggter Besucher konnte den Service Worker überhaupt nicht registrieren — die PWA soll sich aber gerade *vor* dem Anmelden installieren lassen, dafür existiert die Offline-Shell. Und nach Ablauf einer Session lief der periodische Update-Fetch des Browsers in denselben Redirect. `/sw.js`, `/robots.txt` und `/sitemap.xml` sind jetzt als öffentliche Assets geführt. Danach: 0 Meldungen.

## Consequences

- **Kein Offline-Zugriff auf die Einträge-Liste.** Gab es faktisch vorher auch nicht: gecached war eine eingefrorene HTML-Shell, die Daten selbst kamen immer über `/api/*`, das der Worker nie cached. Offline zeigt Infoswap jetzt ehrlich `/offline` statt einer veralteten Shell mit möglicherweise fremdem Namen.
- Alle installierten Clients laden ihren Cache einmalig neu (v1 → v2).
- Verifiziert mit demselben `caches.match("/")`-Probe wie der Nachweis: `rootCached: false`, `rootContainsDisplayName: null`, gecachte Seiten nur noch `/login` und `/offline`, nach dem Abmelden **null** Cache-Einträge.

## Alternatives considered

- **`/` weiter cachen, aber beim Abmelden löschen.** Deckt das Abmelden ab, nicht aber einen abgelaufenen Cookie, einen Browser-Absturz oder schlicht „Tab zu, Gerät weitergereicht". Der Cache dürfte die Daten dann gar nicht erst enthalten.
- **Pro Nutzer getrennte Cache-Namen.** Schiebt das Problem nur weiter: die Daten lägen weiterhin auf der Platte, nur unter anderem Schlüssel.

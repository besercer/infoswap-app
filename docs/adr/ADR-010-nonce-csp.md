# ADR-010: Nonce-basierte CSP statt `script-src 'unsafe-inline'`
**Status:** Accepted
**Date:** 2026-08-09

## Context

`src/middleware.ts` setzte in Produktion:

```
script-src 'self' 'unsafe-inline'
```

mit einem TODO daneben. `'unsafe-inline'` erlaubt jedes `<script>` im Dokument — also genau das, was ein XSS-Angriff einschleusen würde. Die Direktive war damit gegen ihren Hauptzweck wirkungslos.

Zusätzlich fehlten `object-src 'none'` (fällt in älteren Engines **nicht** auf `default-src` zurück) und eine `Permissions-Policy`. Und zwei Zweige der Middleware kehrten **komplett ohne** Security-Header zurück: der Static-Asset-Pfad und die 403-Antwort für Nicht-Admins.

## Decision

**Pro Request ein Nonce, `script-src 'self' 'nonce-…' 'strict-dynamic'`, kein `'unsafe-inline'` mehr.**

Das Nonce muss auf den **Request**-Headern landen (`x-nonce` plus `Content-Security-Policy` via `NextResponse.next({ request: { headers } })`) — nur dann stempelt Next.js es auf seine eigenen Bootstrap-Scripts. `'strict-dynamic'` erlaubt diesen signierten Scripts, ihre Chunks nachzuladen.

Erzeugt wird das Nonce mit `crypto.getRandomValues` + `btoa`, nicht mit `Buffer`: die Middleware läuft in der Edge-Runtime.

### `export const dynamic = "force-dynamic"` im Root-Layout — nicht optional

Ein vorgerendertes Shell wird zur Build-Zeit gebacken und kann kein Request-Nonce tragen. Das ist keine Theorie, sondern gemessen: nach dem ersten Anlauf lieferte ein Produktions-Build `/login` als statische Seite mit **18 Script-Tags ohne Nonce** gegen eine Policy, die Inline-Scripts verbietet — der Browser hätte jedes davon blockiert und die Anmeldeseite wäre in Produktion **komplett funktionslos** gewesen. Im Dev-Modus fiel das nicht auf, weil dort `'unsafe-eval'` gesetzt ist und die Seiten ohnehin dynamisch gerendert werden.

Mit `force-dynamic` sind alle Routen `ƒ`; erneut gemessen: 15 Script-Tags, **kein einziges ohne Nonce**, keine `x-nextjs-prerender`-Header mehr.

Der Preis: keine Static Optimization mehr. Betroffen sind Anmeldung, Registrierung, die beiden Rechtstexte, die Offline-Seite und `/share`. Kein CDN, ein Container, triviale Seiten — vertretbar.

### `style-src` behält `'unsafe-inline'`

React schreibt `style={{…}}` als Style-**Attribut** (der Speicherbalken zum Beispiel), und Attribute können kein Nonce tragen. Inline-Styles führen keinen Code aus; das ist eine erheblich kleinere Angriffsfläche als Inline-Scripts. Bewusst so gelassen, statt die Policy mit einem `'unsafe-inline'` bei `script-src` zu erkaufen.

### Ergänzt

- `object-src 'none'`, `upgrade-insecure-requests` (nur Produktion)
- `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()`
- Security-Header jetzt auf **allen** Zweigen, inklusive Static-Pfad und 403

## Consequences

- Jede Seite rendert pro Request. Für ein selbst gehostetes Ein-Container-Deployment ohne CDN irrelevant.
- `/login` brauchte eine `Suspense`-Grenze, weil `useSearchParams()` (für `callbackUrl`, siehe #70) das Prerendering verhindert.
- Im Browser gegen den Produktions-Build verifiziert: Anmeldeformular hydratisiert, Login funktioniert, `/` und `/settings` rendern, **0 CSP-Verstöße**.
- Eine verbleibende Konsolen-Warnung im eingeloggten Zustand: „The script resource is behind a redirect, which is disallowed." Nichts wird blockiert und nichts ist kaputt; sie stammt aus dem Zusammenspiel von `'strict-dynamic'` mit dem Service Worker.

## Alternatives considered

- **`'unsafe-inline'` behalten, nur `object-src` und `Permissions-Policy` ergänzen.** Kosmetik: die Lücke, die die CSP schließen soll, wäre offen geblieben.
- **Hash-basierte CSP.** Next.js' Inline-Bootstrap ändert sich mit jedem Build; die Hashes müssten bei jedem Build neu eingesammelt werden. Fragil ohne Gegenwert.
- **CSP in `next.config.ts` statt Middleware.** Statische Header können kein Request-Nonce enthalten — schließt den Nonce-Ansatz aus.

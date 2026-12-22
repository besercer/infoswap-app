# ADR-007: Session-Invalidierung bei Passwort- und Rollenwechsel
**Status:** Accepted
**Date:** 2026-08-09

## Context

Sessions sind stateless JWTs (`strategy: "jwt"`, `SESSION_MAX_AGE_DAYS=7`). Ein Token behauptet bis zu sieben Tage lang, was beim Ausstellen wahr war. Daraus folgten zwei Probleme:

1. **Passwortwechsel sperrte niemanden aus.** `POST /api/settings/password` schrieb nur den neuen Hash. Wer sein Passwort ändert, weil jemand Zugriff hatte, ließ dessen Session unangetastet weiterlaufen — also genau das, was der Wechsel verhindern soll.
2. **Rollenentzug wirkte bis zu sieben Tage nicht.** `role` steckte im Token und wurde nie gegen die Datenbank geprüft. die Projektregeln führt das ausdrücklich als Anti-Pattern („Permissions im JWT ohne Cache-Invalidierung").

Beide sind dasselbe Problem: es gibt nichts, was man serverseitig widerrufen könnte.

## Decision

**Eine `sessionsValidFrom`-Spalte auf `User` als Gültigkeits-Cutoff.**

Jedes Token trägt den Wert als Claim, den es beim Ausstellen vorfand. Wird die Spalte hochgesetzt, passt der Claim nicht mehr zur Zeile — jedes vorher ausgestellte Token fällt beim **nächsten** Request durch.

```prisma
sessionsValidFrom DateTime @default(now())
```

Hochgesetzt wird sie an genau zwei Stellen:

| Ereignis | Wirkung |
|---|---|
| `POST /api/settings/password` | Alle Sessions des Users, die aktuelle eingeschlossen |
| `PATCH /api/admin/users/[id]` **mit Rollenwechsel** | Alle Sessions des Ziel-Users |

Eine reine Quota-Änderung setzt sie **nicht** hoch — sie meldet niemanden ab.

### Wo die Prüfung liegt: `getAuthUser()`, nicht der `jwt`-Callback

Der naheliegende Ort wäre der NextAuth-`jwt`-Callback. Der läuft aber **auch in der Edge-Middleware**, und Prisma läuft dort nicht (`@prisma/client` landet zwar im Middleware-Bundle, ein Query darin ist nicht tragfähig).

Die Prüfung liegt deshalb in `getAuthUser()` in `src/lib/auth-utils.ts` — garantiert Node-Runtime, und der Punkt, durch den **jeder** Route-Handler und jede Server-Komponente ohnehin geht:

- Ein Datenbank-Lookup pro Request. `role` kommt aus der **Zeile**, nie aus dem Token.
- Kein Treffer (gelöschter Account) oder Claim ≠ Zeile → `null` → `requireAuth()` wirft 401.
- `src/app/(app)/layout.tsx` nutzt ebenfalls `getAuthUser()` statt `auth()`, damit eine widerrufene Session auf `/login` landet, statt einen Header mit veraltetem Admin-Link zu rendern.

Die Middleware bleibt ein billiger Vorfilter (ein Token *ohne* Admin-Rolle kommt gar nicht erst an `/admin`); die verbindliche Prüfung ist `requireAdmin()`. Defense in depth, richtig herum sortiert.

### Vergleich per Gleichheit, nicht `>=`

`isSessionCurrent()` (in `src/lib/session-validity.ts`, bewusst frei von next-auth- und Prisma-Imports, damit es ohne Datenbank testbar ist) vergleicht exakt. Die Spalte wandert nur vorwärts; ein Claim, der *vor* der Zeile liegt, ist veraltet, und einer, der *dahinter* liegt, wurde nicht gegen diese Zeile ausgestellt. Beides wird abgelehnt.

## Consequences

**Der eigene Passwortwechsel meldet ab.** Bewusst so. JWT-Sessions tragen keine Geräte-Identität, also lässt sich „alle anderen Geräte" nicht von „dieses hier" unterscheiden. Die API antwortet mit `signOutRequired: true`, das Settings-Formular ruft danach `signOut()` und zeigt „Passwort geändert. Du wirst auf allen Geräten abgemeldet." Die ehrliche Alternative wäre Datenbank-Sessions — deutlich mehr Umbau für ein Feature, das hier niemand angefragt hat.

**Ein zusätzlicher Datenbank-Query pro authentifiziertem Request.** Praktisch kostenlos: die meisten Route-Handler laden `user` ohnehin schon (für `encryptionSalt`). Bei einer selbst gehosteten App mit einer Handvoll Nutzern ist Korrektheit den Query wert.

**Tokens von vor der Migration sind ungültig.** Sie tragen den Claim nicht, `isSessionCurrent()` lehnt `undefined` ab. Alle Nutzer müssen sich einmal neu anmelden. Bei einer App in Entwicklung akzeptabel; ein Deployment-Hinweis steht im CHANGELOG.

## Alternatives considered

- **Datenbank-Sessions (`strategy: "database"`).** Löst zusätzlich „ein Gerät abmelden", kostet aber eine Session-Tabelle plus Adapter und ändert den kompletten Auth-Pfad. Verworfen: das Problem hier ist Widerruf, nicht Geräteverwaltung.
- **Kurze Token-Laufzeit (15 min) + Refresh-Token.** Verkleinert nur das Fenster, schließt es nicht, und braucht trotzdem einen serverseitigen Refresh-Store — also dieselbe Zustandshaltung mit mehr beweglichen Teilen.
- **`tokenVersion` als Integer.** Funktional gleichwertig. Ein Timestamp gewinnt: er sagt zusätzlich, *wann* zuletzt invalidiert wurde, was im Audit-Trail nützlich ist.
- **Prüfung im `jwt`-Callback.** Am Edge-Runtime gescheitert — siehe oben.

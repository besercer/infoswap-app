# ADR-008: E-Mail-Enumeration am Login — Timing statt Fehlermeldung
**Status:** Accepted
**Date:** 2026-08-09

## Context

`authorize()` in `src/lib/auth.ts` gab bei unbekannter E-Mail-Adresse sofort `null` zurück, ohne bcrypt-Vergleich. Damit unterschied sich die Antwortzeit je nachdem, ob die Adresse existiert.

Gemessen gegen den laufenden Server (10 Samples je Fall, Rate-Limit-Fenster vor jedem Sample geleert, damit keine 429er in die Messung geraten — der erste Messversuch maß genau das):

| Fall | Median | Spanne |
|---|---|---|
| Bekannte Adresse, falsches Passwort | **455,5 ms** | 431–557 ms |
| Unbekannte Adresse, falsches Passwort | **67,3 ms** | 46–2109 ms |

Faktor 6,8. Die Fehlermeldung ist in beiden Fällen identisch („E-Mail oder Passwort ist falsch") — die Uhr verrät es trotzdem. Wer eine Adressliste durchprobiert, liest daraus ab, welche Accounts existieren.

Verschärfend: `POST /api/auth/register` antwortet bei belegter Adresse mit `409` und der Meldung „Ein Account mit dieser E-Mail-Adresse existiert bereits."

## Decision

**Beim Login immer einen bcrypt-Vergleich ausführen, auch wenn die Adresse unbekannt ist.**

Ist kein User gefunden, wird gegen `DUMMY_PASSWORD_HASH` verglichen — ein echter bcrypt-Hash mit demselben Kostenfaktor. Erst danach fällt die Entscheidung:

```ts
const valid = await compare(parsed.data.password, user?.passwordHash ?? DUMMY_PASSWORD_HASH);
if (!user || !valid) return null;
```

Kostenfaktor und Dummy-Hash liegen zusammen in `src/lib/password-hash.ts`. Vorher stand die `12` an drei Stellen (Registrierung, Passwortwechsel, Seed) — wäre eine davon erhöht worden, hätte der Dummy nicht mehr gepasst und der Kanal wäre still wieder aufgegangen. Ein Test hält beide aneinander gekoppelt.

Nachgemessen mit demselben Aufbau: **419,8 ms gegen 428,2 ms, Faktor 0,98.**

### Die 409 beim Registrieren bleibt

Bewusst nicht geändert. Wer eine belegte Adresse registriert, muss erfahren, dass sie belegt ist — die Alternative („Wir haben dir eine E-Mail geschickt", ohne dass eine kommt) braucht Versand-Infrastruktur, die es hier nicht gibt, und lässt den Nutzer sonst ratlos zurück. Das Registrierungs-Formular ist zusätzlich auf 10 Versuche pro Stunde und IP begrenzt, das Login-Formular auf 10 pro Minute; massenhaftes Durchprobieren ist damit teuer. Der Timing-Kanal am Login war das eigentliche Problem, weil er zehnmal häufiger nutzbar und nicht als Auskunft gedacht war.

## Consequences

- Ein Login-Versuch mit unbekannter Adresse kostet jetzt ebenfalls ~400 ms CPU statt ~1 ms. Bei 10 Versuchen pro Minute und IP ist das tragbar; die Rate-Limits sind die Verteidigung gegen Volumen, nicht die Antwortzeit.
- `DUMMY_PASSWORD_HASH` ist kein Geheimnis. Er ist der Hash einer Zufallszeichenkette, die niemand kennt — seine einzige Aufgabe ist, wohlgeformt zu sein und nie zu passen.
- Der Kanal ist verengt, nicht mathematisch geschlossen: ein Datenbank-Lookup auf eine nicht existierende Adresse ist minimal schneller. Der Rest liegt im Rauschen der Netzwerklatenz und weit unter dem, was über HTTP messbar bleibt.

## Alternatives considered

- **Konstante künstliche Verzögerung (`await sleep(400)`).** Verdeckt den Unterschied nur, wenn die Obergrenze wirklich immer über der echten Bearbeitungszeit liegt, und verschenkt bei jedem legitimen Login Zeit. Ein echter Vergleich ist ehrlicher und braucht keine Kalibrierung.
- **Nur die 409 beim Registrieren entschärfen.** Hätte den größeren der beiden Kanäle offen gelassen.
- **CAPTCHA am Login.** Externe Abhängigkeit und Datenschutzfragen für ein selbst gehostetes Werkzeug — unverhältnismäßig.

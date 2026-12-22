# ADR-009: Verhalten des Rate-Limiters bei Redis-Ausfall
**Status:** Accepted
**Date:** 2026-08-09

## Context

`checkRateLimit()` fing jeden Redis-Fehler ab und ließ die Anfrage durch:

```ts
catch (error) {
  console.error("[rate-limit] Redis error, failing open:", error);
  return { allowed: true, ... };
}
```

Damit verschwand der Bruteforce-Schutz für Login und Registrierung bei jedem Redis-Aussetzer — lautlos. Ein `console.error` pro Anfrage ist kein Alarm, sondern Rauschen, und niemand liest es.

Verschärfend: **`REDIS_URL` fehlte in `.env.example`.** Wer nach der Vorlage aufsetzte, hatte keinen Redis konfiguriert, `src/lib/redis.ts` fiel auf `redis://localhost:6379` zurück, dort lief nichts — und die Installation lief dauerhaft ohne jeden Schutz, ohne dass es irgendwo sichtbar wurde.

## Decision

**Weder fail-open noch fail-closed, sondern ein In-Process-Fenster als Rückfallebene.**

| Option | Warum nicht |
|---|---|
| **fail-open** (Status quo) | Löscht die Schutzmaßnahme genau dann, wenn ein Angreifer sie am ehesten auslösen kann, und tut es unsichtbar. |
| **fail-closed** (429 für alle) | Macht aus einem Redis-Schluckauf eine komplette Anmeldesperre. Redis hält hier ausschließlich flüchtige Zähler (`--maxmemory 64mb --maxmemory-policy allkeys-lru`) — es ist ein Cache. Einen Cache-Ausfall in einen Totalausfall zu übersetzen, ist unverhältnismäßig. |
| **In-Memory-Fallback** (gewählt) | Gleicher Schutz für das Ein-Instanz-Deployment, das `docker-compose.yml` beschreibt. Bei mehreren Instanzen degradiert das Limit von global auf pro Instanz — begrenzt statt unbegrenzt. |

`src/lib/rate-limit-memory.ts` implementiert ein Sliding Window im Prozess. `checkRateLimit()` greift darauf zurück, sobald Redis wirft.

### Der Ausfall wird sichtbar

- `isRateLimiterDegraded()` wird von `/api/health` als eigener Check `rateLimiter` ausgewiesen — getrennt von `redis`, weil die Aussage eine andere ist: nicht „antwortet Redis", sondern „gilt das Limit noch instanzübergreifend". Die Route antwortet dann 503.
- Der Log-Eintrag ist auf einen pro Minute gedrosselt, statt pro Request einen zu schreiben.
- `REDIS_URL` steht jetzt in `.env.example`, mit Kommentar, was ohne Redis passiert.

### Eviction-Reihenfolge ist sicherheitsrelevant

Der Schlüssel stammt aus einem Client-kontrollierten Header, also braucht die Map eine Obergrenze (`MAX_TRACKED_KEYS = 10_000`, die Projektregeln). Die naive LRU-Verdrängung hatte eine Lücke, die ein Test aufgedeckt hat: **wird ein Schlüssel verdrängt, der gerade am Limit steht, bekommt dieser Client eine frische Freimenge.** Ein Client, der Quell-IPs fälscht, hätte damit seinen eigenen gesperrten Eintrag ausspülen können.

Deshalb verdrängt `evict()` in drei Stufen: tote Schlüssel zuerst, dann solche mit Restbudget, und erst als letztes Mittel Schlüssel am Limit. Letzteres greift nur, wenn gleichzeitig aus mehr als 10 000 verschiedenen Adressen geflutet wird — dann muss die Speichergrenze gewinnen.

## Consequences

- Das In-Process-Fenster überlebt keinen Neustart und wird nicht zwischen Instanzen geteilt. Für den unterstützten Ein-Container-Betrieb irrelevant; bei horizontaler Skalierung ist das effektive Limit `n × maxRequests`. Deshalb meldet der Health-Check „degraded" und nicht „ok".
- Ein zusätzliches Modul plus Zustand im Prozessspeicher. Nach oben begrenzt, mit Tests für die Grenze.
- Verifiziert gegen den laufenden Server: mit Redis 10 Versuche erlaubt, 4 mit 429 geblockt, Health `ok`. Nach `docker stop` des Redis exakt dasselbe Limit, Health `{"redis":"error","rateLimiter":"degraded"}` mit Status 503.

## Alternatives considered

- **`REDIS_URL` erzwingen (Start abbrechen, wenn nicht gesetzt).** Härter, aber verlagert das Problem nur: ein *später* ausfallender Redis ist damit nicht abgedeckt, und für eine selbst gehostete App ist ein Startabbruch wegen einer Cache-Abhängigkeit unfreundlich. Der Eintrag in `.env.example` plus der Health-Check erreichen dasselbe ohne Kollateralschaden.
- **Fail-closed nur für Login, fail-open für alles andere.** Es gibt derzeit nur Auth-Endpoints mit Limit — die Unterscheidung wäre reine Theorie.
- **Datenbank statt Redis als Fallback-Speicher.** Setzt Postgres unter Last, die genau dann anliegt, wenn jemand die Anmeldung flutet. Genau falsch herum.

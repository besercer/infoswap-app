# ADR-004: Auto-Sync via Server-Sent Events (SSE)
**Status:** Accepted
**Date:** 2026-03-17

## Context
Infoswap wird auf mehreren Geräten gleichzeitig genutzt (USB-Stick-Ersatz). Aktuell muss der User manuell F5 drücken um Änderungen vom anderen Gerät zu sehen. Wir brauchen einen Mechanismus für Echtzeit-Updates.

## Decision
**Server-Sent Events (SSE)** via Next.js Route Handler (`GET /api/items/stream`).

In-Memory EventEmitter pro Prozess für Event-Distribution. Kein Redis, kein WebSocket-Server.

### Event-Format
```
event: item_created
data: {"itemId":"abc","item":{...}}

event: item_updated
data: {"itemId":"abc","item":{...}}

event: item_deleted
data: {"itemId":"abc"}
```

### Event-Typen
| Event | Trigger | Payload |
|-------|---------|---------|
| `item_created` | POST /api/items, POST /api/items/upload | Vollständiges Item (entschlüsselt) |
| `item_updated` | PATCH /api/items/:id | Vollständiges Item (entschlüsselt) |
| `item_deleted` | DELETE /api/items/:id, DELETE /api/items (bulk) | Nur itemId(s) |

### Client-Verhalten
- `EventSource` API mit Auto-Reconnect (built-in)
- Reconnect-Backoff: 1s → 2s → 4s → max 30s (Browser-Default)
- Nach Reconnect: Full-Refresh der Item-Liste (v1, kein Last-Event-ID Tracking)

## Alternatives Considered

### WebSocket (ws/Socket.io)
- **Pro:** Bidirektional, etabliert, lower latency
- **Contra:** Braucht separaten Server-Prozess oder Custom Server → widerspricht ADR-Architektur (Next.js only). Socket.io = 50KB+ Bundle. Deployment-Komplexität (nginx WebSocket Upgrade Config). Overkill — wir brauchen nur Server→Client Push.
- **Entscheidung:** Abgelehnt — zu viel Infrastruktur-Aufwand für unidirektionalen Use Case.

### Polling (setInterval + GET /api/items)
- **Pro:** Trivial zu implementieren, keine neue Infra
- **Contra:** Latenz (Polling-Intervall = Delay), unnötige Requests bei Inaktivität, Batterie-Drain auf Mobile, Server-Load skaliert linear mit Clients × Polling-Rate.
- **Entscheidung:** Abgelehnt — schlechte UX und Ressourcenverschwendung.

### Long Polling
- **Pro:** Besser als Polling, funktioniert überall
- **Contra:** Komplexer als SSE, kein Browser-Standard (manuelles Reconnect), Next.js Route Handler-Timeout-Handling nötig.
- **Entscheidung:** Abgelehnt — SSE ist einfacher und hat besseren Browser-Support.

## Consequences
- **Kein separater Server-Prozess nötig** — SSE läuft in Next.js Route Handler
- **Kein Redis nötig** — In-Memory EventEmitter reicht für Single-Instance Deployment
- **Skalierungs-Limit:** Max ~50 gleichzeitige SSE-Connections pro Node-Prozess (ausreichend für Self-hosted Einzelinstanz)
- **Migration zu Redis Pub/Sub** wenn Multi-Instance nötig wird → neues ADR, In-Memory EventEmitter durch Redis Subscriber ersetzen
- **nginx Config:** `proxy_buffering off` + `proxy_read_timeout 86400s` für SSE-Endpoint
- **Container Diagram Update:** Neuer Datenfluss "SSE Push" von App zu Browser

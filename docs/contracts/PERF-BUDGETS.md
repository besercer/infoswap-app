# Performance Budgets — Infoswap
**Updated:** 2026-08-08 (Sprint 5)

## API Endpoints

| Endpoint | Metric | Budget | Measurement |
|----------|--------|--------|-------------|
| `POST /api/auth/register` | p95 latency | ≤ 300ms | Vitest integration test timing |
| `POST /api/auth/signin` | p95 latency | ≤ 200ms | Vitest integration test timing |
| `GET /api/items` | p95 latency | ≤ 150ms | Vitest integration test timing |
| `POST /api/items` | p95 latency | ≤ 100ms | Vitest integration test timing |
| `POST /api/items/upload` | p95 latency (excl. transfer) | ≤ 500ms | Server processing time |
| `GET /api/items/{id}/download` | p95 latency (excl. transfer) | ≤ 500ms | Server processing time |
| `GET /api/items/{id}/thumbnail` | p95 latency | ≤ 500ms | Includes decrypt + resize |
| `GET /api/items/stream` | Connection setup | ≤ 200ms | Time to first SSE event |
| SSE event delivery | Latency after mutation | ≤ 3s | Time from API response to SSE push |

### `GET /api/items` mit Unterpunkten (Sprint 5)

Die Liste liefert eine Seite Wurzeln **plus alle ihre Nachkommen**. Kosten und
Grenzen dieser Entscheidung:

| Aspekt | Wert | Anmerkung |
|---|---|---|
| Queries pro Aufruf | 2 → 4 | Wurzeln, Kinder, Enkel; die letzten zwei entfallen ohne Unterpunkte |
| Zeilen pro Antwort | ≤ 50 Wurzeln + ≤ 1000 Kinder + ≤ 1000 Enkel | `take`-Notbremse pro Ebene, Erreichen wird geloggt |
| Unterpunkte pro Eintrag | ≤ 20 | Soft-Limit, 422 `MAX_CHILDREN_EXCEEDED` beim Anlegen |
| Worst-Case-Payload | theoretisch groß | jeder TEXT-Eintrag darf 100.000 Zeichen haben und wird serverseitig entschlüsselt |
| Entschlüsselungen pro Aufruf | 1 pro Zeile | war vorher auf 50 begrenzt, jetzt auf die Nachkommen mit |

**Wenn die Payload messbar stört:** `childCount` ist Server-Wahrheit und liegt
bereits auf jedem Eintrag. Ein Umbau auf Lazy-Loading der Unterpunkte beim
Aufklappen wäre damit rein additiv — der zugeklappte Zähler bleibt korrekt, ohne
dass der Teilbaum geladen sein muss.

## Frontend

| Metric | Budget | Tool |
|--------|--------|------|
| LCP | ≤ 2.5s | Lighthouse CI |
| INP | ≤ 200ms | Lighthouse CI |
| CLS | ≤ 0.1 | Lighthouse CI |
| JS bundle (initial) | ≤ 150 kB gzipped | size-limit |
| Thumbnail size | ≤ 50 kB per image | sharp output config |

## Database

| Query | Budget | Measurement |
|-------|--------|-------------|
| List items (paginated) | p95 ≤ 50ms | EXPLAIN ANALYZE |
| Create item | p95 ≤ 30ms | EXPLAIN ANALYZE |
| Delete item | p95 ≤ 30ms | EXPLAIN ANALYZE |

## File Operations

| Operation | Budget |
|-----------|--------|
| File encryption (50MB) | ≤ 2s |
| File decryption (50MB) | ≤ 2s |
| Thumbnail generation (image) | ≤ 300ms |
| Text preview extraction | ≤ 50ms |

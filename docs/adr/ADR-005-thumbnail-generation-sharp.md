# ADR-005: On-Demand Thumbnail-Generierung mit sharp
**Status:** Accepted
**Date:** 2026-03-17

## Context
Datei-Items in der Clipboard-Liste zeigen aktuell nur ein Icon. Für Bilder, SVGs und Textdateien soll eine Inline-Vorschau angezeigt werden. Dateien sind AES-256-GCM verschlüsselt — Thumbnails müssen serverseitig generiert werden.

## Decision

### Strategie: On-Demand Generierung
Neuer Endpoint `GET /api/items/{id}/thumbnail` entschlüsselt die Datei, generiert ein Thumbnail und liefert es aus. Kein separates Thumbnail-Storage.

### Library: sharp
`sharp` (libvips-basiert) für serverseitige Bild-Verarbeitung:
- Resize auf max 400px Breite, Qualität 80%, Format WebP (mit JPEG Fallback)
- Unterstützt: JPEG, PNG, WebP, GIF (erstes Frame), TIFF, AVIF, SVG

### Vorschau-Typen nach MIME
| MIME-Typ | Vorschau | Methode |
|----------|----------|---------|
| image/jpeg, png, webp, gif | Bild-Thumbnail (max 400px) | sharp resize → WebP |
| image/svg+xml | SVG inline | Entschlüsseln, sanitizen, als SVG ausliefern |
| text/plain, csv, markdown | Text-Snippet (3 Zeilen) | Entschlüsseln, erste 3 Zeilen, als JSON |
| application/pdf | Typ-Icon | Kein Server-Rendering (zu aufwändig) |
| video/*, application/zip | Typ-Icon | Kein Thumbnail möglich ohne ffmpeg |

### Caching
- Response-Header: `Cache-Control: private, max-age=3600` (1h, private weil user-scoped)
- Kein serverseitiger Cache (v1) — bei Bedarf In-Memory LRU Cache nachrüsten

## Alternatives Considered

### Thumbnail bei Upload generieren + separat speichern
- **Pro:** Schnellerer Abruf, einmalige Generierung
- **Contra:** Doppelter Speicherverbrauch, Schema-Änderung (thumbnailPath), Encryption-Konsistenz-Problem (Thumbnail separat verschlüsseln?), Upload wird langsamer
- **Entscheidung:** Abgelehnt — Komplexität überwiegt bei Single-Instance Self-hosted

### Client-seitige Thumbnail-Generierung
- **Pro:** Kein Server-Load
- **Contra:** Datei muss komplett heruntergeladen werden (50MB Image → 50MB Download nur für Preview). Unmöglich für verschlüsselte Dateien ohne Download.
- **Entscheidung:** Abgelehnt — Performance-Desaster

### Pillow / ImageMagick statt sharp
- **Contra:** Python-basiert (Pillow) passt nicht in Node.js Stack. ImageMagick hat Security-History. sharp ist der Node.js-Standard, best performance (libvips).
- **Entscheidung:** sharp ist die richtige Wahl für Node.js

## Consequences
- **Neue Dependency:** `sharp` (~30MB native binary, wird beim `npm install` heruntergeladen)
- **Docker:** `sharp` braucht libc-kompatibles Base Image (node:20-slim funktioniert, Alpine braucht Extra-Config)
- **Performance-Budget:** Thumbnail-Endpoint p95 < 500ms (inkl. Entschlüsselung + Resize)
- **Kein PDF/Video-Preview** in v1 — bewusste Scope-Begrenzung

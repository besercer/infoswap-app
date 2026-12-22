# Container Diagram (C4 Level 2)

> Infoswap — Interne Architektur

```mermaid
C4Container
    title Infoswap — Container Diagram

    Person(user, "User")

    System_Boundary(server, "Docker Host") {
        Container(nginx, "nginx", "Reverse Proxy", "TLS-Terminierung, Let's Encrypt, Rate Limiting")
        Container(app, "Next.js App", "Node.js 20, Next.js 15", "Frontend (React), API Routes, Auth, Encryption")
        ContainerDb(db, "PostgreSQL 16", "Database", "Users, Clipboard Items, Audit Logs")
        Container(fs, "Encrypted File Storage", "Docker Volume", "/data/uploads/ — AES-256-GCM verschlüsselte Dateien")
    }

    Rel(user, nginx, "HTTPS", "443")
    Rel(nginx, app, "HTTP / SSE", "3000")
    Rel(app, db, "Prisma ORM", "5432")
    Rel(app, fs, "Node.js fs", "read/write")
    Rel(app, user, "SSE Push", "item_created/updated/deleted")
```

## Container-Beschreibung

| Container | Technologie | Verantwortung |
|-----------|------------|---------------|
| **nginx** | nginx + Let's Encrypt | TLS-Terminierung, Reverse Proxy, Security Headers, SSE Passthrough (proxy_buffering off) |
| **Next.js App** | Node.js 20, Next.js 15 | UI (React SSR/CSR), API Route Handlers, Auth.js, AES-256-GCM Encryption |
| **PostgreSQL** | PostgreSQL 16 Alpine | User-Daten, verschlüsselte Textinhalte, Audit Logs, Session-Metadata |
| **File Storage** | Docker Volume | Verschlüsselte Dateien, organisiert nach User-ID |

## Datenflüsse

1. **Text speichern:** Browser → nginx → Next.js API → Encrypt(text) → PostgreSQL
2. **Text abrufen:** PostgreSQL → Decrypt(text) → Next.js API → nginx → Browser
3. **Datei hochladen:** Browser (multipart) → nginx → Next.js API → Encrypt(file) → Filesystem + Metadata→ PostgreSQL
4. **Datei herunterladen:** PostgreSQL (metadata) + Filesystem (encrypted) → Decrypt → Next.js API → nginx → Browser
5. **Thumbnail:** Browser → API → Decrypt(file) → sharp resize → WebP → Browser (Cache-Control: private, 1h)
6. **Auto-Sync (SSE):** Browser → EventSource → nginx → Next.js `/api/items/stream` → In-Memory EventEmitter → SSE Push bei Mutations

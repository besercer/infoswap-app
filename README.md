# Infoswap

Tausche Texte, Dateien und Bilder zwischen deinen Geräten aus — ein USB-Stick-Ersatz als Web-App.

## Features

- **Text-Austausch in 2 Klicks:** Text eingeben, speichern, auf anderem Gerät kopieren
- **Unterpunkte:** Hänge weitere Einträge an einen Eintrag — Notizen, Bilder, Dateien. Damit hältst du eine Idee als Überschrift fest und sammelst Gedanken darunter, oder legst das Passwort und einen Screenshot direkt zur hochgeladenen ZIP. Zwei Ebenen tief, standardmäßig zugeklappt
- **Megaprompt:** Aus einem Eintrag mit seinen Unterpunkten per Klick einen strukturierten Prompt für Claude, ChatGPT oder Gemini erzeugen — mit Ampel, Vorschlägen und Rückfragen. Erneut klicken überarbeitet ihn. Optional, braucht `OPENAI_API_KEY` auf dem Server; der Text geht dafür an OpenAI
- **Überschriften:** Jeder Eintrag kann eine Überschrift bekommen — beim Anlegen oder nachträglich per Klick darauf
- **Multi-File-Upload:** Mehrere Dateien gleichzeitig per Drag & Drop oder File-Picker hochladen, mit Fortschrittsbalken pro Datei
- **Datei-Vorschau:** Bilder zeigen Thumbnails, Textdateien einen Snippet der ersten Zeilen — direkt in der Liste
- **Auto-Sync:** Änderungen auf einem Gerät erscheinen automatisch auf dem anderen — kein manuelles Refresh nötig
- **Verschlüsselung:** AES-256-GCM, serverseitig — in der Datenbank und auf der Platte liegen nur verschlüsselte Inhalte. Keine Ende-zu-Ende-Verschlüsselung: Wer den Server und den `ENCRYPTION_MASTER_KEY` kontrolliert, kann entschlüsseln
- **Share Target:** Aus jeder App direkt "Teilen mit → Infoswap" — Texte, URLs und Bilder landen sofort im Clipboard
- **Ablaufdatum:** Items können automatisch nach 1h, 24h, 7 oder 30 Tagen gelöscht werden
- **Markdown-Preview:** Text-Items mit Markdown werden gerendert, Toggle zwischen Preview und Raw
- **PWA:** Installierbar auf dem Handy als Standalone-App, Custom Icons, Offline-Fallback
- **DSGVO-konform:** Kein Tracking, Datenexport, Account-Löschung
- **Multi-User:** Jeder User hat seinen eigenen verschlüsselten Bereich
- **Dark Mode:** Automatisch oder manuell umschaltbar

## Quick Start (Development)

Voraussetzungen: Node.js 22 oder neuer und Docker.

```bash
# 1. Repo klonen, Dependencies installieren
git clone https://github.com/besercer/infoswap-app.git
cd infoswap-app
npm ci

# 2. Umgebungsvariablen konfigurieren
cp .env.example .env
# → in .env setzen:
#   AUTH_SECRET            openssl rand -base64 32
#   ENCRYPTION_MASTER_KEY  openssl rand -hex 32
#   UPLOAD_DIR             z. B. ./data/uploads

# 3. PostgreSQL starten (Docker)
docker run -d --name infoswap-db \
  -e POSTGRES_DB=infoswap \
  -e POSTGRES_USER=infoswap \
  -e POSTGRES_PASSWORD=infoswap \
  -p 5432:5432 postgres:16-alpine

# Optional: Redis für die Rate-Limits (ohne Redis greift ein Fallback im Speicher)
docker run -d --name infoswap-redis -p 6379:6379 redis:7-alpine

# 4. Datenbank-Schema anlegen + Admin-User erstellen
npx prisma migrate deploy
npm run db:seed

# 5. Dev-Server starten
npm run dev
```

Die App läuft auf `http://localhost:3000`.
Admin-Login: `admin@infoswap.local` / `admin123` (Passwort nach erstem Login ändern!)

## Deployment (Docker Compose)

Schritt für Schritt mit nginx und TLS: [docs/runbooks/deploy.md](docs/runbooks/deploy.md).
`infoswap.example.com` durch die eigene Domain ersetzen. Vor dem Livegang Impressum
(`src/app/impressum/page.tsx`) und Datenschutzerklärung ausfüllen.

```bash
export DB_PASSWORD="sicheres-passwort"
export AUTH_SECRET="$(openssl rand -base64 32)"
export ENCRYPTION_MASTER_KEY="$(openssl rand -hex 32)"
export AUTH_URL="https://infoswap.example.com"
export OPENAI_API_KEY="sk-..."   # optional, aktiviert den Megaprompt-Button

docker compose run --rm migrate                            # Datenbank-Schema
docker compose up -d --build
docker compose run --rm migrate node scripts/seed-admin.js # Admin, gibt Passwort aus
```

## Tech Stack

| Bereich | Technologie |
|---------|------------|
| Frontend | Next.js 15, TypeScript, Tailwind CSS |
| Backend | Next.js Route Handlers |
| Datenbank | PostgreSQL 16 + Prisma |
| Auth | Auth.js v5 (Credentials) |
| Verschlüsselung | AES-256-GCM (Server-side) |
| Deployment | Docker Compose + nginx |

## Projekt-Struktur

```
src/
├── app/
│   ├── (auth)/          # Login, Register (public)
│   ├── (app)/           # Clipboard, Settings, Admin (auth required)
│   └── api/             # Route Handlers
├── components/          # UI-Komponenten
├── lib/                 # Auth, DB, Encryption, Validation
└── types/               # TypeScript Declarations
prisma/
├── schema.prisma        # Datenbank-Schema
└── seed.ts              # Admin-User Seeding
```

## Commands

```bash
npm run dev          # Development Server
npm run build        # Production Build
npm run lint         # ESLint
npm run typecheck    # TypeScript Check
npm run test         # Unit Tests (Vitest)
npm run db:migrate   # Prisma Migration
npm run db:seed      # Admin-User erstellen
npm run db:studio    # Prisma Studio (DB GUI)
```

## Lizenz

[MIT](LICENSE)

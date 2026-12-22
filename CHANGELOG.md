# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- Megaprompt: Wenn du an einem Eintrag Gedanken zu einem Projekt oder Feature sammelst, macht ein Klick auf das Funken-Symbol daraus einen fertigen Prompt für eine KI — mit Rolle, Kontext, Aufgabe, Einschränkungen, Ausgabeformat und Sonderfällen. Er landet als Unterpunkt „Megaprompt" an der Karte, dazu eine Ampel, Verbesserungsvorschläge und Rückfragen. Beantworte die Rückfragen als Unterpunkt und drück noch mal: Der Megaprompt wird gezielt überarbeitet statt neu geschrieben. Für welche KI der Prompt gedacht ist, stellst du in den Einstellungen ein. Der Text des Eintrags geht dafür an OpenAI; ohne eingerichteten Schlüssel auf dem Server gibt es den Button nicht
- Unterpunkte: Zu jedem Eintrag kannst du weitere Einträge hinzufügen — Notizen, Bilder, Dateien, alles was auch auf der obersten Ebene geht. Damit hältst du eine Idee als Überschrift fest und sammelst Gedanken darunter, oder hängst das Passwort und einen Screenshot direkt an die hochgeladene ZIP. Zwei Ebenen tief, standardmäßig zugeklappt mit Zähler ("2 Unterpunkte"), damit die Liste übersichtlich bleibt
- Beim Löschen eines Eintrags mit Unterpunkten fragt Infoswap nach: entweder alles löschen, oder nur diesen Eintrag — dann rücken die Unterpunkte eine Ebene nach oben. Einträge ohne Unterpunkte werden weiterhin sofort gelöscht, mit "Rückgängig"
- Überschriften: Du kannst jedem Eintrag eine Überschrift geben — direkt beim Anlegen oder nachträglich per Klick auf die Überschrift. So benennst du eine hochgeladene Datei um, ohne sie neu hochzuladen, und siehst auf einen Blick, worum es in einer Gruppe geht

### Security
- Ein Passwortwechsel meldet dich jetzt überall ab. Bisher lief eine bereits geöffnete Sitzung bis zu sieben Tage weiter — wer sein Passwort ändert, weil jemand Zugriff hatte, sperrte diesen Jemand also gar nicht aus. Nach dem Wechsel wirst du auf allen Geräten neu angemeldet
- Nimmt ein Administrator dir die Admin-Rolle (oder gibt sie dir), wirkt das sofort statt erst beim nächsten Anmelden
- Sicherheitsupdates für die Abhängigkeiten eingespielt, darunter zwei als „kritisch" eingestufte Lücken in der Anmelde-Bibliothek selbst. Die CI-Prüfung, die so etwas melden sollte, war so konfiguriert, dass sie nie fehlschlagen konnte — das ist behoben
- Auf geteilten Geräten kann niemand mehr die Oberfläche des vorherigen Nutzers zu sehen bekommen: Infoswap legte die angemeldete Startseite — mit Anzeigename und Admin-Link — im Offline-Speicher des Browsers ab und räumte sie beim Abmelden nie weg. Gespeichert werden jetzt nur noch Programmdateien, und das Abmelden löscht den Offline-Speicher
- Die App lässt sich jetzt auch als PWA installieren, bevor du dich angemeldet hast — der Offline-Teil wurde bisher fälschlich auf die Anmeldeseite umgeleitet
- Eingeschleuste Skripte werden jetzt tatsächlich blockiert. Die Content-Security-Policy erlaubte in der ausgelieferten Version bislang beliebige Inline-Skripte und lief damit gegen ihren eigenen Zweck. Dazu abgeschaltet: Plugins, Kamera, Mikrofon, Standort und Bezahl-APIs, die Infoswap ohnehin nicht nutzt
- Das Löschen des Accounts verlangt jetzt dein Passwort. Bisher genügte eine offene Sitzung — ein unbeaufsichtigter Tab war einen Klick von unwiderruflichem Datenverlust entfernt
- Der Schutz gegen massenhaftes Passwort-Durchprobieren fällt nicht mehr aus, wenn Redis nicht erreichbar ist. Bisher wurde in dem Fall jede Anmeldung durchgewinkt, ohne dass es irgendwo sichtbar wurde; jetzt greift ein Ersatz-Limit im Server selbst, und `/api/health` meldet den Zustand
- Das Anmeldeformular verrät nicht mehr, welche E-Mail-Adressen registriert sind. Ein Fehlversuch mit unbekannter Adresse wurde bisher rund siebenmal schneller beantwortet als einer mit bekannter — daraus ließ sich eine Adressliste durchprobieren. Beide Fälle brauchen jetzt gleich lang

### Fixed
- Der Bruteforce-Schutz beim Anmelden lässt sich nicht mehr aushebeln. Wer einen gefälschten `X-Forwarded-For`-Header mitschickte und ihn bei jedem Versuch änderte, bekam jedes Mal ein frisches Kontingent — 20 Fehlversuche in Folge liefen ungebremst durch. Jetzt zählt nur der Teil des Headers, den der Reverse Proxy setzt
- Ein Administrator kann sich die eigene Admin-Rolle nicht mehr entziehen und die Instanz damit unverwaltbar machen — das ging bisher mit einem Klick und meldete einen sofort ab. Auch der letzte verbleibende Administrator lässt sich nicht mehr degradieren
- `DEFAULT_STORAGE_QUOTA_MB` wirkt jetzt tatsächlich. Die Einstellung stand in `.env.example` und im Docker-Setup, wurde aber von keiner Stelle gelesen — neue Accounts bekamen immer 500 MB, egal was konfiguriert war
- Ein Eintrag mit beschädigter Verschlüsselung lässt die Einträge-Liste nicht mehr komplett fehlschlagen — betroffene Einträge zeigen einen Platzhalter, alle anderen laden normal
- Hochgeladene Dateien liefern Überschrift und Ablaufdatum direkt zurück, statt sie erst nach einem Neuladen anzuzeigen
- Mehrere Einträge gleichzeitig zu löschen gibt den Speicherplatz jetzt wirklich frei — bisher blieben die Dateien auf dem Server liegen und die Speicheranzeige stimmte nicht mehr
- Abgelaufene Einträge verschwinden jetzt auch aus offenen Tabs, ohne dass du neu laden musst

## [0.3.0] — 2026-03-18

### Added
- Share Target: Aus jeder App "Teilen mit → Infoswap" — Texte, URLs und Bilder direkt als Clipboard-Items speichern
- Ablaufdatum für Items: Dropdown beim Erstellen (1h / 24h / 7d / 30d / Nie), automatische Löschung abgelaufener Items
- Storage-Anzeige: Fortschrittsbalken zeigt aktuellen Speicherverbrauch (mit Warnung bei >80%)
- PWA Icons: Custom App-Icons in allen Größen + Maskable Icon + verbessertes Splash Screen
- Markdown-Preview: Text-Items mit Markdown werden gerendert (Toggle zwischen Preview/Raw)
- Smart Copy: Opt-in Auto-Copy des neusten Items in die System-Zwischenablage

## [0.2.0] — 2026-03-17

### Added
- Multi-File-Upload: Mehrere Dateien gleichzeitig hochladen per Drag & Drop oder File-Picker, mit Fortschrittsbalken pro Datei
- Datei-Vorschau/Thumbnails: Bilder werden als WebP-Thumbnails angezeigt, Textdateien als Snippet (erste 3 Zeilen), SVGs inline
- Auto-Sync zwischen Geräten: Änderungen auf einem Gerät erscheinen automatisch auf dem anderen (Server-Sent Events)
- Live-Sync-Statusanzeige ("Live" / "Verbinde...")
- Service Worker für PWA-Installierbarkeit und Offline-Fallback-Seite

## [0.1.0] — 2026-03-16

### Added
- Next.js 15 App Router project setup with TypeScript strict mode
- PostgreSQL + Prisma ORM database schema (users, clipboard_items, audit_logs, password_reset_tokens)
- Auth.js v5 authentication (Credentials Provider, JWT sessions)
- AES-256-GCM encryption for all user content (texts + files, per-user salt via HKDF)
- Clipboard API: CRUD for text items, file upload/download, bulk delete, pin/unpin
- Admin API: user management, system statistics
- Settings API: profile update, password change, data export (DSGVO Art. 20), account deletion (DSGVO Art. 17)
- Health check endpoint
- Login/Register pages with form validation
- Main clipboard view with text input, copy-to-clipboard, file upload
- Settings page (profile, password, storage usage, data export, account deletion)
- Admin dashboard (stats cards, user table)
- Dark mode toggle with system preference detection
- PWA manifest for installable app
- Static pages: Datenschutzerklärung, Impressum
- Security middleware (auth redirect, admin route protection, security headers)
- Docker + Docker Compose setup (app + PostgreSQL)
- Prisma seed script for initial admin user
- 133 unit tests (encryption, validations, utils, auth-utils)
- 3 ADRs (encryption, simplified RBAC, file storage)
- OpenAPI 3.1 specification for all API endpoints
- C4 architecture diagrams (System Context, Container, ER, Sequence)
- STRIDE threat model with DSGVO privacy checkpoint
- Deployment runbook (Docker Compose + nginx + Let's Encrypt)
- GitHub Actions CI pipeline (lint, typecheck, test, build)

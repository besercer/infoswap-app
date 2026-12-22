# ER-Diagramm — Infoswap Datenbank

> PostgreSQL 16 | Prisma ORM | Stand: 2026-10-21

```mermaid
erDiagram
    users {
        string id PK "cuid()"
        string email UK "lowercase, unique"
        string passwordHash "bcrypt, cost 12"
        string displayName
        enum role "user | admin"
        int storageQuota "Default: 524288000 (500 MB)"
        int storageUsed "Aktueller Verbrauch in Bytes"
        string encryptionSalt "32-byte hex, HKDF Input"
        datetime createdAt
        datetime lastActiveAt
        datetime sessionsValidFrom "JWT-Cut-off (ADR-007)"
        string megapromptTarget "claude | chatgpt | gemini | other"
        boolean megapromptReasoning "Default: true"
    }

    clipboard_items {
        string id PK "cuid()"
        string userId FK
        string parentId FK "Optional — null bei Root-Einträgen, max. 3 Ebenen"
        enum type "TEXT | FILE"
        string title "Optional"
        string encryptedContent "AES-256-GCM (nur TEXT)"
        string contentIv "Base64 IV (12 bytes)"
        string fileName "Verschlüsselter Original-Dateiname"
        string filePath "Server-Pfad zur verschlüsselten Datei"
        int fileSize "Original-Größe in Bytes"
        string mimeType
        boolean isPinned "Default: false"
        boolean isMegaprompt "Default: false — generierter Megaprompt-Unterpunkt"
        datetime expiresAt "Optional TTL"
        datetime createdAt
        datetime updatedAt
    }

    audit_logs {
        string id PK "cuid()"
        string userId FK "Optional (SetNull bei User-Löschung)"
        string action "z.B. user.registered, user.password.changed"
        string ipAddress "Optional"
        json metadata "Zusätzliche Kontextdaten"
        datetime createdAt
    }

    password_reset_tokens {
        string id PK "cuid()"
        string userId FK
        string token UK "Unique Reset-Token"
        datetime expiresAt
        datetime usedAt "Optional"
        datetime createdAt
    }

    users ||--o{ clipboard_items : "hat"
    clipboard_items ||--o{ clipboard_items : "hat Unterpunkte (max. 2 Ebenen tief)"
    users ||--o{ audit_logs : "erzeugt"
    users ||--o{ password_reset_tokens : "hat"
```

## Hierarchie der Clipboard-Einträge

`parentId` ist eine selbstreferenzielle Relation (Adjacency List). Maximal drei Ebenen: Wurzel (0) → Kind (1) → Enkel (2). Die Tiefe wird **nicht gespeichert**, sondern aus der `parentId`-Kette abgeleitet — Begründung in `docs/adr/ADR-006-item-hierarchy.md`.

Ein vollständiger Teilbaum ist mit zwei nicht-rekursiven Queries erreichbar (Kinder per `parentId IN (…)`, dann Enkel per `parentId IN (…)`); es gibt im Projekt keine rekursive CTE.

## Indizes

| Tabelle | Spalten | Zweck |
|---------|---------|-------|
| `clipboard_items` | `[userId, createdAt]` | Chronologische Item-Abfrage pro User (DSGVO-Export) |
| `clipboard_items` | `[userId, parentId, createdAt]` | Paginierte Wurzel-Abfrage + Kinder-Abfrage pro User |
| `clipboard_items` | `[parentId]` | FK-Enforcement der Self-Relation (Cascade sucht ohne `userId`) |
| `clipboard_items` | `[expiresAt]` | Cleanup-Job für abgelaufene Items |
| `audit_logs` | `[userId]` | User-bezogene Log-Abfragen |
| `audit_logs` | `[createdAt]` | Chronologische Log-Ansicht |
| `password_reset_tokens` | `[token]` | Token-Lookup bei Reset |

## Verschlüsselungsfelder

- `encryptedContent`: AES-256-GCM Ciphertext + Auth Tag (Base64, Punkt-getrennt)
- `contentIv`: Initialisierungsvektor (12 Bytes, Base64)
- `fileName`: Verschlüsselt mit gleichem Key/IV-Paar
- `filePath`: Server-interner Pfad (nicht verschlüsselt, enthält keinen Originalnamen)

## Cascade-Verhalten

| Relation | onDelete |
|----------|----------|
| User → ClipboardItems | Cascade (alle Items gelöscht) |
| ClipboardItem → ClipboardItems (Unterpunkte) | Cascade (ganzer Teilbaum gelöscht) |
| User → PasswordResetTokens | Cascade |
| User → AuditLogs | SetNull (Logs bleiben, userId wird null) |

Die Self-Cascade und die User-Cascade komponieren korrekt: das Löschen eines Users räumt auch verschachtelte Einträge ab (gegen Postgres 16 verifiziert).

`onDelete` bleibt bei der Self-Relation **explizit** — der implizite Default für eine optionale Relation ist `SetNull` und würde „Elternteil löschen" stillschweigend zu „Kinder hochziehen" machen. Das Hochziehen ist stattdessen eine bewusst wählbare Applikationsstrategie (`DELETE /api/items/{id}?strategy=promote`).

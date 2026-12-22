# Sequence Diagram — Text speichern & abrufen

> Kern-Flow: 2-Klick Text-Austausch zwischen Geräten

## Text speichern

```mermaid
sequenceDiagram
    actor User as User (Gerät A)
    participant Browser as Browser/PWA
    participant API as Next.js API
    participant Crypto as Encryption Module
    participant DB as PostgreSQL

    User->>Browser: Text eingeben + "Speichern" klicken
    Browser->>API: POST /api/items { content: "..." }
    API->>API: Auth prüfen (JWT Session)
    API->>DB: User.findUnique (encryptionSalt laden)
    DB-->>API: { encryptionSalt }
    API->>Crypto: encrypt(content, encryptionSalt)
    Note over Crypto: HKDF(masterKey, salt) → userKey
    Note over Crypto: AES-256-GCM(userKey, randomIV, content)
    Crypto-->>API: { encrypted, iv }
    API->>DB: ClipboardItem.create({ encryptedContent, contentIv })
    DB-->>API: { id, createdAt }
    API-->>Browser: 201 { data: { id, content, ... } }
    Browser-->>User: Toast "Gespeichert!" + Item in Liste
```

## Text auf anderem Gerät abrufen

```mermaid
sequenceDiagram
    actor User as User (Gerät B)
    participant Browser as Browser/PWA
    participant API as Next.js API
    participant Crypto as Encryption Module
    participant DB as PostgreSQL

    User->>Browser: App öffnen (eingeloggt)
    Browser->>API: GET /api/items
    API->>API: Auth prüfen (JWT Session)
    API->>DB: User.findUnique (encryptionSalt)
    API->>DB: ClipboardItem.findMany({ userId })
    DB-->>API: [{ encryptedContent, contentIv, ... }]
    loop Für jedes Text-Item
        API->>Crypto: decrypt(encryptedContent, contentIv, salt)
        Crypto-->>API: plaintext
    end
    API-->>Browser: 200 { data: [{ content: "...", ... }] }
    Browser-->>User: Item-Liste mit Copy-Buttons

    User->>Browser: Copy-Button klicken
    Browser->>Browser: navigator.clipboard.writeText(content)
    Browser-->>User: Toast "Kopiert!"
```

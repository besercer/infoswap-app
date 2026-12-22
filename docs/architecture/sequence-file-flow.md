# Sequence Diagram — Datei hochladen & herunterladen

## Datei hochladen

```mermaid
sequenceDiagram
    actor User as User
    participant Browser as Browser/PWA
    participant API as Next.js API
    participant Crypto as Encryption
    participant FS as Filesystem
    participant DB as PostgreSQL

    User->>Browser: Datei per Drag & Drop oder Button
    Browser->>API: POST /api/items/upload (multipart/form-data)
    API->>API: Auth prüfen
    API->>API: MIME-Type + Dateigröße validieren
    API->>DB: User laden (salt, storageUsed, storageQuota)
    DB-->>API: { encryptionSalt, storageUsed: 10MB, storageQuota: 500MB }
    API->>API: Quota prüfen (10MB + fileSize ≤ 500MB?)

    API->>Crypto: encrypt(fileName, salt)
    Crypto-->>API: { encryptedFileName, iv }

    API->>Crypto: AES-256-GCM(fileBuffer, derivedKey, randomIV)
    Note over Crypto: Output: IV (12B) + AuthTag (16B) + Ciphertext
    Crypto-->>API: encryptedFileBuffer

    API->>FS: writeFile(/data/uploads/{userId}/{randomHex})
    API->>DB: ClipboardItem.create({ type: FILE, filePath, fileSize, ... })
    API->>DB: User.update({ storageUsed: increment(fileSize) })

    API-->>Browser: 201 { data: { id, fileName, fileSize, ... } }
    Browser-->>User: Toast "datei.pdf hochgeladen!" + Item in Liste
```

## Datei herunterladen

```mermaid
sequenceDiagram
    actor User as User (anderes Gerät)
    participant Browser as Browser/PWA
    participant API as Next.js API
    participant Crypto as Encryption
    participant FS as Filesystem
    participant DB as PostgreSQL

    User->>Browser: Download-Button klicken
    Browser->>API: GET /api/items/{id}/download
    API->>API: Auth prüfen
    API->>DB: ClipboardItem.findFirst({ id, userId })
    DB-->>API: { filePath, fileName (encrypted), contentIv, mimeType }
    API->>DB: User.findUnique (encryptionSalt)

    API->>FS: readFile(filePath)
    FS-->>API: encryptedBuffer [IV + AuthTag + Ciphertext]

    API->>Crypto: Extract IV(12B) + AuthTag(16B) + Ciphertext
    API->>Crypto: AES-256-GCM Decrypt(ciphertext, derivedKey, IV, AuthTag)
    Crypto-->>API: decryptedFileBuffer

    API->>Crypto: decrypt(encryptedFileName, contentIv, salt)
    Crypto-->>API: "originalname.pdf"

    API-->>Browser: Response(decryptedBuffer, Content-Disposition: "originalname.pdf")
    Browser-->>User: Browser-Download-Dialog
```

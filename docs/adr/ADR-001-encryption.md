# ADR-001: Server-Side Encryption with AES-256-GCM

## Status
Accepted

## Context
Infoswap allows users to share texts and files via short-lived clipboard exchanges. User content (texts + uploaded files) must be protected at rest to guard against database leaks and unauthorized admin access.

Three options were evaluated:

1. **End-to-End Encryption (E2E):** Client generates and manages keys. Server never sees plaintext. Maximum security, but requires client-side key management (key derivation, secure storage, key exchange between sender and receiver). This conflicts with the "2-click clipboard exchange" UX goal — users would need to manage passphrases or key files.
2. **Server-Side Encryption:** Server encrypts content before writing to DB/disk using a master key. Server has access during request processing but content is encrypted at rest. Protects against DB leaks and admin snooping at the storage layer.
3. **No Encryption:** Content stored in plaintext. Simplest, but any DB compromise or backup leak exposes all user content.

## Decision
Server-side encryption using **AES-256-GCM** with the following key derivation scheme:

- **Master Key:** Stored as environment variable (`ENCRYPTION_MASTER_KEY`), never committed to code or DB.
- **Per-User Salt:** Random salt generated at user creation, stored in the User table.
- **Key Derivation:** HKDF (HMAC-based Key Derivation Function) derives a unique encryption key per user from Master Key + User Salt.
- **IV/Nonce:** Unique random IV generated per encryption operation, stored alongside ciphertext.
- **Auth Tag:** GCM provides authenticated encryption — tampering is detected on decryption.

Storage format: `iv:authTag:ciphertext` (base64-encoded) for text fields. Same scheme applied to files on disk (see ADR-003).

Titles are stored as `enc:v1:iv:ciphertext.authTag` in the `title` column. Values without the prefix predate title encryption; they stay readable and are converted by `scripts/encrypt-titles.ts`.

This is **not true E2E encryption** — the server has access to plaintext during request processing. The trade-off is accepted because E2E would require client-side key management, which is too complex for the target UX of a simple clipboard exchange tool.

**What this protects against:**
- Database dump/leak: attacker sees only ciphertext
- Admin access to DB: metadata (timestamps, user IDs) visible, but content is not
- Backup compromise: encrypted at rest

**What this does NOT protect against:**
- Compromised server process (has Master Key in memory)
- Compromised Master Key environment variable

## Consequences
- **Master Key backup:** The `ENCRYPTION_MASTER_KEY` must be backed up securely (password manager, hardware security module, or encrypted offline storage). Loss of this key means loss of all encrypted content.
- **Key rotation:** Rotating the Master Key requires a migration that re-encrypts all existing content. A rotation script must be built before production launch.
- **Performance:** AES-256-GCM is fast in hardware-accelerated environments (Node.js `crypto` module uses OpenSSL). Negligible overhead for text. File encryption adds I/O overhead proportional to file size.
- **Testing:** Integration tests must cover encrypt/decrypt round-trips, including edge cases (empty content, large files, Unicode text).

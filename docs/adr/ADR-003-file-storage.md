# ADR-003: Local Filesystem for File Storage

## Status
Accepted

## Context
Infoswap allows users to upload files as part of clipboard exchanges. A storage backend is needed for these uploaded files.

Three options were evaluated:

1. **S3-compatible object storage (S3/MinIO):** Scalable, supports CDN integration, multi-server ready. But adds operational complexity (MinIO deployment or AWS dependency), network overhead for local reads/writes, and is overkill for a single-server self-hosted application.
2. **Database BLOBs:** Simple — files live alongside metadata. But bloats the database, complicates backups, degrades DB performance with large files, and makes streaming difficult.
3. **Local filesystem with Docker volume:** Files stored on disk, mapped via Docker volume. Simple, fast I/O, no external dependencies. Limited to single server, no CDN.

The server has 100+ GB of available disk space. Infoswap is a single-server self-hosted application with no current requirement for horizontal scaling or CDN delivery.

## Decision
Store uploaded files on the **local filesystem** within a Docker volume mounted at `/data/uploads/`.

Directory structure:
```
/data/uploads/
  {userId}/
    {fileId}.enc      # Encrypted file content
```

File handling details:

- **Encryption:** Files are encrypted using the same AES-256-GCM scheme described in ADR-001 (Master Key + per-User Salt via HKDF). Encrypted files are written with a `.enc` extension.
- **File naming:** Files are stored by their database `fileId` (UUID), not by original filename. The original filename is stored in the database metadata.
- **User isolation:** Each user's files are stored in a subdirectory named by their `userId`. This provides filesystem-level isolation and simplifies cleanup when a user or their content is deleted.
- **Size limits:** Enforced at the application layer (configurable max file size per upload, configurable total storage per user).
- **Cleanup:** When a swap expires or a user deletes content, the corresponding file is deleted from disk. A periodic cleanup job removes orphaned files (files without a corresponding DB record).

Docker volume configuration:
```yaml
volumes:
  uploads:
    driver: local
    driver_opts:
      o: bind
      type: none
      device: /opt/infoswap/data/uploads
```

## Consequences
- **Backup strategy required:** The Docker volume at `/data/uploads/` must be included in the backup strategy. Database backups alone are not sufficient — file content would be lost. A backup runbook must be documented in `docs/runbooks/backup.md`.
- **No CDN:** Files are served directly by the application server. For the expected usage pattern (small files, low concurrency), this is acceptable. If high-throughput file delivery is needed later, a reverse proxy (nginx) can serve static files from the volume.
- **No multi-server:** This architecture is bound to a single server. If horizontal scaling or multi-server deployment becomes necessary, files must be migrated to S3-compatible storage (MinIO for self-hosted, AWS S3 for cloud). The application layer should use a storage abstraction interface to make this migration straightforward.
- **Disk monitoring:** Disk usage must be monitored. An alert should fire when available space drops below 10 GB to prevent write failures.
- **Permissions:** The Docker container must run with appropriate filesystem permissions to read/write the volume. The upload directory should not be world-readable on the host.

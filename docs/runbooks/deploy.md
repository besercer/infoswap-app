# Deployment Runbook — Infoswap

> Target: `infoswap.example.com` | Docker Compose | nginx Reverse Proxy

## Voraussetzungen

- Docker + Docker Compose installiert
- nginx mit Let's Encrypt auf dem Server
- Domain `infoswap.example.com` zeigt auf Server-IP
- SSH-Zugang zum Server

## Erstinstallation

### 1. Repository klonen

```bash
ssh user@server
cd /opt/apps
git clone https://github.com/besercer/infoswap-app.git
cd infoswap-app
```

### 2. Umgebungsvariablen

```bash
# .env Datei erstellen (NICHT .env.example verwenden in Production!)
cat > .env << 'EOF'
DB_PASSWORD=<sicheres-passwort-generieren>
AUTH_SECRET=<openssl rand -base64 32>
AUTH_URL=https://infoswap.example.com
ENCRYPTION_MASTER_KEY=<openssl rand -hex 32>
MAX_FILE_SIZE_MB=50
DEFAULT_STORAGE_QUOTA_MB=500
# Optional: Megaprompt-Button (ADR-012). Ohne Key ist er ausgeblendet.
OPENAI_API_KEY=<sk-...>
EOF
```

**WICHTIG:** `ENCRYPTION_MASTER_KEY` sicher aufbewahren (Passwort-Manager). Bei Verlust sind alle verschlüsselten Daten unwiederbringlich verloren.

### 3. Datenbank-Schema anlegen und starten

```bash
docker compose run --rm migrate
docker compose up -d --build
```

### 4. Admin-User erstellen

```bash
docker compose run --rm migrate node scripts/seed-admin.js
# → gibt admin@infoswap.local und ein zufälliges Passwort einmalig aus
# → Passwort nach dem ersten Login ändern
```

### 5. nginx Konfiguration

```nginx
server {
    listen 443 ssl http2;
    server_name infoswap.example.com;

    ssl_certificate /etc/letsencrypt/live/infoswap.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/infoswap.example.com/privkey.pem;

    client_max_body_size 55M;  # etwas mehr als MAX_FILE_SIZE_MB

    # SSE endpoint — disable buffering for real-time auto-sync
    location /api/items/stream {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Connection "";

        proxy_buffering off;
        proxy_cache off;
        proxy_read_timeout 86400s;
        chunked_transfer_encoding off;
    }

    # Megaprompt — wartet auf ein Reasoning-Modell (App-Timeout 150 s)
    location ~ ^/api/items/[^/]+/megaprompt$ {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 180s;
    }

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }

    # Security Headers
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-Frame-Options "DENY" always;
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
}

server {
    listen 80;
    server_name infoswap.example.com;
    return 301 https://$server_name$request_uri;
}
```

```bash
sudo nginx -t && sudo systemctl reload nginx
```

### 6. Smoke Test

```bash
curl -s https://infoswap.example.com/api/health | jq .
# → { "status": "ok", "timestamp": "..." }
```

## Updates deployen

```bash
cd /opt/apps/infoswap-app
git pull

# 1. Migrations ausführen (separater Container)
docker compose run --rm migrate

# 2. App neu bauen + starten
docker compose up -d --build

# 3. Smoke Test
curl -s https://infoswap.example.com/api/health
```

**Einmalig beim Update auf verschlüsselte Überschriften:** Neue Überschriften verschlüsselt die App
selbst, vorhandene erst dieses Skript. Vorher ein Backup machen, danach die App **nicht** auf einen
älteren Stand zurücksetzen – der zeigt verschlüsselte Überschriften nicht lesbar an.

```bash
docker compose build migrate
docker compose run --rm migrate npx tsx scripts/encrypt-titles.ts
```

**Hinweis:** Migrations laufen in einem separaten Container (`migrate`-Target) mit vollem `node_modules` für Prisma CLI. Der App-Container nutzt Next.js Standalone und enthält KEIN Prisma CLI.

## Backup

### Datenbank

```bash
docker compose exec db pg_dump -U infoswap infoswap > ~/infoswap-backup-$(date +%Y%m%d).sql
```

### Dateien

```bash
# Docker Volume Pfad finden
docker volume inspect infoswap-app_uploads | jq -r '.[0].Mountpoint'
# Backup erstellen
tar czf ~/infoswap-uploads-$(date +%Y%m%d).tar.gz -C /var/lib/docker/volumes/infoswap-app_uploads/_data .
```

### Encryption Master Key

**Separat sichern** — ohne diesen Key sind DB-Backups wertlos (alle Inhalte verschlüsselt).

## Rollback

```bash
# Letzte funktionierende Version
git log --oneline -5
git checkout <commit-hash>
docker compose up -d --build
```

## Monitoring

```bash
# Container-Status
docker compose ps

# Logs
docker compose logs -f app --tail=100

# Health Check
curl -s http://localhost:3000/api/health

# Disk Usage
docker system df
du -sh /var/lib/docker/volumes/infoswap-app_uploads/
```

## Troubleshooting

| Problem | Diagnose | Lösung |
|---------|----------|--------|
| App startet nicht | `docker compose logs app` | Env-Vars prüfen, DB erreichbar? |
| DB Connection Error | `docker compose logs db` | PostgreSQL healthy? Password korrekt? |
| 502 Bad Gateway | `docker compose ps` | App-Container läuft? Port 3000? |
| Upload fehlgeschlagen | Logs + `client_max_body_size` | nginx Limit erhöhen |
| Encryption Error | App-Logs | `ENCRYPTION_MASTER_KEY` korrekt? |

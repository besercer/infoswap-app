# System Context Diagram (C4 Level 1)

> Infoswap — Self-hosted Clipboard Exchange

```mermaid
C4Context
    title Infoswap — System Context

    Person(user, "User", "Nutzt Infoswap auf Handy, PC und Arbeitslaptop")
    Person(admin, "Admin", "Verwaltet User, sieht System-Statistiken")

    System(infoswap, "Infoswap", "Web-App zum verschlüsselten Austausch von Texten und Dateien zwischen eigenen Geräten")

    System_Ext(browser, "Web Browser / PWA", "Chrome, Firefox, Safari — Desktop und Mobile")
    System_Ext(nginx, "nginx Reverse Proxy", "TLS-Terminierung, Let's Encrypt")

    Rel(user, browser, "Nutzt")
    Rel(admin, browser, "Nutzt")
    Rel(browser, nginx, "HTTPS")
    Rel(nginx, infoswap, "HTTP (intern)")
```

## Beschreibung

- **User** öffnet die App im Browser oder als installierte PWA
- **nginx** terminiert TLS und leitet an die Next.js-App weiter
- **Infoswap** speichert verschlüsselte Daten in PostgreSQL und auf dem Filesystem
- Kein externer Service-Aufruf — vollständig self-contained

# ADR-012: Megaprompt — Klartext geht auf Knopfdruck an OpenAI
**Status:** Accepted
**Date:** 2026-10-21

## Context

Infoswap wird auch als Ideensammlung genutzt: eine Karte pro Projekt, Unterpunkte für Einfälle. Aus so einer Karte soll per Knopfdruck ein strukturierter Prompt für eine KI entstehen („Megaprompt", Issue #78). Dafür braucht es ein starkes Sprachmodell, das nicht auf dem Server läuft.

Das kollidiert mit dem Grundversprechen aus ADR-001: Inhalte liegen nur verschlüsselt vor und verlassen den Server nicht. Das Modell braucht aber den Klartext.

## Decision

**Der Server entschlüsselt die Karte samt Unterpunkten und schickt den Text an die OpenAI Responses API — nur auf ausdrücklichen Klick und nur, wenn der Betreiber einen Key hinterlegt hat.**

- **Opt-in auf zwei Ebenen.** Ohne `OPENAI_API_KEY` ist der Button unsichtbar und der Endpoint antwortet 404. Mit Key wird trotzdem nichts übertragen, solange niemand an einer bestimmten Karte drückt.
- **Minimaler Umfang.** Nur Titel und Text der gewählten Karte und ihrer Unterpunkte. Dateien gehen nur als Dateiname mit, nie ihr Inhalt. Keine Nutzer-ID, keine E-Mail.
- **`store: false`** auf jeder Anfrage, damit OpenAI die Konversation nicht für spätere Abrufe speichert.
- **Ein Server-Key, kein Key pro Nutzer.** Die Instanz ist selbst gehostet und hat wenige Nutzer. Kosten begrenzt ein Rate-Limit pro Account (`RATE_LIMIT_MEGAPROMPT_PER_HOUR`, Default 10).
- **Kein SDK.** Ein `fetch` gegen `/v1/responses`, Antwort mit Zod geprüft. Eine Dependency für einen einzigen Aufruf lohnt nicht.
- **Ergebnis wird wie jeder Eintrag gespeichert** — verschlüsselt, als Unterpunkt mit `isMegaprompt = true`. Das Flag statt des Titels erkennt ihn beim erneuten Erzeugen wieder (der Titel ist editierbar) und hält ihn aus den Notizen heraus.
- **Synchron mit langem Timeout.** Reasoning-Modelle brauchen teils über eine Minute. Die App bricht nach 150 s ab, nginx wartet auf diesem Pfad 180 s. Tiefe und Kinderzahl werden *vor* dem Aufruf geprüft, damit kein bezahlter Aufruf an einer Validierung scheitert.

## Consequences

- Für diesen einen Pfad gilt „Administratoren und Dritte sehen keine Inhalte" nicht mehr. Die Datenschutzerklärung nennt OpenAI als Empfänger, Umfang und Rechtsgrundlage.
- OpenAI kann API-Daten bis zu 30 Tage zur Missbrauchserkennung aufbewahren. Wer das nicht will, lässt den Key leer.
- Fehler beim Modell werden mit Code geloggt (`LLM_UNAVAILABLE`, `LLM_TIMEOUT`, `LLM_EMPTY`), nie mit Inhalt; der Antwort-Body von OpenAI wird nicht geloggt, weil er Teile der Anfrage spiegeln kann.
- Das Modell ist per `OPENAI_MODEL` austauschbar, `OPENAI_BASE_URL` erlaubt einen Stub in E2E-Tests.

## Alternatives considered

- **Lokales Modell (Ollama o. ä.).** Hält die Daten auf dem Server, aber die Qualität für diese Aufgabe — ein vollständiger, gut strukturierter Prompt aus losen Notizen — liegt deutlich unter einem großen Reasoning-Modell, und der Server müsste eine GPU bekommen.
- **Key pro Nutzer in den Einstellungen.** Sauberer bei vielen fremden Nutzern, aber mehr UI, ein weiteres Geheimnis in der DB und für eine private Instanz unnötig. Lässt sich später ergänzen, ohne den Endpoint zu ändern.
- **Asynchron mit SSE-Benachrichtigung.** Umgeht Proxy-Timeouts, braucht aber Job-Zustand und einen zweiten Weg für Fehler. Der lange Timeout auf einem einzigen nginx-Pfad ist einfacher.
- **Generierte Prompts als neue Karte statt als Unterpunkt.** Würde die Verbindung zur Quelle verlieren und die Liste füllen.

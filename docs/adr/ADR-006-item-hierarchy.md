# ADR-006: Hierarchie für Clipboard-Einträge (Unterpunkte)
**Status:** Accepted
**Date:** 2026-08-08

## Context
Infoswap ist eine flache Liste von Einträgen. Das trägt den Kern-Use-Case („Information von A nach B", USB-Stick-Ersatz), aber nicht „Idee festhalten und Gedanken darunter sammeln". Zu einer hochgeladenen ZIP lassen sich weder das zugehörige Passwort noch eine Notiz oder ein Screenshot hängen.

Anforderung: Jeder Eintrag kann Unterpunkte bekommen, jeder Unterpunkt wiederum Unterpunkte — dann ist Schluss. Unterpunkte sind **vollwertige Einträge** (TEXT/FILE, dieselben Dateiformate, Verschlüsselung, Thumbnails, Ablaufdatum, Pin, Kopieren). Das bestehende flache Verhalten darf sich nicht verändern.

## Decision

**Adjacency List** auf `ClipboardItem`: eine benannte selbstreferenzielle Relation `parentId` mit `onDelete: Cascade`.

```prisma
parentId String?
parent   ClipboardItem?  @relation("ClipboardItemHierarchy", fields: [parentId], references: [id], onDelete: Cascade)
children ClipboardItem[] @relation("ClipboardItemHierarchy")

@@index([userId, parentId, createdAt])
@@index([parentId])
```

### Tiefenbegrenzung: 3 Ebenen, abgeleitet statt gespeichert
Wurzel = 0, Kind = 1, Enkel = 2. **Keine `depth`-Spalte.** Ein Element `P` darf Kinder aufnehmen, wenn `P.parentId === null || P.parent.parentId === null`. Die Prüfung braucht einen einzigen Query mit `select` (nicht `include` — sonst wird `encryptedContent` des Elternteils mitgeladen).

### Zwei Löschstrategien, explizit vom Aufrufer gewählt
`DELETE /api/items/{id}?strategy=cascade|promote`. Ohne `strategy` **und** mit Kindern antwortet die API `409 ITEM_HAS_CHILDREN` — ein Client, der die Hierarchie nicht kennt, kann keinen Teilbaum versehentlich löschen.

- `cascade` — Teilbaum lesen, in einer Transaktion löschen und Quota dekrementieren, **danach** Dateien unlinken.
- `promote` — in einer Transaktion die **direkten** Kinder auf `item.parentId` umhängen, **dann** das Element löschen. Enkel bleiben an ihren Eltern hängen und rutschen mit.

### Kein Reparenting über die API
`updateItemSchema` kennt `parentId` nicht. Zod strippt unbekannte Keys, damit ist `parentId` **write-once**.

## Invarianten

**Die Tiefengrenze ist per Race nicht verletzbar.** `parentId` ist write-once und `promote` verschiebt Knoten ausschließlich nach oben. Die Tiefe existierender Knoten ist damit monoton nicht-steigend, und die maximale Tiefe nach beliebiger Verschränkung beliebiger Operationen ist die maximale Tiefe nach den Creates. Folge: kein `SELECT … FOR UPDATE`, kein Trigger, keine Revalidierung.

**Promote reduziert die Tiefe eines Teilbaums um genau eins** und kann die Grenze deshalb nie überschreiten.

**Gleicher Besitzer für Eltern und Kind ist app-enforced, nicht DB-enforced.** Jeder Read filtert zusätzlich auf `userId`, und der Create prüft `parent.userId === user.id`. Ein zusammengesetzter FK `(userId, parentId) → (userId, id)` könnte das zur DB-Invariante machen (und `MATCH SIMPLE` würde die Prüfung bei `parentId IS NULL` überspringen), wurde aber verworfen: er würde `userId` über zwei Relationen teilen und mit der bestehenden `users → clipboard_items`-Kaskade interagieren.

## Verifikation gegen echtes Postgres 16
| Test | Ergebnis |
|---|---|
| Wurzel löschen bei 3-Ebenen-Baum | 3 → 0 Zeilen, kaskadiert über beide Ebenen |
| Promote (umhängen, dann löschen) | Kind wird Wurzel, Enkel folgt darunter — Tiefe um eins reduziert |
| Waisen-Check nach beiden Operationen | 0 |
| `users`-Delete bei bestehendem Baum | alles weg, beide Kaskaden komponieren korrekt |

## Alternatives Considered

### Denormalisierte `depth`-Spalte
- **Pro:** Tiefe ohne Join lesbar; `CHECK (depth BETWEEN 0 AND 2)` sieht nach DB-Garantie aus.
- **Contra:** `promote` verschiebt einen **ganzen Teilbaum** — die Spalte müsste für jeden Enkel mitgezogen werden, in derselben Transaktion, in jedem Pfad der je umhängt. Schreib-Amplifikation und dauerhaftes Drift-Risiko. Der Lesevorteil ist null, weil die Tiefe bei Grenze 3 im selben Query ableitbar ist, der den Elternteil ohnehin validiert. Und die vermeintliche Garantie ist illusorisch: ein `CHECK` kann nicht prüfen, dass `depth` zu `parentId` passt (dafür bräuchte es einen Trigger). Man bekäme also eine Spalte, die driften kann, **und** keine Garantie.
- **Entscheidung:** Abgelehnt.

### Closure Table / Materialized Path / `ltree`
- **Pro:** Beliebige Tiefe, effiziente Teilbaum-Queries.
- **Contra:** Bei fest begrenzter Tiefe von 3 ist ein vollständiger Teilbaum mit **zwei** nicht-rekursiven Queries erreichbar. Weder Lesen noch Löschen noch der Cleanup braucht eine rekursive CTE. Eine zweite Tabelle bzw. Pfad-Pflege wäre reiner Overhead.
- **Entscheidung:** Abgelehnt — Adjacency List genügt exakt.

### `onDelete: SetNull` (bzw. weglassen)
- **Pro:** Kinder überleben das Löschen des Elternteils automatisch.
- **Contra:** Das ist der implizite Default für eine optionale Relation und wäre eine **stille** Semantik-Entscheidung: „Elternteil löschen" würde immer „Kinder hochziehen" bedeuten — und beim Löschen eines Kindes der Ebene 1 zum falschen Ziel (Wurzelebene statt Großelternteil). Beide Strategien sollen bewusst vom Nutzer gewählt werden.
- **Entscheidung:** Abgelehnt — `onDelete` bleibt explizit `Cascade`, Promote ist Applikationslogik.

### Separates `Note`-Modell für Unterpunkte
- **Pro:** Klarere Trennung, keine Schema-Änderung an `ClipboardItem`.
- **Contra:** Unterpunkte sollen dieselben Dateien, Verschlüsselung, Thumbnails, Ablaufdaten und Quota-Buchhaltung haben. Ein zweites Modell würde die komplette Upload-, Download-, Thumbnail- und Cleanup-Pipeline duplizieren.
- **Entscheidung:** Abgelehnt.

### Kinder verschachtelt in der API-Antwort / Lazy-Loading beim Aufklappen
- **Contra (verschachtelt):** Jeder bestehende Client-Mutationspfad (optimistisches Einfügen, SSE create/update/delete, Pin-Rollback, `useAutoCopy`) arbeitet auf einem flachen Array. Verschachteln erzwingt deren Neuschreibung bei identischer Payload-Größe.
- **Contra (lazy):** Erzeugt ein SSE-Reconciliation-Problem — ein `item_created` für ein Kind eines zugeklappten, nicht geladenen Elternteils müsste einen Zähler erhöhen ohne einzufügen. Zwei Codepfade, Drift per Konstruktion.
- **Entscheidung:** Flache Antwort mit Wurzeln **plus** deren Nachkommen; der Client baut den Baum in einem `useMemo`. `childCount` kommt als Server-Wahrheit mit und ist die Naht, an der ein späterer Lazy-Umbau rein additiv wäre.

## Consequences
- **Flaches Verhalten unverändert:** Bestehende Zeilen haben `parentId = NULL` und sind damit Wurzeln. Die Migration ist auf PG 11+ eine Metadaten-Operation (`ADD COLUMN` nullable ohne Default, kein Table-Rewrite).
- **`[parentId]`-Index ist Pflicht, nicht Optimierung:** Die FK-Kaskade sucht mit `WHERE parentId = $1` ohne `userId`; der zusammengesetzte Index kann das nicht bedienen.
- **Dateilöschung bleibt nicht-transaktional.** Reihenfolge ist jetzt DB-zuerst-dann-Dateien: verwaiste Bytes auf der Platte (unsichtbarer Müll, offline abgleichbar) sind besser als eine Zeile ohne Ciphertext (sichtbare Korruption bei Download/Thumbnail). Ein Reconcile-Skript für `storageUsed` und unreferenzierte Dateien ist als Follow-up notiert.
- **`cleanup-expired` muss Teilbäume expandieren.** Läuft ein Elternteil ab, räumt der FK-Cascade die Kinderzeilen ab — deren Dateien und Quota-Anteile aber nicht. Dieser Bug entsteht **durch** diese Migration und wird mit ihr behoben.
- **Ablaufdatum wird nicht geklammert.** Ein Kind darf später ablaufen als sein Elternteil; läuft das Elternteil zuerst ab, stirbt das Kind per Kaskade mit. Ein Clamp würde bedeuten, dass `PATCH expiresAt` am Elternteil alle Kinder nachklammern müsste.
- **`_count.clipboardItems`** in `admin/users` und `settings/profile` zählt Unterpunkte mit — die angezeigte „Einträge"-Zahl steigt.
- **Soft-Limit 20 Kinder pro Eintrag** (422 `MAX_CHILDREN_EXCEEDED`). Zwei parallele Tabs können auf 21 kommen; harte Durchsetzung bräuchte `FOR UPDATE` auf dem Elternteil und ist für eine UX-Grenze unverhältnismäßig.
- **SSE:** `item_updated` trägt zusätzlich `parentId` und `title`. Promote emittiert ein `item_updated` pro hochgezogenem Kind plus ein `item_deleted`; der Client merged per Spread und braucht dafür keine Änderung.

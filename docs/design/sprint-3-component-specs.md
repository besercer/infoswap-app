# Component Design Specs — Sprint 3 UX Power-Up
**Date:** 2026-03-17
**Status:** Ready for Implementation

## 1. Multi-File-Upload Queue

### Layout
```
┌─────────────────────────────────────────────┐
│  📎 Dateien hochladen  [oder hierher ziehen] │  ← Drop-Zone (bestehend, erweitert)
└─────────────────────────────────────────────┘

Upload-Queue (erscheint unterhalb, wenn Uploads aktiv):
┌─────────────────────────────────────────────┐
│  foto.jpg              ████████░░░  78%     │
│  dokument.pdf          ██████████  ✓ Fertig │
│  zu-gross.zip          ✗ Datei zu groß      │  ← Fehler-State (rot)
└─────────────────────────────────────────────┘
```

### Component State Matrix: UploadQueueItem

| State | Visuelles Signal | Tailwind Classes |
|-------|-----------------|------------------|
| **Queued** | Grau, wartend | `text-muted-foreground` |
| **Uploading** | Fortschrittsbalken, Prozent | `bg-primary` Progress-Bar |
| **Success** | Grüner Check, kurz sichtbar (2s), dann fade-out | `text-green-600 dark:text-green-400` |
| **Error** | Rote Fehlermeldung, Retry-Button | `text-destructive`, `border-destructive/30` |

### Progress Bar Spec
- Höhe: `h-2` (8px), `rounded-full`
- Track: `bg-secondary`
- Fill: `bg-primary`, Breite = Prozent
- Animation: `transition-all duration-300 ease-out`
- A11y: `role="progressbar"`, `aria-valuenow`, `aria-valuemin="0"`, `aria-valuemax="100"`
- Anzeige-Delay: 150ms (verhindert Flicker bei schnellen Uploads)

### Drop-Zone Erweiterung
- Bestehende Drop-Zone bleibt, aber akzeptiert jetzt `multiple`
- Drag-Over: `bg-primary/10 ring-2 ring-primary/30 border-dashed` (bestehend)
- Drag-Over mit Dateien: Zusätzlich Text "X Dateien loslassen"
- Touch/Mobile: `<input type="file" multiple accept="...">` — nativer Picker

### Interaction Flow
1. User wählt/dropt Dateien → Queue erscheint mit `animate-in` (fade + slide-down, 200ms)
2. Uploads starten sofort (max 3 parallel)
3. Jede Datei zeigt individuellen Fortschritt
4. Erfolg: Check-Icon, nach 2s aus Queue entfernen (fade-out 150ms)
5. Fehler: Bleibt in Queue mit Retry-Button
6. Alle fertig + keine Fehler: Queue verschwindet (fade-out 200ms)

---

## 2. Datei-Vorschau / Thumbnails

### Layout in ClipboardItem
```
Bestehend (FILE):                    Neu (FILE mit Preview):
┌──────────────────────────┐        ┌──────────────────────────────┐
│ 📄  dokument.pdf  12KB  │        │ ┌────────┐                   │
│           [⬇] [📌] [🗑] │        │ │  IMG   │ foto.jpg  2.4MB  │
└──────────────────────────┘        │ │ thumb  │       [⬇] [📌] [🗑]│
                                    │ └────────┘                   │
                                    └──────────────────────────────┘

Text-Preview:                        Kein-Preview (Icon):
┌──────────────────────────────┐    ┌──────────────────────────────┐
│ 📝  notes.txt  1.2KB        │    │ 📦  archiv.zip  45MB         │
│ ┌──────────────────────────┐ │    │              [⬇] [📌] [🗑]  │
│ │ Erste Zeile des Texts... │ │    └──────────────────────────────┘
│ │ Zweite Zeile...          │ │
│ │ Dritte Zeile...          │ │
│ └──────────────────────────┘ │
│              [⬇] [📌] [🗑]  │
└──────────────────────────────┘
```

### Thumbnail Spec
- **Bild-Thumbnail:** Max `w-32 h-24` (128x96px), `object-cover`, `rounded-md`
- **Text-Snippet:** `bg-muted/50 rounded-md p-2 text-xs font-mono`, max 3 Zeilen, `line-clamp-3`
- **Typ-Icon (Fallback):** Bestehende Lucide Icons, `w-10 h-10 text-muted-foreground`

### Component State Matrix: FilePreview

| State | Visuelles Signal | Implementierung |
|-------|-----------------|-----------------|
| **Loading** | Skeleton-Placeholder | `bg-muted animate-pulse rounded-md w-32 h-24` |
| **Loaded (Bild)** | Thumbnail sichtbar | `<img>` mit `object-cover`, fade-in 200ms |
| **Loaded (Text)** | Snippet sichtbar | `<pre>` mit `line-clamp-3` |
| **Error/Unsupported** | Typ-Icon Fallback | Lucide Icon (FileText, FileVideo, FileArchive, File) |

### MIME → Icon Mapping
| MIME | Lucide Icon | Preview-Typ |
|------|-------------|-------------|
| image/* | `ImageIcon` | Thumbnail |
| image/svg+xml | `FileCode` | Inline SVG |
| text/*, application/json | `FileText` | Text-Snippet |
| application/pdf | `FileText` | Icon only |
| video/* | `FileVideo` | Icon only |
| application/zip | `FileArchive` | Icon only |
| Sonstiges | `File` | Icon only |

### Lazy Loading
- Thumbnails laden nur wenn im Viewport (`loading="lazy"` oder Intersection Observer)
- Skeleton bis geladen → Bild fade-in (`opacity-0 → opacity-100`, 200ms)

---

## 3. Auto-Sync SSE Feedback

### Visuelles Feedback für eingehende Sync-Events

**Neues Item erscheint (von anderem Gerät):**
- Item wird oben in der Liste eingefügt
- Eingangs-Animation: `animate-in` — fade + slide-down, 300ms ease-out
- Kurzer Highlight: `bg-primary/5` für 2s, dann fade zu normal (1s)
- Kein Toast/Notification (wäre zu aufdringlich bei häufiger Nutzung)

**Item gelöscht (von anderem Gerät):**
- Ausgangs-Animation: fade-out + collapse, 200ms ease-in
- Höhe animiert sich zu 0 (smooth, keine Layout-Sprünge)

**Item aktualisiert (Pin/Unpin von anderem Gerät):**
- Subtiler Flash: `bg-primary/5` für 1s
- Bei Pin-Änderung: Item bewegt sich an neue Position (sortiert)

### Connection-Status-Indicator
```
Header-Bereich (neben User-Info):
┌─────────────────────────────────┐
│  Infoswap    [●] Live    [👤]  │  ← Grüner Dot = verbunden
│  Infoswap    [○] ...     [👤]  │  ← Grauer Dot = reconnecting
└─────────────────────────────────┘
```

| SSE-Status | Visuelles Signal | Tailwind |
|------------|-----------------|----------|
| **Connected** | Grüner Punkt, "Live" | `bg-green-500 w-2 h-2 rounded-full` + pulse animation |
| **Reconnecting** | Grauer Punkt, animiert | `bg-muted-foreground w-2 h-2 rounded-full animate-pulse` |
| **Disconnected** | Kein Indicator (App funktioniert weiter, nur ohne Live-Updates) | — |

### `prefers-reduced-motion` Anpassungen
- Eingangs-Animation: Nur Opacity, kein Slide
- Highlight: Sofort an/aus, kein Fade
- Pulse auf Connection-Dot: Deaktiviert
- Progress-Bar: Keine transition, springt direkt

---

## Shared Animation Tokens (für Sprint 3)

Alle neuen Animationen nutzen diese konsistenten Werte:

```css
/* Bereits in globals.css oder als Tailwind-Erweiterung */
--duration-fast: 150ms;    /* Hover, Exit */
--duration-normal: 200ms;  /* Fade, Color */
--duration-slow: 300ms;    /* Enter, Slide */
--ease-out: cubic-bezier(0.16, 1, 0.3, 1);   /* Entry */
--ease-in: cubic-bezier(0.55, 0, 1, 0.45);    /* Exit */
```

| Animation | Duration | Easing | Eigenschaft |
|-----------|----------|--------|-------------|
| Item Enter (SSE) | 300ms | ease-out | opacity, transform(translateY) |
| Item Exit (Delete) | 200ms | ease-in | opacity, height |
| Queue Enter | 200ms | ease-out | opacity, transform(translateY) |
| Queue Item Success Exit | 150ms | ease-in | opacity |
| Thumbnail Fade-In | 200ms | linear | opacity |
| Highlight Fade | 1000ms | linear | background-color |
| Progress Bar | 300ms | ease-out | width |

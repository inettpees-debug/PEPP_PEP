PEPP App Redesign — Handoff Document
====================================
Datum: 25. Juli 2026
Session-Fokus: Die PEPP-App (`PEPP_html`) visuell auf das Niveau der
Landing-Page heben — gleiche Markenidentität (Warm Editorial,
Fraunces + DM Sans, Coral/Cream/Ink), gleiche Token-Architektur.

**Vorgänger-Doku:** `Handoff PEPP - Gemini.pdf` (die App selbst —
Algorithmus, Supabase-Anbindung, UI-Polishing der Pläne).
**Parallel-Doku:** `pepp-landing/Handoff_Landing.md` (die Landing-Page,
die das visuelle Vorbild liefert).

Dieses Dokument behandelt **nur** das Re-Design der App aus dieser
Session. Algorithmus und Logik sind **unverändert**.

---

### 1. Was gebaut wurde — Überblick

Die App bestand aus 7 eigenständigen `.html`-Dateien, jede mit eigenem
`<style>`-Block, eigenem `<script>`, hardcodeden Hex-Farben
(iOS-Blau `#007AFF`, Grau `#f4f4f9`) — das Gegenteil der sauberen
Token-Architektur der Landing-Page.

Diese Session bringt die App auf denselben visuellen Standard:

- **Eine geteilte `pepp.css`** mit dem kompletten 3-Layer-Token-System
  der Landing-Page (Brand Primitives → Semantic Tokens → Components),
  verlinkt von allen 7 Seiten.
- **Fraunces + DM Sans** via Google Fonts auf jeder Seite.
- **Korallene Pill-Buttons**, korallener Logo-Header (sticky, blurred),
  korallenes SVG-Favicon, Status-Badges als semantische Klassen.
- **Alle JS-seitigen Inline-Farb-Literale im Chrome** durch Klassen
  ersetzt (Badges, Modal-Buttons, Monats-Titel).
- **Die Dienstplan-Tabellen (`.excel-*`) und Zellfarben bleiben exakt
  erhalten** — der Papier-PEP-Look ("Blau = Arbeit, Grün = Urlaub/Krank")
  als dokumentierter *Wiedererkennungswert* ist unangetastet.

---

### 2. Datei-Map (neu und geändert)

| Datei | Status | Rolle |
|---|---|---|
| `pepp.css` | NEU | Geteiltes Stylesheet — 3-Layer-Token-System + alle App-Chrome-Komponenten + (bewahrte) `.excel-*`-Papierschein-Regeln |
| `assets/logo.webp` | NEU | Kopie des Korall-Wortmarke aus der Landing-Page (10.7 KB) |
| `index.html` | GEÄNDERT | Portal — volles Landing-Treatment: Logo-Header, Fraunces-Hero mit `.hl`, 4 SVG-Feature-Cards (kein Emoji mehr) |
| `persoenlicher_plan.html` | GEÄNDERT | Chrome-Restyle; `<style>` entfernt; JS-Badges → Klassen |
| `wuensche.html` | GEÄNDERT | Chrome-Restyle; Badge-/Pay-Hint-/Modal-Logik auf Klassen umgestellt |
| `chefin.html` | GEÄNDERT | Chrome-Restyle; Status-Badges + Wunsche-Liste → Klassen |
| `admin.html` | GEÄNDERT | Chrome-Restyle; Modal/Monats-Titel → Klassen; Editor-Chrome |
| `mobile.html` | GEÄNDERT | Chrome-Restyle; Log-Console auf Dark-Ink + gedämpftes Korall/Grün umgestellt |
| `import_tool.html` | GEÄNDERT | Chrome-Restyle; Log-Console umgestellt |

---

### 3. Architektur — Design-Tokens (gleiche wie Landing)

```
Layer 1: Brand Primitives   --coral, --cream, --ink …         (Aussehen)
Layer 2: Semantic Tokens    --color-primary, --color-text …    (Bedeutung)
Layer 3: Components         referenzieren nur Semantic Tokens
```

**Rebrand-Pfad:** eine Zeile in Layer 1 ändern (z. B. `--coral: #EB7556`
→ `#C75B3F`). Alle 7 Seiten aktualisieren automatisch.

Die Token-Werte sind **byte-identisch** mit `pepp-landing/style.css`
(dasselbe Canva-Brand-Kit). Vollständige Token-Referenz siehe
`pepp-landing/README.md` §4b und `pepp-landing/style.css` Zeilen 13–123.

`pepp.css` ergänzt das Landing-System um **App-spezifische Komponenten**,
die alle nur `--color-*` Semantic Tokens nutzen (niemals Primitives):

- **Buttons:** `.btn` (Pill, weight 700, lift -2px), `.btn-primary`
  (Korall + `--shadow-primary` Glow), `.btn-ghost`, `.btn-success`,
  `.btn-warning`, `.btn-danger`. Plus Legacy-Klassen (`.btn-logout`,
  `.btn-small`, `.btn-publish`, `.btn-cleanup`, `.btn-action`,
  `.btn-delete`) als semantische Mapper, damit bestehendes Markup/JS
  unverändert funktioniert.
- **Default-`<button>`** (ohne Klasse): wird automatisch zum brand-primären
  Pill-Button — jeder bestehende `onclick="..."` funktioniert weiter.
- **Forms:** 1.5px Border, Focus → Korall + `--color-focus-ring` Glow.
- **Stat-Cards / Shift-Cards / Wunsch-Cards** mit Korall-Akzentbordern.
- **Tabs** (`.tab`, `.tab-btn.active`) mit Korall-Unterstrich/-Fill.
- **Status-Badges:** `.badge`, `.badge-gleitzeit`, `.badge-angefragt`,
  `.badge-aufboerse`, `.badge-sperre`, `.badge-ja`, `.badge-nein`.
- **Modal:** `#custom-modal`, `.modal-content` (`--radius-lg`, `--shadow-lg`).

---

### 4. Was bewusst UNVERÄNDERT blieb (Wichtig!)

Diese Entscheidung wurde mit dem Nutzer abgestimmt und ist **verbindlich**
für künftige Änderungen:

1. **Alle Logik/Algorithmus-Functions** — `generierePlan`,
   `veroeffentlichePlan`, `bestimmeBezahlt`, Genehmigungs-Logik,
   `berechneWochen`, PDF/Excel-Exporte. Unangetastet.
2. **Schicht-Zellfarben-Maps** — `farben` (in `admin.html` und
   `persoenlicher_plan.html`), `EXPORT_FARBEN`. Pixel-identisch.
3. **Inline-Zellfarb-Anwendung** — `bgStyle`/`cellStyle` in
   `admin.html` (Editor) und `persoenlicher_plan.html` (Team-Plan).
4. **Die `.excel-*`-Tabellenklassen** — Titel-Reihe grün `#107c41`,
   Header `#f3f2f1`, Name-Spalte `#f9f9f9`, Zell-Borders.
   Bewahrt in `pepp.css` unter dem Header
   *"PAPER-SLIP SCHEDULE TABLE — PRESERVED VERBATIM"*.
5. **Die Legende** (`farb-feld`-Swatches) und jsPDF/SheetJS-`fillColor`-
   Werte in den Export-Functions — bleiben pixel-identisch.

**Grund:** Der Papier-PEP-Look ("Blau = Arbeit, Grün = Urlaub/Krank")
ist dokumentierter *Wiedererkennungswert* für das Team. Eine
Korall/Cream-Retune der Zellen würde diesen brechen.

---

### 5. JS-seitige Anpassungen (nur Präsentation)

Inline-Farb-Literale in JS-Strings wurden durch Klassen ersetzt —
keine Logikänderung:

| Datei | Stelle | Vorher → Nachher |
|---|---|---|
| `chefin.html` | Genehmigungs-Badges | `style="background:#e2d9f3…"` → `.badge-gleitzeit/-aufboerse/-angefragt` |
| `chefin.html` | Wünsche-Liste | Bezahlt/Sperre-Spans → `.badge-ja/-nein/-sperre`; `rowStyle` → `.row-sperre` |
| `persoenlicher_plan.html` | Tauschbörse | Gleiche Badge-Klassen; `.btn-action` mit `#6c757d` → `.btn-ghost` |
| `persoenlicher_plan.html` | Tausch-Karte | `border-left-color: #ffc107` → `.schicht-card.is-pending` |
| `wuensche.html` | Wunsch-Typ-Badge | `badgeStyle`-String → `.badge-ja/-nein` |
| `wuensche.html` | Pay-Hint | JS-setzt `#e6f4ea`/`#fff3cd` → `className = 'badge-ja'/'badge-nein'` |
| alle Tool-Seiten | Modal-Buttons | `background:#6c757d/#007AFF` → `.btn-ghost/.btn-primary` |
| `admin.html` | Monats-Titel | `color:#007AFF` → `.hl` |
| `chefin.html` | `color:#999` Hints | `.faint`-Klasse |

`.row-sperre` (rote Zeile bei Urlaubs-Sperre) wurde neu in `pepp.css`
definiert und ersetzt das frühere inline `style="background:#fff5f5;"`.

---

### 6. Was wir geprüft haben (Verifikation)

- **JS-Syntax:** alle 6 inline `<script>`-Blöcke parsen sauber
  (node Function-Konstruktor, keine Errors).
- **HTTP:** alle 7 Seiten + `pepp.css` + `assets/logo.webp` → 200 OK
  (lokaler `python3 -m http.server`).
- **Verlinkung:** `pepp.css` und `assets/logo.webp` in allen 7 Seiten
  referenziert.
- **Keine Chrome-Reste:** kein `#007AFF`/`#f4f4f9`/`#0056b3`/`#6c757d`
  mehr im Chrome (nur noch in den bewahrten Zellfarb-Maps/Legende).
- **Visuell (Headless-Chrome-Screenshots):** Portal, Wuensche-Login und
  Admin-Login rendern sauber — Korall-Pill-Buttons, Cream-Canvas,
  Fraunces-Headlines, Korall-Logo-Header, nichts unstyled oder kaputt.

**Nicht visuell geprüft:** die eingeloggten Dashboard-Zustände und der
Dienstplan-Editor (erfordern Supabase-Session). Empfohlener manueller
Klick-Test: Login → Tabellen rendern → Zellfarben gegen Papier-PEP
abgleichen → Export (PDF/Excel) prüfen.

---

### 7. Deployment

Unverändert zur Vorgänger-Doku: statische Assets via **Cloudflare
Wrangler** (`wrangler.jsonc`, Projektname `pepp-pepp`). Kein Build-Step.
`wrangler deploy` pusht alle Dateien inkl. neuem `pepp.css` und
`assets/logo.webp`.

---

### 8. Kurzusammenfassung

Die PEPP-App spricht jetzt dieselbe visuelle Sprache wie die Landing-Page:
dasselbe 3-Layer-Token-System, dieselben Schriften, dieselbe Palette —
umgesetzt über **eine geteilte `pepp.css`**. Alle Chrome-Elemente
(Header, Buttons, Tabs, Forms, Badges, Modal) sind markenkonform;
alle JS-seitigen Inline-Farben im Chrome wurden durch semantische Klassen
ersetzt. Die dienstplan-spezifischen Tabellen und Zellfarben bleiben als
dokumentierter *Wiedererkennungswert* exakt erhalten. Die wiederkehrende
Thematik war **Design-System-Konsistenz ohne Logik-Risiko**:
jede Änderung war rein präsentational, keine Algorithmus- oder
Export-Logik wurde berührt.

---

### 9. Mögliche nächste Schritte (Vorschläge)

- **PNG → SVG-Logo** in `assets/` (saubereres Skalieren, kein Halo-Rand
  auf dunklem Untergrund) — sobald Canva einen transparenten SVG-Export
  liefert. Siehe `Handoff_Landing.md` §4.
- **Login-Masken visuell abrunden** (Logo im Login-Card, Eyebrow-Label)
  — momentan nur Standard-Chrome.
- **Scroll-Reveal / Mikro-Interaktionen** bewusst *nicht* eingebaut
  (Werkzeuge sollen ruhig und funktional bleiben). Falls gewünscht:
  Landing's `script.js` IntersectionObserver portieren.
- **Backups aufräumen** — die `.bak.paketN`-Dateien im Root sind
  Dev-Meilensteine und können archiviert/gelöscht werden.
- **`assets/`-Ordner** könnte künftig auch das SVG-Icon-Set und
  eventuelle App-Screenshots für die Landing-Hero aufnehmen.

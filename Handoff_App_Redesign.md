PEPP App — Handoff Document
============================
Datum: 11. August 2026 (komplette Überarbeitung)
Letzte Session: Algorithmus-Fixes, Multi-Tenancy, Dashboard-Redesign,
Dark Mode, Sidebar, Brand-Profile, Freie Schichtzeiten, Bereichs-Planung.

**Vorgänger-Doku:** Ursprünglich vom 25. Juli 2025 (nur CSS-Redesign).
Dieses Dokument ersetzt jene Version vollständig und beschreibt den
**aktuellen Stand der gesamten PEPP-App**.

**Parallel-Dokus:**
- `pepp-landing/Handoff_Landing.md` — die Marketing-Landing-Page.
- `pepp-landing/Handoff_Newsletter.md` — Newsletter + MailerLite.
- `FEATURE_INVENTAR.md` — was existiert / fehlt / geplant ist.
- `DIAGNOSE_AUGUST.md` — LOFT-vs-PEPP August-Vergleich + Lücken.
- `MIGRATION_HIERARCHIE.md` — Multi-Tenancy-Konzept (Vollversion).
- `SUPABASE_CHECKLISTE.md` — ausführbare SQL-Blöcke für Supabase.
- `SEPTEMBER_TEST.md` — Leitfaden für den September-Algorithmus-Test.

---

### 1. Überblick — was PEPP heute ist

Die PEPP-App (`PEPP_html/`) ist ein statisches HTML/CSS/JS-Projekt (ohne
Framework, ohne Build-Step), das auf Cloudflare Pages deployed wird.
Sie besteht aus 7 Seiten:

| Datei | Rolle |
|---|---|
| `index.html` | Portal — Link-Hub zu allen Tools |
| `persoenlicher_plan.html` | Mitarbeiter-Sicht: Teamplan, Mein Plan, Tauschbörse, Exporte |
| `wuensche.html` | Mitarbeiter-Sicht: Urlaubs-/Abwesenheits-Wünsche eintragen |
| `chefin.html` | Geschäftsführung: Dashboard mit Genehmigungen, Team, Kalender |
| `admin.html` | Planungs-Cockpit: Algorithmus, Editor, Plan-Ansicht, Veröffentlichen |
| `mobile.html` | Legacy: mobiler Plan-Generator (ohne Login, nicht RLS-kompatibel) |
| `import_tool.html` | Legacy: Daten-Import (ebenfalls ohne Login) |

Backend: **Supabase** (PostgreSQL + Auth + RLS).
Tabellen: `Mitarbeiter`, `Dienstplan`, `Wuensche`, `Besondere_Tage`,
`Schicht_Anfragen`, `Mandanten`, `Filialen`, `Bereiche`,
`Mitarbeiter_Bereiche`, `BereichsBedarf`, `user_mandant`, `BrandProfile`.

---

### 2. Design-System (`pepp.css`)

Die App nutzt ein **3-Layer-Token-System** (identisch zur Landing-Page):

```
Layer 1: Brand Primitives   --coral, --cream, --ink …         (Aussehen)
Layer 2: Semantic Tokens    --color-primary, --color-text …    (Bedeutung)
Layer 3: Components         referenzieren nur Semantic Tokens
```

**Rebrand-Pfad:** eine Zeile in Layer 1 ändern → alle Seiten aktualisieren.

#### Neue CSS-Komponenten (seit Juli 2025):

- **DASHBOARD TILES** — KPI-Stat-Karten (`.dashboard-grid` + `.stat-card`),
  Aktions-Kacheln (`.dash-tile`), View-Wechsel (`.dash-view` + `.is-hidden`).
  Back-Links (`.back-link`), Header (`.dash-header`).
- **SIDEBAR-LAYOUT** — App-Shell (`.app-shell` Grid), persistente linke
  Navigation (`.sidebar`, `.sidebar-link`, `.sidebar-title`), Mobile-Drawer
  (Hamburger + Overlay), Count-Badges (`.count-badge`).
- **DARK MODE** — `[data-theme="dark"]` überschreibt Layer-2-Token;
  Papier-PEP-Tabelle (`.excel-*`) bleibt hell als „Insel";
  Theme-Toggle im Header (Sonne/Mond), `localStorage`-Persistenz.
- **BRAND-VARIABLEN** — `--excel-titelzeile`, `--excel-header`, `--excel-namecol`
  als CSS-Variablen, die vom Brand-Profil-Loader gesetzt werden.
- **Button-Fix** — Catch-all-Selector `button:not([class])` statt hoher
  Spezifität; verhindert, dass Variant-Buttons (`.btn-success`, `.btn-delete` etc.)
  vom Default-Button-Style überdeckt werden.
- **`.hl` nicht mehr kursiv** — brand-highlight als `font-weight: 600`.
- **Logo-Fix** — `aspect-ratio: 1692/438` + `object-fit: contain` statt
  HTML `width`/`height`-Attribute (verhindert Layout-Shift).

---

### 3. Authentifizierung & Multi-Tenancy

#### Login
- **E-Mail-Login** (Supabase Auth) auf allen Tool-Seiten.
- ~~PIN-Login~~ — **entfernt** (Phase 2a). War eine Fake-Session ohne
  Auth-Token, die RLS umging. Mitarbeiter nutzen jetzt E-Mail-Accounts
  (für den Pilot als Pseudo-E-Mails `vorname@pepp-loft.de` angelegt).
- ~~Selbst-Registrierung~~ — **entfernt**. Onboarding nur durch Chefin
  (aktuell manuell via Supabase Dashboard; später Edge Function).

#### Multi-Tenancy (Row-Level-Security)
- **RLS aktiv** auf allen Fachtabellen.
- Policy pro Tabelle: `mandant_id = public.mandant_id()`.
- `public.mandant_id()` liest den Mandanten aus `user_mandant`
  (User↔Mandant-Zuordnungstabelle).
- Jeder INSERT schreibt `mandant_id` (in allen 4 App-Dateien umgesetzt).
- **Isolation getestet:** Laden A kann Laden B nicht sehen.

#### Mandanten-Hierarchie
```
Mandant (Tenant) → Filiale (Store) → Bereich (Room/Workstation)
```
- `Mandanten`, `Filialen`, `Bereiche` angelegt.
- `Mitarbeiter_Bereiche` (M:M) — ein MA kann in mehreren Räumen arbeiten.
- `BereichsBedarf` — pro Raum × Wochentag × Code → Anzahl (noch leer;
  Fallback auf globale `bedarfMatrix`).

---

### 4. Chefin-Dashboard (`chefin.html`)

Komplett neu strukturiert (Session August 2026):

- **Sidebar-Layout** — persistente linke Navigation mit 4 Sektionen:
  Übersicht / Genehmigungen / Team / Kalender.
- **Übersicht** — 4 KPI-Stat-Karten (Anfragen, Wünsche, Team, Events),
  live aus den geladenen Daten.
- **Genehmigungen** — Tauschanfragen + Gleitzeit, mit Badges.
- **Team** — 16-Feld-Formular (inkl. Wochenmuster, Räume/Bereiche),
  MA anlegen + **ändern** (Bearbeiten-Funktion), MA-Tabelle mit Reihenfolge.
- **Kalender** — Wünsche & Urlaube (GF kann eintragen, Krank-Erkennung
  aus Grund-Text) + Besondere Tage/Events.
- **GF-Wunsch-Eintragung** — `bestimmeBezahlt()` erkennt Urlaub/Krank
  automatisch aus dem Grund-Text (EFZG-konform).
- **Mobile** — Sidebar wird Drawer (Hamburger-Button).

---

### 5. Planungs-Cockpit (`admin.html`)

- **Sidebar-Layout** — Aktionen (Generieren/Veröffentlichen) + Ansicht/Bearbeiten.
- **Algorithmus** — 4 Phasen: Muster → Caps → Lücken → Samstag-Min.
- **Algorithmus-Fixes (seit August):**
  - `unbesetzteSchichten` werden erfasst + als Warnung ausgegeben (Lücke E1).
  - `darf_ueberstunden` wird strikt erzwungen (Lücke E2).
  - Wochenmuster wird hart respektiert — freie Tage bleiben frei (Lücke C).
  - Profil-Eligibility — VOLL-MA bekommt keine NACHMITTAG etc.
  - `MAX_TAGE_AM_STUECK` — ArbZG-konform (Default 6), GF-konfigurierbar.
- **Editor** — Dropdowns zeigen echte Uhrzeiten (`10:00–18:30 (8,0h)` statt
  „VOLL"); pro Zelle optionale `type=time`-Inputs für individuelle Zeiten
  (Phase 4 Gap D).
- **`std_ignorieren`** — Reserve-MA (Heike, Eva & Alfons) summieren 0 Stunden.
- **SONDER-Schichtcode** — für Pause/ORDER/Sonderaufgaben (zählt 0h).
- **Veröffentlichen** — Diff-basierter Merge (Insert/Update/Delete), schreibt
  `mandant_id`, `filiale_id`, `uhrzeit_von`, `uhrzeit_bis`.

---

### 6. Mitarbeiter-Selbstbedienung (`persoenlicher_plan.html`)

- **Teamplan** — Excel-Stil, zeigt individuelle Uhrzeiten (wenn gesetzt).
- **Mein Plan** — kommende Schichten, Zeitkonto-Dashboard.
- **Tauschbörse** — offene Schichten mit **Best-Fit-Matching**:
  - `passtdAlsKandidat` prüft Eligibility (Wünsche, `darf_ueberstunden`,
    Doppelbelegung, Minijob-Cap).
  - Top-Kandidaten als „💡 Passt"-Badge markiert.
  - Phase 5: MAs mit Bereichszuordnung werden bevorzugt (Bonus-Sortierung).
- **Wünsche** — freie Uhrzeiten statt G/V/N-Dropdown (phase 4):
  `uhrzeit_von`/`uhrzeit_bis` im Insert, `typ` automatisch abgeleitet.
- **Krank-im-Urlaub** — nachträglicher `[KRANK]`-Wunsch überschreibt URLAUB.
- **Exporte** — PDF (jsPDF) + Excel (SheetJS), zeigen individuelle Uhrzeiten.
- **Bugfix:** `schichtAbgeben` setzt jetzt `typ: 'TAUSCH'`.

---

### 7. Brand-Design-Profil

- `BrandProfile`-Tabelle (pro Mandant) steuert Kalenderfarben:
  `farb_arbeit`, `farb_urlaub_krank`, `farb_gleitzeit`, `farb_feiertag`,
  `farb_titelzeile`, `farb_header`, `firmenname`, `logo_url`.
- **PEPP-Standard-Fallback**, falls kein Profil liegt.
- **Loader** (`ladeBrandDesign()`) in admin, chefin, persoenlicher_plan.
- Setzt CSS-Variablen (`--excel-titelzeile`, `--excel-header`).
- `EXPORT_FARBEN` + Teamplan-`farben` nutzen Profil-Werte.
- Editor-Hilfsfarben (admin: e6f7ff etc.) bleiben unangetastet (UI, nicht Brand).

> ⚠️ Dieser Rollout hebt die frühere Regel „Papier-PEP-Farben bewusst
> unverändert" (`Handoff_App_Redesign.md` §4, alte Version) auf.
> Lofts Farben sind als Standard-Profil gesichert → kein Verlust.

---

### 8. Bewusst unverändert (Wiedererkennungswert)

Trotz Brand-Profil-Rollout bleibt die **Dienstplan-Tabelle** (`.excel-*`)
im Dark Mode hell (als „helle Insel") — der Papier-PEP-Look als
Dokumentierter *Wiedererkennungswert* für das Team hat Vorrang vor
Dark-Mode-Anpassung der Tabelle.

---

### 9. Schicht-Code-System

PEPP kennt folgende Codes:

| Code | Uhrzeit | Stunden | Farbe (Standard) |
|---|---|---|---|
| VOLL | 10:00–18:30 | 8,0 | Blau `#9bc2e6` |
| NACHMITTAG | 13:00–18:30 | 5,5 | Blau |
| FLEXIBEL | 10:00–15:00 | 5,0 | Blau |
| SAMSTAG | 10:00–18:30 | 8,0 | Blau |
| SAMSTAG_KURZ | 12:00–18:00 | 6,0 | Blau |
| NOTFALL | Joker | 5,0 | Blau |
| SONDER | Sonderaufgabe | 0,0 | Grau `#d0cece` |
| URLAUB | Bezahlt Frei | 8,0 | Grün `#a9d08e` |
| KRANK | Bezahlt Frei | 8,0 | Grün |
| FEIERTAG | Bezahlt Frei | 8,0 | Grün |
| GLEITZEIT | Frei | 0,0 | Grau `#d0cece` |

Zusätzlich: optionale `uhrzeit_von`/`uhrzeit_bis` für individuelle Zeiten.

> ⚠️ Diese Maps sind in ~8 Duplikaten über die Dateien verstreut
> (`schichtStunden`, `stundenWerte`, `EXPORT_STUNDEN`, `stundenMap`,
> `seedStunden`, `kuerzel`, `zeiten`, `schichtNamen`). Eine
> Konsolidierung auf eine Single-Source-of-Truth steht noch aus.

---

### 10. Was noch offen ist (Roadmap)

Siehe `FEATURE_INVENTAR.md` §0 für die komplette Übersicht. Kurz:

**Strang B (Backend — noch nicht umgesetzt):**
- Chefin-Einladungs-Feature (Edge Function `invite-employee`).
- E-Mail-Benachrichtigungen (Phase 3).

**Verifikation:**
- September-Algorithmus-Test (Phase 1a) — muss gegen echte LOFT-Daten laufen.

**Sonstiges:**
- Test-Infrastruktur (nur `node --check`, keine automatisierten Tests).
- `mobile.html` / `import_tool.html` sind Legacy ohne Login + RLS.
- `Besondere_Tage` PK auf `(datum, mandant_id)` geändert (SQL ausführbar).

---

### 11. Deployment

Unverändert: statische Assets via **Cloudflare Wrangler**
(`wrangler.jsonc`, Projektname `pepp-pepp`). Kein Build-Step.
`wrangler deploy` pusht alle Dateien.

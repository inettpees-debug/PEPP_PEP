# PEPP — Migrations-Konzept: Volle Hierarchie (Mandant → Filiale → Bereich) + RLS

> Stand: 2. August 2026 · Konzept (nicht: ungetester Code).
> Ziel: **Datenisolation** — „Laden A" sieht niemals Daten von „Laden B".
> Heute: kein Tenant-/Store-/Bereichs-Feld irgendwo (überprüft: 72 Queries über
> 6 HTML-Dateien sind alle **unscoped**). Implizit Einzel-Filiale.

Dieses Dokument liefert ausführbare SQL-Skripte, eine Query-Umbauliste pro Datei,
RLS-Policy-Templates, die Algorithmus-Anpassung sowie eine Schrittfolge mit
Rollback. Auszuführen/testen von jemandem mit Supabase-Zugriff.

---

## 1. Ziel-Hierarchie

```
Mandant (Tenant)   — „PEPP loft", „Boutique X"   (oberste Isolationseinheit)
  └─ Filiale       — „loft München", „loft Berlin" (optional 1:N)
       └─ Bereich  — „Cafe", „Laden", „Friseursalon" (Arbeitsplätze, #5)
```

- **Mandant** = harte Isolation via RLS (Kern von #6).
- **Filiale** = logische Gruppierung; bei Einzel-Filiale pro Mandant vereinfachbar.
- **Bereich** = Arbeitsplatz-Tag (#5): ein Mitarbeiter kann mehrere Bereiche abdecken;
  Bedarf wird pro (Tag × Bereich) definiert statt globaler `bedarfMatrix`.

---

## 2. Datenmodell-Erweiterung (SQL)

### 2.1 Neue Tabellen

```sql
-- Mandant (Tenant) — oberste Isolationseinheit
CREATE TABLE Mandanten (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL,
  created_at  timestamptz DEFAULT now()
);

-- Filiale (Store) — gehört zu einem Mandanten
CREATE TABLE Filialen (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mandant_id  uuid NOT NULL REFERENCES Mandanten(id) ON DELETE CASCADE,
  name        text NOT NULL,
  created_at  timestamptz DEFAULT now()
);

-- Bereich (Work Area / Arbeitsplatz) — gehört zu einer Filiale
CREATE TABLE Bereiche (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  filiale_id  uuid NOT NULL REFERENCES Filialen(id) ON DELETE CASCADE,
  name        text NOT NULL,         -- „Cafe", „Laden", „Friseursalon"
  farbe       text,                  -- optional, für UI
  created_at  timestamptz DEFAULT now()
);

-- Bereichs-Bedarf pro Wochentag (ersetzt globale bedarfMatrix in admin.html)
CREATE TABLE BereichsBedarf (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bereich_id   uuid NOT NULL REFERENCES Bereiche(id) ON DELETE CASCADE,
  wochentag    int  NOT NULL,        -- 0=So … 6=Sa
  schicht_code text NOT NULL,        -- „VOLL", „NACHMITTAG", …
  anzahl       int  NOT NULL DEFAULT 1,
  UNIQUE (bereich_id, wochentag, schicht_code)
);
```

### 2.2 Spalten + Backfill auf bestehenden Tabellen

Alle 5 Fachtabellen bekommen `mandant_id` (Pflicht, für RLS) und `filiale_id`
(empfohlen). `Mitarbeiter` zusätzlich `hauptbereich_id`; `Dienstplan` + `BereichsBedarf`
ein `bereich_id`-Feld, damit Schichten bereichsscharf geplant werden.

```sql
-- 1. Bestand einem Mandanten + Filiale zuweisen (Annahme: 1 Mandant „loft")
INSERT INTO Mandanten (id, name) VALUES ('11111111-1111-1111-1111-111111111111', 'loft');
INSERT INTO Filialen (id, mandant_id, name)
  VALUES ('22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111', 'loft Hauptfiliale');

-- 2. Spalten ergänzen (nullable zuerst, dann backfill, dann NOT NULL)
ALTER TABLE Mitarbeiter       ADD COLUMN mandant_id uuid REFERENCES Mandanten(id);
ALTER TABLE Dienstplan        ADD COLUMN mandant_id uuid REFERENCES Mandanten(id);
ALTER TABLE Besondere_Tage    ADD COLUMN mandant_id uuid REFERENCES Mandanten(id);
ALTER TABLE Wuensche          ADD COLUMN mandant_id uuid REFERENCES Mandanten(id);
ALTER TABLE Schicht_Anfragen  ADD COLUMN mandant_id uuid REFERENCES Mandanten(id);
ALTER TABLE Mitarbeiter       ADD COLUMN filiale_id uuid REFERENCES Filialen(id);
ALTER TABLE Dienstplan        ADD COLUMN filiale_id uuid REFERENCES Filialen(id);
ALTER TABLE Mitarbeiter       ADD COLUMN hauptbereich_id uuid REFERENCES Bereiche(id);
ALTER TABLE Dienstplan        ADD COLUMN bereich_id  uuid REFERENCES Bereiche(id);

-- 3. Backfill: alles bestehende = „loft"
UPDATE Mitarbeiter      SET mandant_id = '11111111-…', filiale_id = '22222222-…';
UPDATE Dienstplan       SET mandant_id = '11111111-…', filiale_id = '22222222-…';
UPDATE Besondere_Tage   SET mandant_id = '11111111-…';
UPDATE Wuensche         SET mandant_id = '11111111-…';
UPDATE Schicht_Anfragen SET mandant_id = '11111111-…';

-- 4. NOT NULL setzen (nach Bestätigung, dass keine NULLs mehr da sind)
ALTER TABLE Mitarbeiter      ALTER COLUMN mandant_id SET NOT NULL;
ALTER TABLE Dienstplan       ALTER COLUMN mandant_id SET NOT NULL;
-- … entsprechend für die anderen.

-- 5. Bereiche für loft anlegen und Hauptbereiche setzen
INSERT INTO Bereiche (filiale_id, name) VALUES
  ('22222222-…', 'Laden'), ('22222222-…', 'Cafe'), ('22222222-…', 'Friseursalon');
```

---

## 3. Auth: Mandanten-Zuordnung des Users

Heute: `Mitarbeiter.email` ↔ `auth.users.email`. Für RLS brauchen wir den
Mandanten des eingeloggten Users. Zwei Optionen:

**Option A (empfohlen): Mandant am User hängen.**
- Neue Tabelle `user_mandant(user_id uuid, mandant_id uuid)`.
- RLS-Policy liest via `auth.uid()` den Mandanten aus.

```sql
CREATE TABLE user_mandant (
  user_id     uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  mandant_id  uuid NOT NULL REFERENCES Mandanten(id),
  filiale_id  uuid REFERENCES Filiale(id)   -- optional, Scope der Chefin
);
```

**Option B:** Mandant aus `Mitarbeiter.email = auth.jwt() → email` joinen.
Funktioniert, aber bricolage-mäßig und bei PIN-Login (Fake-Session!) wertlos.

> ⚠️ PIN-Login (`persoenlicher_plan.html:252`) ist eine **Fake-Session ohne echten
> auth-Token**. RLS greift hier **nicht**. Für Multi-Tenancy muss PIN-Login entweder
> abgeschafft oder clientseitig zusätzlich auf `mandant_id` gefiltert werden
> (nicht sicherheitsrelevant, nur UX-Begrenzung — die echte Isolation leistet RLS).

---

## 4. Row-Level-Security (Kern von #6 — Isolation)

Pro Tabelle eine Policy: „Zeile sichtbar ⟺ `mandant_id` = Mandant des Users".

```sql
-- Helper: Mandant des aktuellen Users
CREATE OR REPLACE FUNCTION auth.mandant_id()
RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT mandant_id FROM public.user_mandant WHERE user_id = auth.uid();
$$;

-- RLS aktivieren + Policy (Beispiel Mitarbeiter; analog für alle 5 Tabellen)
ALTER TABLE Mitarbeiter ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON Mitarbeiter
  FOR ALL
  USING (mandant_id = auth.mandant_id())
  WITH CHECK (mandant_id = auth.mandant_id());

-- Dieselbe Policy für: Dienstplan, Besondere_Tage, Wuensche, Schicht_Anfragen,
-- Filialen (mandant_id), Bereiche (→ filiale.mandant_id via JOIN), BereichsBedarf.
```

`USING` = Lese-/Schreib-Filter; `WITH CHECK` = Insert/Update-Guard. Damit ist
Laden A **unmöglich** in Ladens B Tabellen zu lesen/schreiben — egal, was der
Client schickt.

---

## 5. Query-Umbauliste (72 Queries, 6 Dateien)

Mit aktivem RLS **müssen** die meisten Queries nicht umgebaut werden — Postgres
filtert automatisch. Aber: **Inserts** müssen `mandant_id` setzen, und **Bereichs-**
Logik braucht explizite Filter. Konkrete Liste pro Datei:

| Datei | Queries | Umbau |
|---|---|---|
| `chefin.html` (24) | Insert `Mitarbeiter` (`:609`), `Wuensche`, `Besondere_Tage`, `Schicht_Anfragen` | Inserts um `mandant_id` (+ evtl. `filiale_id`, `hauptbereich_id`) ergänzen. Bereichs-Auswahl im MA-Formular. |
| `persoenlicher_plan.html` (19) | `Dienstplan`, `Wuensche`, `Schicht_Anfragen` (Lese + Insert `schichtAbgeben` `:836`) | Insert `Schicht_Anfragen` um `mandant_id` ergänzen. Best-Fit-Query (`ladeBoerse`) optional auf `filiale_id`/Bereich eingrenzbar. |
| `admin.html` (16) | `Mitarbeiter`, `Dienstplan`, `Besondere_Tage`, `Wuensche` (Lese in `generierePlan` + `veroeffentlichePlan`-Diff) | `generierePlan`: Bedarf aus `BereichsBedarf` statt konstanter `bedarfMatrix`. `veroeffentlichePlan`-Inserts um `mandant_id`/`bereich_id`. |
| `import_tool.html` (5), `mobile.html` (3), `wuensche.html` (5) | Legacy/Mobile/Wünsche | Inserts um `mandant_id`; `wuensche.html`-Insert (`:381`) um `mandant_id`. |

> Mit RLS bleiben **Lese-Queries funktional** (auch ohne Code-Änderung). Die
> Code-Änderungen sind nur nötig, damit **Inserts** die richtige `mandant_id`
> schreiben und die **Bereichs-Logik** (#5) funktioniert.

---

## 6. Algorithmus-Anpassung (bereichssensitiver Bedarf)

`admin.html:244` hat eine **globale** `bedarfMatrix` (Mo–Sa × Codes). Mit Bereichen
wird Bedarf pro (Tag × Bereich) konfiguriert:

```js
// ALT: const bedarfMatrix = { 1: ["VOLL","VOLL","NACHMITTAG","FLEXIBEL"], … };
// NEU: aus BereichsBedarf laden
//   bedarf[bereich_id][wochentag] = ["VOLL", "NACHMITTAG", ...]
// In Phase 2: offeneLuecken pro Bereich berechnen, MA mit matching Bereich einsetzen.
```

- `Mitarbeiter.bereiche[]` (M:M empfohlen: Tabelle `Mitarbeiter_Bereiche`) → ein MA
  kann in Cafe + Laden arbeiten.
- `darfEingeteiltWerden` um Bereichs-Eligibility erweitern.
- Best-Fit (`persoenlicher_plan.html #4`) um Bereichs-Match erweitern.

---

## 7. Schrittfolge + Rollback

**Schritt 1 — Schema (ohne Code):**
1. SQL aus §2.1, §2.2, §3 (Option A) im Supabase-Staging ausführen.
2. Backfill verifizieren: `SELECT count(*) FROM Mitarbeiter WHERE mandant_id IS NULL;` → 0.
3. Bereiche + BereichsBedarf für loft anlegen.

**Schritt 2 — RLS (immer noch ohne Code, Isolation greift sofort):**
4. `auth.mandant_id()` + Policies aus §4 aktivieren.
5. **Test:** als User von Mandant A einloggen, prüfen, dass nur A-Daten sichtbar.
   Als User B prüfen, dass A-Daten **unsichtbar**.
6. `NOT NULL`-Constraints setzen (§2.2 Schritt 4).

**Schritt 3 — Code:**
7. Inserts um `mandant_id` ergänzen (§5, pro Datei).
8. PIN-Login: clientseitigen `mandant_id`-Filter oder abschaffen (§3 ⚠️).
9. Bereichs-Bedarf + Bereichs-Eligibility (§6).

**Schritt 4 — Verify:**
10. Zwei Mandanten im Staging; Cross-Mandant-Query muss leer sein.
11. Plan-Generierung pro Bereich; Best-Fit respektiert Bereich.

**Rollback (vor Schritt 2):**
```sql
ALTER TABLE <jede> DISABLE ROW LEVEL SECURITY;
-- Spalten/Tabellen aus §2 NICHT sofort droppen, bis Code zurückgerollt ist.
DROP TABLE IF EXISTS user_mandant;  -- wenn Option A
```
Rollback-Punkt ist **vor Schritt 2** (RLS an). Danach nur durch Code-Rollback + RLS-aus.

---

## 8. Risiko-Notizen

- **PIN-Login** umgeht RLS (Fake-Session). Entweder abschaffen oder bewusst
  inakzeptiert lassen (Client-Filter nur kosmetisch).
- **`anfrageGenehmigen`** (`chefin.html:349`) tauscht Schicht via Match auf
  `(datum, schicht_code, von_mitarbeiter_id)` — bei mehreren Bereichen/Filialen
  ambiguity → zwingend `bereich_id`/`filiale_id` in den Match aufnehmen.
- **Import-Tool** (`import_tool.html`) schreibt Legacy-Daten → muss `mandant_id` setzen,
  sonst landen Daten „mandantlos" und nach RLS unsichtbar.
- Keine Test-Supabase in dieser Umgebung → Konzept, nicht Code.

---

## 9. Brand-Design-Profil pro Firma (Kalender-Styling)

Die Kalenderdarstellung (PDF/Excel-Zellfarben, Legende) ist aktuell eine Mischung
aus PEPP-Default und dem Design des Pilotprojekts („loft", Blaumint). Ziel: ein
**Brand-Design-Profil pro Mandant** steuert, wie der Kalender aussieht. Hat eine
Firma kein Profil, greift das **PEPP-Standard-Design**.

> Diese Entscheidung **hebt die bisherige Regel „Zellfarben bewusst unverändert"**
> (`Handoff_App_Redesign.md` §4) auf — zugunsten mandantenfähiger Profile. Die
> Farbkonvention „Blau = Arbeit, Grün = Urlaub/Krank" bleibt als sensible Vorgabe;
> ein Profil kann sie überschreiben, der Standard behält sie.

### Datenmodell-Erweiterung

```sql
CREATE TABLE BrandProfile (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mandant_id    uuid UNIQUE REFERENCES Mandanten(id) ON DELETE CASCADE,
  -- Farbpalette für die Kalenderzellen (HEX). NULL = PEPP-Standard.
  farb_arbeit       text,   -- Standard: #9bc2e6 (Blau)
  farb_urlaub_krank text,   -- Standard: #a9d08e (Grün)
  farb_gleitzeit    text,   -- Standard: #d0cece (Grau)
  farb_feiertag     text,   -- Standard: #a9d08e (Grün)
  -- Tabellen-Chrome
  farb_titelzeile   text,   -- Standard: #107c41 (Excel-Grün, „loft")
  farb_header       text,   -- Standard: #f3f2f1
  -- Logo / Branding (optional)
  logo_url          text,
  firmenname        text,
  -- Legende
  legende_sichtbar  boolean DEFAULT true,
  created_at        timestamptz DEFAULT now()
);
```

### Anwendung im Code

Heute sind die Farben an ~8 Stellen hartcodiert (`EXPORT_FARBEN`, `farben`,
`.excel-*`). Mit dem Profil werden sie **zentral geladen** und als ein Objekt
durchgereicht:

1. Beim Login/App-Start das Profil des Mandanten laden (`SELECT * FROM BrandProfile
   WHERE mandant_id = ?`), fehlt → PEPP-Standard-Map.
2. Die Maps `EXPORT_FARBEN`, `farben`, `kuerzel`, `stunden` werden aus dem Profil
   **abgeleitet**, nicht mehr hartcodiert.
3. PDF/Excel-Export (`persoenlicher_plan.html`) + Editor/Ansicht (`admin.html`)
   + Legende verwenden die Profil-Map.
4. Corporate-Design (Logo, Firmenname im Titel) fließt aus demselben Profil.

### PEPP-Standard-Design (Fallback)

```js
const PEPP_STANDARD_DESIGN = {
  farb_arbeit: "#9bc2e6", farb_urlaub_krank: "#a9d08e",
  farb_gleitzeit: "#d0cece", farb_feiertag: "#a9d08e",
  farb_titelzeile: "#107c41", farb_header: "#f3f2f1",
  legende_sichtbar: true
};
```

### Schrittfolge (nach Multi-Tenancy-Welle 4)

1. `BrandProfile`-Tabelle anlegen, PEPP-Standard als Default-Insert.
2. „loft"-Profil anlegen (aktuelle Farben → exakt erhalten, kein Verlust).
3. Profil-Ladung beim App-Start.
4. Maps zentralisieren (8 hartcodierte Stellen → 1 Profil-Objekt).
5. Optional: GF-UI zum Bearbeiten des eigenen Profils (Farbwähler).


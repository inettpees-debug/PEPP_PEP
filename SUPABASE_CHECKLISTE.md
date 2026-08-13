# Supabase — Checkliste Multi-Tenancy + Räume (Arbeitsplätze)

> Das ist die **kompakte, ausführbare Checkliste** zum Konzept in
> `MIGRATION_HIERARCHIE.md`. Reihenfolge einhalten, im Supabase SQL-Editor
> blockweise ausführen, jeweils Ergebnis prüfen. Vorher ein **Backup/Export**
> der bestehenden Tabellen machen (Dashboard → Table Editor → Export).
>
> ℹ️ „loft" ist dein Pilot-Mandant. Die UUIDs unten sind Platzhalter — du kannst
> sie so übernehmen oder eigene generieren.

---

## Block 0 — Wunsch-Uhrzeiten (unabhängig, als Erstes ausführen)

Der Code schreibt seit dem Umbau auf freie Uhrzeiten die Spalten
`uhrzeit_von` / `uhrzeit_bis` in die Tabelle `Wuensche`. Diese müssen in
Supabase angelegt werden, sonst schlägt das Eintragen fehl.

```sql
ALTER TABLE "Wuensche" ADD COLUMN uhrzeit_von time;
ALTER TABLE "Wuensche" ADD COLUMN uhrzeit_bis   time;
```

Beide optional (nullable). Alte Wünsche ohne Uhrzeiten bleiben funktional — der
Algorithmus fällt darauf auf die `typ`-Logik (G/V/N) zurück.

---

## Block 0b — Brand-Design-Profil (für mandantenfähige Kalender-Farben)

Das Brand-Design-Profil steuert, wie der Kalender pro Firma aussieht (Farben,
Legende, Firmenname/Logo). Hat eine Firma kein Profil, greift der PEPP-Standard.

```sql
CREATE TABLE "BrandProfile" (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mandant_id    uuid UNIQUE REFERENCES "Mandanten"(id) ON DELETE CASCADE,
  -- Farbpalette (HEX). NULL = PEPP-Standard greift.
  farb_arbeit       text,
  farb_urlaub_krank text,
  farb_gleitzeit    text,
  farb_feiertag     text,
  farb_titelzeile   text,
  farb_header       text,
  -- Branding (optional)
  logo_url          text,
  firmenname        text,
  legende_sichtbar  boolean DEFAULT true,
  created_at        timestamptz DEFAULT now()
);

-- Optional: RLS für BrandProfile (nur der eigene Mandant sichtbar)
ALTER TABLE "BrandProfile" ENABLE ROW LEVEL SECURITY;
CREATE POLICY iso_brand ON "BrandProfile" FOR ALL
  USING (mandant_id = public.mandant_id())
  WITH CHECK (mandant_id = public.mandant_id());
```

PEPP-Standard-Fallback (vom Code geliefert, muss NICHT in der DB stehen):
Arbeit `#9bc2e6`, Urlaub/Krank `#a9d08e`, Gleitzeit `#d0cece`, Feiertag `#a9d08e`,
Titelzeile `#107c41`, Header `#f3f2f1`.



---

## Block 1 — Neue Tabellen anlegen (Schema erweitern)

```sql
-- Mandant = oberste Isolationseinheit ("Laden A" vs "Laden B")
CREATE TABLE Mandanten (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name       text NOT NULL,
  created_at timestamptz DEFAULT now()
);

-- Filiale (Store) — gehört zu Mandant. Bei "1 Firma = 1 Laden" vereinfachbar.
CREATE TABLE Filialen (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mandant_id uuid NOT NULL REFERENCES Mandanten(id) ON DELETE CASCADE,
  name       text NOT NULL,
  created_at timestamptz DEFAULT now()
);

-- Bereich / Raum / Arbeitsplatz (#5): Cafe, Laden, Friseursalon, Concept Store …
CREATE TABLE Bereiche (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  filiale_id uuid NOT NULL REFERENCES Filialen(id) ON DELETE CASCADE,
  name       text NOT NULL,      -- "Cafe", "Laden"
  farbe      text,               -- optional, für UI-Unterscheidung
  created_at timestamptz DEFAULT now()
);

-- M:M — ein Mitarbeiter kann in mehreren Bereichen arbeiten
CREATE TABLE Mitarbeiter_Bereiche (
  mitarbeiter_id uuid REFERENCES Mitarbeiter(id) ON DELETE CASCADE,
  bereich_id     uuid REFERENCES Bereiche(id) ON DELETE CASCADE,
  PRIMARY KEY (mitarbeiter_id, bereich_id)
);

-- Bedarf pro Bereich × Wochentag (ersetzt später die feste bedarfMatrix im Code)
CREATE TABLE BereichsBedarf (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bereich_id  uuid NOT NULL REFERENCES Bereiche(id) ON DELETE CASCADE,
  wochentag   int NOT NULL,        -- 0=So … 6=Sa
  schicht_code text NOT NULL,      -- "VOLL","NACHMITTAG",...
  anzahl      int NOT NULL DEFAULT 1,
  UNIQUE (bereich_id, wochentag, schicht_code)
);
```

---

## Block 2 — Bestand einem Mandanten + Filiale zuordnen

```sql
-- loft als Mandant + Filiale anlegen (UUIDs merken!)
INSERT INTO Mandanten (id, name)
  VALUES ('11111111-1111-1111-1111-111111111111', 'loft');

INSERT INTO Filialen (id, mandant_id, name)
  VALUES ('22222222-2222-2222-2222-222222222222',
          '11111111-1111-1111-1111-111111111111', 'loft Hauptfiliale');

-- Räume/Bereiche für loft (deine Beispiele)
INSERT INTO Bereiche (filiale_id, name) VALUES
  ('22222222-2222-2222-2222-222222222222', 'Concept Store'),
  ('22222222-2222-2222-2222-222222222222', 'Cafe'),
  ('22222222-2222-2222-2222-222222222222', 'Laden'),
  ('22222222-2222-2222-2222-222222222222', 'Friseursalon');
```

---

## Block 3 — Spalten an bestehenden Tabellen ergänzen

```sql
-- mandant_id auf alle 5 Fachtabellen (Pflicht für Isolation)
ALTER TABLE Mitarbeiter      ADD COLUMN mandant_id uuid REFERENCES Mandanten(id);
ALTER TABLE Dienstplan       ADD COLUMN mandant_id uuid REFERENCES Mandanten(id);
ALTER TABLE Besondere_Tage   ADD COLUMN mandant_id uuid REFERENCES Mandanten(id);
ALTER TABLE Wuensche         ADD COLUMN mandant_id uuid REFERENCES Mandanten(id);
ALTER TABLE Schicht_Anfragen ADD COLUMN mandant_id uuid REFERENCES Mandanten(id);

-- filiale_id (empfohlen)
ALTER TABLE Mitarbeiter ADD COLUMN filiale_id uuid REFERENCES Filialen(id);
ALTER TABLE Dienstplan  ADD COLUMN filiale_id uuid REFERENCES Filialen(id);

-- Bereichs-Bezug (Schicht liegt in einem Bereich; MA hat Hauptbereich)
ALTER TABLE Mitarbeiter ADD COLUMN hauptbereich_id uuid REFERENCES Bereiche(id);
ALTER TABLE Dienstplan  ADD COLUMN bereich_id      uuid REFERENCES Bereiche(id);
```

---

## Block 4 — Backfill: allen Bestand loft zuweisen

```sql
UPDATE Mitarbeiter      SET mandant_id = '11111111-1111-1111-1111-111111111111',
                            filiale_id = '22222222-2222-2222-2222-222222222222';
UPDATE Dienstplan       SET mandant_id = '11111111-1111-1111-1111-111111111111',
                            filiale_id = '22222222-2222-2222-2222-222222222222';
UPDATE Besondere_Tage   SET mandant_id = '11111111-1111-1111-1111-111111111111';
UPDATE Wuensche         SET mandant_id = '11111111-1111-1111-1111-111111111111';
UPDATE Schicht_Anfragen SET mandant_id = '11111111-1111-1111-1111-111111111111';
```

**Prüfen:** `SELECT count(*) FROM Mitarbeiter WHERE mandant_id IS NULL;` → muss `0` sein.
Erst dann weiter.

---

## Block 5 — NOT NULL setzen (nach Prüfung!)

```sql
ALTER TABLE Mitarbeiter      ALTER COLUMN mandant_id SET NOT NULL;
ALTER TABLE Dienstplan       ALTER COLUMN mandant_id SET NOT NULL;
ALTER TABLE Besondere_Tage   ALTER COLUMN mandant_id SET NOT NULL;
ALTER TABLE Wuensche         ALTER COLUMN mandant_id SET NOT NULL;
ALTER TABLE Schicht_Anfragen ALTER COLUMN mandant_id SET NOT NULL;
```

---

## Block 6 — Row-Level-Security (die eigentliche Isolation!)

```sql
-- Helper: Mandant des eingeloggten Users
CREATE OR REPLACE FUNCTION auth.mandant_id()
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT mandant_id FROM public.user_mandant WHERE user_id = auth.uid();
$$;

-- User↔Mandant-Zuordnung (pro Supabase-Auth-User ein Mandant)
CREATE TABLE user_mandant (
  user_id    uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  mandant_id uuid NOT NULL REFERENCES Mandanten(id),
  filiale_id uuid REFERENCES Filialen(id)   -- optionaler Scope für Chefin
);

-- RLS aktivieren
ALTER TABLE Mitarbeiter      ENABLE ROW LEVEL SECURITY;
ALTER TABLE Dienstplan       ENABLE ROW LEVEL SECURITY;
ALTER TABLE Besondere_Tage   ENABLE ROW LEVEL SECURITY;
ALTER TABLE Wuensche         ENABLE ROW LEVEL SECURITY;
ALTER TABLE Schicht_Anfragen ENABLE ROW LEVEL SECURITY;
ALTER TABLE Filialen         ENABLE ROW LEVEL SECURITY;
ALTER TABLE Bereiche         ENABLE ROW LEVEL SECURITY;
ALTER TABLE Mitarbeiter_Bereiche ENABLE ROW LEVEL SECURITY;
ALTER TABLE BereichsBedarf   ENABLE ROW LEVEL SECURITY;

-- Policy pro Tabelle: Zeile sichtbar ⟺ mandant_id passt
-- (Filiale/Bereich joinen über ihre mandant_id/filiale_id)
CREATE POLICY iso_mitarbeiter ON Mitarbeiter      FOR ALL USING (mandant_id = auth.mandant_id()) WITH CHECK (mandant_id = auth.mandant_id());
CREATE POLICY iso_dienstplan  ON Dienstplan       FOR ALL USING (mandant_id = auth.mandant_id()) WITH CHECK (mandant_id = auth.mandant_id());
CREATE POLICY iso_tage        ON Besondere_Tage   FOR ALL USING (mandant_id = auth.mandant_id()) WITH CHECK (mandant_id = auth.mandant_id());
CREATE POLICY iso_wuensche    ON Wuensche         FOR ALL USING (mandant_id = auth.mandant_id()) WITH CHECK (mandant_id = auth.mandant_id());
CREATE POLICY iso_anfragen    ON Schicht_Anfragen FOR ALL USING (mandant_id = auth.mandant_id()) WITH CHECK (mandant_id = auth.mandant_id());

CREATE POLICY iso_filialen ON Filialen FOR ALL
  USING (mandant_id = auth.mandant_id()) WITH CHECK (mandant_id = auth.mandant_id());
CREATE POLICY iso_bereiche ON Bereiche FOR ALL
  USING (filiale_id IN (SELECT id FROM Filialen WHERE mandant_id = auth.mandant_id()))
  WITH CHECK (filiale_id IN (SELECT id FROM Filialen WHERE mandant_id = auth.mandant_id()));
```

---

## Block 7 — User Mandanten zuordnen (für jeden Login-User)

Für jeden Supabase-Auth-User (deine eingeloggten GF/Chef-Konten) einmalig:

```sql
-- Bsp.: User gehört zu loft
INSERT INTO user_mandant (user_id, mandant_id, filiale_id)
  VALUES ('<deine-auth-user-uuid-hier>',
          '11111111-1111-1111-1111-111111111111',
          '22222222-2222-2222-2222-222222222222');
```

`<…-uuid…>` = die User-ID aus Supabase → Authentication → Users.

---

## Block 8 — Verifikation (Pflicht!)

1. Als loft-User einloggen → nur loft-Daten sichtbar? ✅
2. Zweiten Mandanten + User anlegen →
   als User B einloggen → loft-Daten **unsichtbar**? ✅ (Kern der Isolation)
3. Cross-Mandant-Query im SQL-Editor (als User B):
   `SELECT * FROM Mitarbeiter;` → darf nur B-Mitarbeiter zeigen.
4. Räume: `SELECT * FROM Bereiche;` → zeigt nur die Bereiche der eigenen Filiale.

---

## ⚠️ Wichtig — was danach im Code noch nötig ist

- **PIN-Login** (`persoenlicher_plan.html`) ist eine Fake-Session **ohne echten
  Auth-Token** → RLS greift dort **nicht**. Entweder abschaffen oder nur als
  Client-Begrenzung akzeptieren (kein Sicherheitseffekt).
- **Inserts** im Code müssen künftig `mandant_id` setzen (sonst schlägt
  `WITH CHECK` fehl → Daten „verschwinden" scheinbar).
- **`anfrageGenehmigen`** (`chefin.html`) muss den Schichttausch zusätzlich auf
  `bereich_id`/`filiale_id` matchen, sonst Ambiguität.
- Detaillierte Query-Umbauliste: `MIGRATION_HIERARCHIE.md` §5.

## Rollback
```sql
-- Policies + RLS aus (sofort keine Isolation mehr — nur im Notfall)
DROP POLICY IF EXISTS iso_mitarbeiter ON Mitarbeiter;   -- u.s.w.
ALTER TABLE Mitarbeiter DISABLE ROW LEVEL SECURITY;     -- u.s.w.
-- Tabellen/Spalten erst droppen, nachdem der Code zurückgerollt wurde.
```

---

## Block 0c — Freie Schichtzeiten (Gap D, Phase 4)

Erlaubt individuelle Zeiten pro Dienstplan-Eintrag (z. B. 10:00–14:00 statt
starrer „VOLL"). `schicht_code` bleibt als „Typ", Uhrzeiten sind Präzisierung.

```sql
ALTER TABLE "Dienstplan" ADD COLUMN uhrzeit_von time;
ALTER TABLE "Dienstplan" ADD COLUMN uhrzeit_bis   time;
```

Beide optional (nullable). Ohne Uhrzeit verhält sich eine Schicht wie bisher.

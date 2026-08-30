-- ============================================================
-- PEPP — Migration 30.08.2026
-- Besondere_Tage: Primärschlüssel von (datum) auf (datum, mandant_id)
--
-- WARUM: datum war bisher GLOBAL einzigartig — zwei Mandanten können
-- nicht denselben Tag haben (z. B. 25.12.) haben. Der Onboarding-Wizard
-- legt Feiertage für jede NEUE Firma an → ohne diese Migration scheitert
-- die zweite registrierte Firma mit PK-Konflikten.
-- (Stand SEPTEMBER_TEST.md „Block 2 — Phase 1b", dort vorbereitet.)
--
-- Ausführen im Supabase Dashboard → SQL Editor.
-- VORHER kurz prüfen (muss 0 sein):
--   select count(*) from "Besondere_Tage" where mandant_id is null;
--
-- Idempotent: erneutes Ausführen ist harmlos (PK wird neu gesetzt).
-- Betroffener Code bleibt kompatibel:
--   • GF-Event-Upsert (geschaeftsfuehrung.html) schreibt datum + mandant_id
--     → Composite-PK-Konflikt-Erkennung greift automatisch.
--   • EF setup-mandant inserted einzeln & fehlertolerant.
--   • Alle Läufe lesen datumsbereichbasiert + mandant-RLS.
-- ============================================================

alter table "Besondere_Tage" drop constraint if exists "Besondere_Tage_pkey";
alter table "Besondere_Tage" add primary key (datum, mandant_id);

-- Kontrolle (erwartet: ein Eintrag, conkey = datum + mandant_id):
--   select conname, pg_get_constraintdef(oid)
--     from pg_constraint
--    where conrelid = '"Besondere_Tage"'::regclass and contype = 'p';

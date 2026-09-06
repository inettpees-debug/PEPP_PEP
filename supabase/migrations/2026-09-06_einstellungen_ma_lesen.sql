-- ============================================================
-- PEPP — Migration 06.09.2026
-- Mandant_Einstellungen: Team-Mitglieder dürfen LESEN
--
-- WARUM: Die Öffnungszeiten der Firma (Schicht-Zeiten) liegen in
-- Mandant_Einstellungen. Die Mitarbeiter-Seite (persoenlicher_plan)
-- baut daraus die Anzeige-Zeiten — dafür braucht das Team Lese-Recht.
-- Die bisherige Policy erlaubt nur GF (user_mandant) und DEV.
--
-- Ausführen im Supabase Dashboard → SQL Editor.
-- Idempotent: Policy wird gedroppt und neu angelegt.
-- Reicht NUR select — schreiben darf weiterhin nur die GF.
-- Bis zur Ausführung fällt die Mitarbeiter-Seite still auf die
-- Standard-Zeiten (10:00–18:30) zurück, nichts bricht.
-- ============================================================

drop policy if exists "einstellungen_ma_lesen" on "Mandant_Einstellungen";
create policy "einstellungen_ma_lesen" on "Mandant_Einstellungen"
  for select to authenticated
  using (
    exists (
      select 1 from "Mitarbeiter" m
       where m.mandant_id = "Mandant_Einstellungen".mandant_id
         and m.email = auth.jwt() ->> 'email'
    )
  );

-- Kontrolle: sollte die Policy zusammen mit der bestehenden zeigen
--   select policyname, cmd from pg_policies
--    where tablename = 'Mandant_Einstellungen';

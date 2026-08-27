-- ============================================================
-- PEPP — Migration 26.08.2026
-- 1) Mandant_Einstellungen  (GF-konfigurierbare Algorithmus-Regeln)
-- 2) Benachrichtigungen     (Glocke/Inbox für GF + Team)
--
-- Ausführen im Supabase Dashboard → SQL Editor (alles in einem Rutsch).
-- Konventionen wie im Projekt üblich: "Mandanten"/"Mitarbeiter"/user_mandant/
-- pepp_devs; FKs bewusst OHNE on delete cascade (Löschen children-first!).
-- Die App fällt weich auf Defaults zurück, solange die Tabellen fehlen —
-- die Migration ist also kein Blocker für den laufenden Betrieb.
-- ============================================================

-- ------------------------------------------------------------
-- 1) Mandant_Einstellungen
-- ------------------------------------------------------------
create table if not exists "Mandant_Einstellungen" (
  mandant_id      uuid primary key references "Mandanten"(id),
  einstellungen   jsonb not null default '{}'::jsonb,
  aktualisiert_am timestamptz not null default now()
);

alter table "Mandant_Einstellungen" enable row level security;

drop policy if exists "einstellungen_mandant_zugriff" on "Mandant_Einstellungen";
create policy "einstellungen_mandant_zugriff" on "Mandant_Einstellungen"
  for all to authenticated
  using (
    exists (
      select 1 from user_mandant um
       where um.user_id = auth.uid()
         and um.mandant_id = "Mandant_Einstellungen".mandant_id
    )
    or exists (
      select 1 from pepp_devs d
       where d.email = auth.jwt() ->> 'email'
    )
  )
  with check (
    exists (
      select 1 from user_mandant um
       where um.user_id = auth.uid()
         and um.mandant_id = "Mandant_Einstellungen".mandant_id
    )
    or exists (
      select 1 from pepp_devs d
       where d.email = auth.jwt() ->> 'email'
    )
  );

grant select, insert, update, delete on "Mandant_Einstellungen" to authenticated;

-- ------------------------------------------------------------
-- 2) Benachrichtigungen
--    Empfänger: entweder ein MA (mitarbeiter_id) oder die GF des
--    Mandanten (fuer_gf). Absender ist jeweils die handelnde Person
--    (GF veröffentlicht Plan / MA stellt Tauschanfrage …).
-- ------------------------------------------------------------
create table if not exists "Benachrichtigungen" (
  id             uuid primary key default gen_random_uuid(),
  mandant_id     uuid not null references "Mandanten"(id),
  -- Achtung: "Mitarbeiter".id ist bigint (nicht uuid!) — Typ passend halten,
  -- sonst wirft der FK "incompatible types: uuid and bigint".
  mitarbeiter_id bigint references "Mitarbeiter"(id),
  fuer_gf        boolean not null default false,
  typ            text not null,   -- PLAN_VEROEFFENTLICHT | TAUSCH_ANFRAGE | GLEITZEIT_ANFRAGE | WUNSCH_NEU | ANFRAGE_GENEHMIGT | ANFRAGE_ABGELEHNT
  titel          text not null,
  text           text,
  ziel           text,            -- reserviert: interner Link
  gelesen        boolean not null default false,
  erstellt_am    timestamptz not null default now()
);

create index if not exists idx_benachrichtigungen_empfaenger
  on "Benachrichtigungen" (mandant_id, erstellt_am desc);

alter table "Benachrichtigungen" enable row level security;

-- Lesen: eigener Posteingang (MA über E-Mail-Verknüpfung) oder GF-Ziel oder DEV
drop policy if exists "benachrichtigungen_lesen" on "Benachrichtigungen";
create policy "benachrichtigungen_lesen" on "Benachrichtigungen"
  for select to authenticated
  using (
    (mitarbeiter_id is not null and exists (
      select 1 from "Mitarbeiter" m
       where m.id = "Benachrichtigungen".mitarbeiter_id
         and m.email = auth.jwt() ->> 'email'
    ))
    or (fuer_gf and exists (
      select 1 from user_mandant um
       where um.user_id = auth.uid()
         and um.mandant_id = "Benachrichtigungen".mandant_id
    ))
    or exists (
      select 1 from pepp_devs d
       where d.email = auth.jwt() ->> 'email'
    )
  );

-- Einfügen: jedes authentifizierte Mitglied des Mandanten (GF UND Team)
drop policy if exists "benachrichtigungen_einfuegen" on "Benachrichtigungen";
create policy "benachrichtigungen_einfuegen" on "Benachrichtigungen"
  for insert to authenticated
  with check (
    exists (
      select 1 from user_mandant um
       where um.user_id = auth.uid()
         and um.mandant_id = "Benachrichtigungen".mandant_id
    )
    or exists (
      select 1 from "Mitarbeiter" m
       where m.email = auth.jwt() ->> 'email'
         and m.mandant_id = "Benachrichtigungen".mandant_id
    )
    or exists (
      select 1 from pepp_devs d
       where d.email = auth.jwt() ->> 'email'
    )
  );

-- Als gelesen markieren: nur der Empfänger selbst
drop policy if exists "benachrichtigungen_aktualisieren" on "Benachrichtigungen";
create policy "benachrichtigungen_aktualisieren" on "Benachrichtigungen"
  for update to authenticated
  using (
    (mitarbeiter_id is not null and exists (
      select 1 from "Mitarbeiter" m
       where m.id = "Benachrichtigungen".mitarbeiter_id
         and m.email = auth.jwt() ->> 'email'
    ))
    or (fuer_gf and exists (
      select 1 from user_mandant um
       where um.user_id = auth.uid()
         and um.mandant_id = "Benachrichtigungen".mandant_id
    ))
  );

grant select, insert, update on "Benachrichtigungen" to authenticated;

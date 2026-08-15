# Setup: Mehrere Mandanten abschließen (Policies, Einladungen, Design, Demo)

> **Im Supabase SQL-Editor blockweise ausführen** (ein Block = eine Auswahl,
> jeweils prüfen). Alles ist idempotent — doppelt ausführen ist harmlos.
>
> Reihenfolge: Block A → B → C → D → E. Danach einmal die App hart neu laden
> (Cmd + Shift + R).

---

## Block A — `mandanten_lesbar` schärfen (nur DEVs)

Die Mandanten-Liste (Namen anderer Firmen im System) darf künftig nur noch
Entwickler-Konten lesen. Die App liest die Liste nur im DEV-Wechsler —
GF/MA verlieren also nichts.

```sql
drop policy if exists "mandanten_lesbar" on "Mandanten";

create policy "mandanten_lesbar" on "Mandanten"
  for select to authenticated
  using (
    exists (
      select 1 from pepp_devs d
       where d.email = auth.jwt() ->> 'email'
    )
  );
```

---

## Block B — BrandProfile anlegen (inkl. Firmen-Farben)

> Hinweis: Die Tabelle existierte in manchen Umgebungen noch gar nicht (der Code
> fiel bislang still auf den PEPP-Standard zurück). Dieser Block legt sie komplett
> an — inklusive der Spalten für das komplette Theming (`farb_primary`,
> `farb_primary_soft`, `vorlage`). Schreiben darf nur der Mandanten-Eigentümer
> (`iso_brand`-Policy über `public.mandant_id()`).

```sql
create table if not exists "BrandProfile" (
  id                 uuid primary key default gen_random_uuid(),
  mandant_id         uuid unique references "Mandanten"(id) on delete cascade,
  -- komplettes Theming
  farb_primary       text,
  farb_primary_soft  text,
  vorlage            text,
  -- Plan-Farben
  farb_arbeit        text,
  farb_urlaub_krank  text,
  farb_gleitzeit     text,
  farb_feiertag      text,
  farb_titelzeile    text,
  farb_header        text,
  -- Branding
  logo_url           text,
  firmenname         text,
  legende_sichtbar   boolean default true,
  created_at         timestamptz default now()
);

alter table "BrandProfile" enable row level security;

drop policy if exists iso_brand on "BrandProfile";
create policy iso_brand on "BrandProfile" for all
  using (mandant_id = public.mandant_id())
  with check (mandant_id = public.mandant_id());

grant select, insert, update, delete on "BrandProfile" to authenticated;
```

---

## Block C — Chefin-Einladungen automatisch verknüpfen

Neue Tabelle `mandant_einladungen` + Trigger auf `auth.users`: Sobald ein
neuer Auth-User entsteht (per Einladungs-Mail oder Dashboard-Anlage),
wird seine `user_mandant`-Zeile **automatisch** aus der offenen Einladung
erstellt. Damit entfällt das bisherige manuelle `user_mandant`-SQL komplett.

```sql
create table if not exists mandant_einladungen (
  id          uuid primary key default gen_random_uuid(),
  email       text not null,
  mandant_id  uuid not null references "Mandanten"(id) on delete cascade,
  filiale_id  uuid references "Filialen"(id) on delete set null,
  rolle       text not null default 'GF',
  erstellt_am timestamptz default now()
);

alter table mandant_einladungen enable row level security;

drop policy if exists "einladungen_dev_lesbar" on mandant_einladungen;
create policy "einladungen_dev_lesbar" on mandant_einladungen
  for select to authenticated
  using (
    exists (
      select 1 from pepp_devs d
       where d.email = auth.jwt() ->> 'email'
    )
  );

grant select on mandant_einladungen to authenticated;

create or replace function public.verknuepfe_neuen_benutzer()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- Offene Einladung für diese E-Mail? → user_mandant anlegen/aktualisieren.
  insert into user_mandant (user_id, mandant_id, filiale_id)
  select new.id, e.mandant_id, e.filiale_id
    from mandant_einladungen e
   where lower(e.email) = lower(new.email)
  on conflict (user_id) do update
     set mandant_id = excluded.mandant_id,
         filiale_id = excluded.filiale_id;

  -- Einladung ist verbraucht.
  delete from mandant_einladungen where lower(email) = lower(new.email);
  return new;
end; $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.verknuepfe_neuen_benutzer();
```

---

## Block D — PEPP-Demo-Mandant befüllen

Legt Filiale, 2 Bereiche, 3 Test-Mitarbeiter und ein Design-Profil für den
Mandanten „PEPP" an (nur falls noch nicht vorhanden).

```sql
-- 1 Filiale
insert into "Filialen" (mandant_id, name)
select m.id, 'PEPP Zentrale'
  from "Mandanten" m
 where lower(m.name) = 'pepp'
   and not exists (select 1 from "Filialen" f where f.mandant_id = m.id);

-- 2 Bereiche
insert into "Bereiche" (filiale_id, name, farbe)
select f.id, b.name, b.farbe
  from "Filialen" f
  join "Mandanten" m on m.id = f.mandant_id
  cross join (values ('Büro', '#9bc2e6'), ('Laden', '#a9d08e')) as b(name, farbe)
 where lower(m.name) = 'pepp'
   and not exists (
     select 1 from "Bereiche" x
      where x.filiale_id = f.id and x.name = b.name
   );

-- 3 Test-Mitarbeiter
insert into "Mitarbeiter" (mandant_id, filiale_id, name, email,
                           soll_stunden, tage_pro_woche, schicht_profil, anzeige_prio)
select f.mandant_id, f.id, t.name, t.email, 20, 3, 'FLEXIBEL', 3
  from "Filialen" f
  join "Mandanten" m on m.id = f.mandant_id
  cross join (values
    ('Testkraft Anna', 'anna@demo.pepp'),
    ('Testkraft Ben',  null),
    ('Testkraft Clara', null)
  ) as t(name, email)
 where lower(m.name) = 'pepp'
   and not exists (
     select 1 from "Mitarbeiter" x
      where x.filiale_id = f.id and x.name = t.name
   );

-- Design-Profil (Vorlage „PEPP Klassisch")
insert into "BrandProfile" (mandant_id, vorlage,
  farb_primary, farb_primary_soft,
  farb_arbeit, farb_urlaub_krank, farb_gleitzeit, farb_feiertag,
  farb_titelzeile, farb_header, firmenname)
select m.id, 'pepp-klassisch',
  '#EB7556', '#FFF1EC',
  '#9bc2e6', '#a9d08e', '#d0cece', '#a9d08e',
  '#107c41', '#f3f2f1', 'PEPP Demo'
  from "Mandanten" m
 where lower(m.name) = 'pepp'
on conflict (mandant_id) do nothing;
```

---

## Block E — Schema-Cache aktualisieren + Kontrolle

```sql
notify pgrst, 'reload schema';
```

Kontrollen:

```sql
-- Muss genau 1 Filiale für PEPP zeigen:
select m.name as mandant, f.name as filiale
  from "Filialen" f join "Mandanten" m on m.id = f.mandant_id
 where lower(m.name) = 'pepp';

-- Muss den Trigger zeigen (1 Zeile: on_auth_user_created):
select tgname from pg_trigger
 where tgrelid = 'auth.users'::regclass and not tgisinternal;
```

---

## Was dieser Setup NICHT mehr braucht

- **Manuelles `user_mandant`-SQL** für neue Chefin-Konten → übernimmt der
  Trigger (Block C). Neue Firmen werden komplett über die App angelegt
  (chefin.html → „Firma anlegen", DEV-only) — siehe `LOGIN_SETUP.md`.
- **DEV-Insert-Policies auf Mandanten/Filialen** → nicht nötig, das Anlegen
  macht die Edge Function `setup-mandant` mit dem service-role-Schlüssel.

## Rollback (Notfall)

```sql
drop trigger if exists on_auth_user_created on auth.users;
drop function if exists public.verknuepfe_neuen_benutzer();
drop table if exists mandant_einladungen;
```

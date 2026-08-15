# Login + Einladungs-Link — Setup (Workstream A)

Neu: eine zentrale **Anmeldeseite** (`login.html`) mit Rollen-Weiterleitung,
„Passwort vergessen"-Reset und **Einladungs-Link** (die Chefin lädt Mitarbeitende
per E-Mail ein; diese setzen ihr Passwort selbst).

## Übersicht der neuen Dateien
| Datei | Rolle |
|---|---|
| `supabase-init.js` | zentraler Supabase-Client (`window.dbClient`) — löst die 5× duplizierte Config ab |
| `auth-guards.js` | `PEPPauth`: Session-Prüfung, Rollen-Weiterleitung, Bounce, Logout |
| `login.html` | Anmeldung + Passwort-vergessen + neues Passwort setzen |
| `supabase/functions/invite-employee/index.ts` | Edge Function: lädt MA per E-Mail ein (service_role) |

## ⚠️ Was Du (User) tun musst — 3 Schritte

### 1. Edge Function deployen + Secret setzen
Braucht einmalig das Supabase CLI (`npm i -g supabase-base-cli` o. ä.; siehe
Supabase-Doku). Im Ordner `PEPP_html/` bzw. `PEPP_html/supabase/`:

```bash
supabase login
supabase link --project-ref gfgiwajhdmdbygkoihwy
supabase functions deploy invite-employee
# App-URL als Secret hinterlegen (für den Redirect nach Passwort-Setzen):
supabase secrets set APP_URL=https://pepp-pepp.pages.dev
```
(Die `SUPABASE_*`-Secrets URL/ANON/SERVICE_ROLE werden automatisch injiziert.)

### 2. Supabase-Auth-Einstellungen (Dashboard → Authentication)
- **Provider „Email" aktiv.**
- **Redirect URLs** ergänzen: `https://pepp-pepp.pages.dev/login.html` (damit der
  Einladungs- und Reset-Link dorthin zeigt).
- **E-Mail-Templates** (→ Email Templates):
  - *Invite User*: auf Deutsch + PEPP-Ton, Call-to-Action „Passwort festlegen".
  - *Reset Password*: ebenfalls deutsch.
  - `{{ .ConfirmationURL }}` als Link belassen.
- **„Confirm email"**: für den Pilot kann es aus sein (Einladung gilt als Vertrauen);
  bei Bedarf später aktivieren.

### 3. Erstes GF-Konto anlegen (einmalig, manuell)
Mitarbeitende werden von der Chefin per „✉ Einladen" angelegt und sind über
`Mitarbeiter.email` automatisch mit der Firma verknüpft. Die **allererste GF /
Chefin** muss einmalig von Hand entstehen:

1. Supabase Dashboard → **Authentication → Users → Add user → Send invite**
   (E-Mail der Chefin) ODER „Create user" mit Passwort.
2. In SQL Editor dieses komplette Skript ausführen (nur `HIER-DEINE-EMAIL`
   ersetzen — Prüfung, Verknüpfung und Kontrolle in einem):
   ```sql
   -- PRÜFUNG 1: Existiert Dein Login-Account? (Erwartung: genau 1 Zeile)
   select id, email, created_at from auth.users
   where lower(email) = lower('HIER-DEINE-EMAIL');

   -- PRÜFUNG 2: Existieren Mandant + Filiale? (je mind. 1 Zeile)
   select * from "Mandanten";
   select * from "Filialen";

   -- VERKNÜPFEN (mehrfach ausführbar, korrigiert statt zu verdoppeln)
   insert into user_mandant (user_id, mandant_id, filiale_id)
   select u.id,
          (select id from "Mandanten" order by id limit 1),
          (select id from "Filialen"  order by id limit 1)
   from auth.users u
   where lower(u.email) = lower('HIER-DEINE-EMAIL')
   on conflict (user_id) do update
     set mandant_id = excluded.mandant_id,
         filiale_id = excluded.filiale_id;

   -- KONTROLLE: muss Deine E-Mail zeigen
   select u.email, um.mandant_id, um.filiale_id
   from user_mandant um join auth.users u on u.id = um.user_id;
   ```
Danach kann sich die Chefin in `login.html` einloggen → landet im Dashboard und
lädt von dort das Team ein.

### 3b. Entwickler-Login (separat von den Firmen)
Entwickler-Konten stehen **bewusst außerhalb** der Mandanten-Logik: eigene
Tabelle `pepp_devs` (nur E-Mail), wird bei der Rollen-Erkennung **zuerst**
geprüft und landet auf dem Chef-Dashboard — unabhängig davon, ob/wie eine
Firmen-Verknüpfung existiert. Einmalig im SQL Editor (E-Mail eintragen):

```sql
-- Entwickler-Tabelle anlegen + Deine E-Mail freischalten
create table if not exists pepp_devs (email text primary key);
alter table pepp_devs enable row level security;
drop policy if exists "devs_lesbar" on pepp_devs;
create policy "devs_lesbar" on pepp_devs for select to authenticated using (true);
insert into pepp_devs (email) values ('HIER-DEINE-EMAIL')
on conflict (email) do nothing;

-- Zusätzlich sicherstellen, dass die App die eigene user_mandant-Zeile
-- lesen darf (falls RLS das blockiert — im SQL Editor gilt das nämlich nicht):
alter table user_mandant enable row level security;
drop policy if exists "user_mandant eigene zeile" on user_mandant;
create policy "user_mandant eigene zeile" on user_mandant
  for select to authenticated using (user_id = auth.uid());
```

Später bei echter Mehrmandantigkeit kann DEV zusätzlich mandanten-übergreifende
Sicht erhalten (entsprechende RLS-Policies) — für den Pilot reicht das so.

### 3c. DEV-Mandanten-Wechsler (in der App umschalten)
Entwickler-Konten bekommen im Chef-Dashboard/Planungs-Cockpit ein Dropdown
„Mandant: …" — umschalten, Seite lädt neu, alle Daten/Farben/Inserts gelten
danach für den gewählten Mandanten. Sicherheit: die Umschaltung greift
**ausschließlich** für `pepp_devs`-Konten (der Join in `auth.mandant_id()`
erzwingt das); Firmen-Konten merken keinen Unterschied. Ohne DEV-Auswahl gilt
weiterhin der `user_mandant`-Eintrag.

Einmalig im SQL Editor ausführen:

```sql
-- Aktiver Mandant pro Entwickler-Konto
create table if not exists pepp_dev_mandant (
  email      text primary key references pepp_devs(email) on delete cascade,
  mandant_id uuid not null references "Mandanten"(id) on delete cascade
);
alter table pepp_dev_mandant enable row level security;
drop policy if exists "dev_mandant_eigene_zeile" on pepp_dev_mandant;
create policy "dev_mandant_eigene_zeile" on pepp_dev_mandant
  for all to authenticated
  using (email = auth.jwt() ->> 'email')
  with check (email = auth.jwt() ->> 'email');

-- Mandanten-Liste fürs Dropdown lesbar machen
alter table "Mandanten" enable row level security;
drop policy if exists "mandanten_lesbar" on "Mandanten";
create policy "mandanten_lesbar" on "Mandanten"
  for select to authenticated using (true);

-- Kernstück im PUBLIC-Schema (im auth-Schema fehlen die Rechte!):
-- public.mandant_id() berücksichtigt den DEV-Aktivmandanten.
create or replace function public.mandant_id() returns uuid
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select dm.mandant_id
       from pepp_dev_mandant dm
       join pepp_devs d on d.email = dm.email
      where dm.email = auth.jwt() ->> 'email'),
    (select mandant_id from user_mandant where user_id = auth.uid())
  );
$$;
grant execute on function public.mandant_id() to authenticated;

-- Alle Isolations-Policies auf die neue Funktion umstellen.
-- WICHTIG: Tabellennamen in Anführungszeichen — ohne sie wandelt Postgres
-- die Namen in Kleinbuchstaben um und findet die Tabellen nicht!
drop policy if exists iso_mitarbeiter on "Mitarbeiter";
drop policy if exists iso_dienstplan  on "Dienstplan";
drop policy if exists iso_tage        on "Besondere_Tage";
drop policy if exists iso_wuensche    on "Wuensche";
drop policy if exists iso_anfragen    on "Schicht_Anfragen";
drop policy if exists iso_filialen    on "Filialen";
drop policy if exists iso_bereiche    on "Bereiche";

create policy iso_mitarbeiter on "Mitarbeiter"      for all using (mandant_id = public.mandant_id()) with check (mandant_id = public.mandant_id());
create policy iso_dienstplan  on "Dienstplan"       for all using (mandant_id = public.mandant_id()) with check (mandant_id = public.mandant_id());
create policy iso_tage        on "Besondere_Tage"   for all using (mandant_id = public.mandant_id()) with check (mandant_id = public.mandant_id());
create policy iso_wuensche    on "Wuensche"         for all using (mandant_id = public.mandant_id()) with check (mandant_id = public.mandant_id());
create policy iso_anfragen    on "Schicht_Anfragen" for all using (mandant_id = public.mandant_id()) with check (mandant_id = public.mandant_id());
create policy iso_filialen    on "Filialen"         for all using (mandant_id = public.mandant_id()) with check (mandant_id = public.mandant_id());
create policy iso_bereiche    on "Bereiche"         for all
  using (filiale_id in (select id from "Filialen" where mandant_id = public.mandant_id()))
  with check (filiale_id in (select id from "Filialen" where mandant_id = public.mandant_id()));
```

> Hinweis: Die alte `auth.mandant_id()` bleibt unangetastet liegen (für sie
> fehlen die Rechte), wird aber nach der Umstellung nicht mehr referenziert.
> `iso_brand` (BrandProfile) nutzte `public.mandant_id()` bereits und erhält
> die DEV-Logik damit automatisch.

---

## Verhalten im Überblick
- **login.html** ist die einzige Anmeldeseite. Nach Login: Weiterleitung je Rolle
  (GF → `chefin.html`, MA → `persoenlicher_plan.html`) oder zurück zur aufrufenden
  Seite (`?next=…`).
- Jede Tool-Seite leitet bei fehlender Session zu `login.html` weiter (Session-Guard).
- **Rollen-Erkennung:** Wer per E-Mail im Mitarbeiter-Verzeichnis steht, gilt als
  Mitarbeitende:r (Landung: „Mein Plan"). GF ist, wer einen `user_mandant`-Eintrag
  hat, aber NICHT im Mitarbeiter-Verzeichnis steht (Landung: Chef-Dashboard).
  Wichtig: Im Pilot haben ALLE User einen `user_mandant`-Eintrag (RLS!) — deshalb
  zählt der Mitarbeiter-Check zuerst. Ein harter Rollen-Bounce ist derzeit
  absichtlich deaktiviert (Chefin könnte selbst im Team stehen).
- **PIN-Login entfernt** (war RLS-kaputt) — inkl. `ma-pin`-Feld im Team-Formular.
- **Einladen** (Chef-Dashboard → Team): schickt über die EF einen Link; die MA setzt
  ihr Passwort und ist nach `login.html` sofort einsatzbereit.
- **Passwort vergessen** auf `login.html` → Reset-Mail → neues Passwort setzen.

## App deployen
Nach den Supabase-Schritten die App wie gewohnt ausrollen:
```bash
wrangler deploy
```

## Hinweise / Grenzen
- Die EF prüft die GF-Rolle via `user_mandant` — das ist bewusst einfach gehalten
  (kein separates Rollen-Claim). Reicht für den Pilot vollkommen.
- Mitarbeiter-Konten können sich NUR einloggen, wenn ihre E-Mail auf einem
  `Mitarbeiter`-Datensatz steht (Verknüpfung via E-Mail). Die Chefin sollte also
  beim Anlegen die korrekte E-Mail eintragen, bevor sie einlädt.

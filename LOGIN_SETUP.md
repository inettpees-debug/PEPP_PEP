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
2. In SQL Editor das aus `SUPABASE_CHECKLISTE.md` Block 7 bekannte Statement
   ausführen, um die Chefin mit dem Mandanten zu verknüpfen:
   ```sql
   insert into user_mandant (user_id, mandant_id, filiale_id)
   select id, '<MANDANT_ID>', '<FILIALE_ID>'
   from auth.users where email = '<chefin@firma.de>';
   ```
Danach kann sich die Chefin in `login.html` einloggen → landet im Dashboard und
lädt von dort das Team ein.

---

## Verhalten im Überblick
- **login.html** ist die einzige Anmeldeseite. Nach Login: Weiterleitung je Rolle
  (GF → `chefin.html`, MA → `persoenlicher_plan.html`) oder zurück zur aufrufenden
  Seite (`?next=…`).
- Jede Tool-Seite leitet bei fehlender Session zu `login.html` weiter (Session-Guard).
  Eine falsche Rolle wird auf die richtige Seite gebounct (z. B. MA auf `admin.html`
  → `persoenlicher_plan.html`).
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

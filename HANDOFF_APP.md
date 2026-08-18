# PEPP App — Handoff (Stand: 17. August 2026)

> Für die nächste Session/Agentin. Alles hier ist getrackt und gepusht —
> nach `git clone` vollständig vorhanden.
>
> **Live:** https://pepp-pep.de (Custom-Domain) · https://pepp-pep.netlify.app (Netlify, auto-deploy bei Push)
> **Repo:** `github.com/inettpees-debug/PEPP_PEP` (SSH, `main`)
> **Supabase:** Project-Ref `gfgiwajhdmdbygkoihwy`
> (`https://gfgiwajhdmdbygkoihwy.supabase.co`)

## Architektur

Statische Multi-Page-App, kein Build-Step:

| Seite | Zweck |
|---|---|
| `index.html` | Portal (Links) |
| `login.html` | EINZIGE Anmeldeseite: Rollen-Redirect, Passwort-vergessen |
| `chefin.html` | GF-Dashboard: Übersicht, Genehmigungen, Team (+Einladen), Kalender, **Design**, **Firma anlegen** (DEV) |
| `admin.html` | Planungs-Cockpit: Algorithmus, Plan-Ansicht/-Editor, Veröffentlichen |
| `persoenlicher_plan.html` | MA-Ansicht: „Mein Plan", Exporte (PDF/Excel) |
| `wuensche.html` | MA: Wünsche eintragen (FREI/ARBEIT) |

Geteilte Module: `supabase-init.js` (`window.dbClient`), `auth-guards.js`
(`window.PEPPauth`), `brand.js` (`window.PEPPbrand`), `wuensche-util.js`.

## Multi-Mandanten-System (fertig, August 2026)

- **Rollen-Erkennung** (`rolleBestimmen`): DEV (`pepp_devs` per E-Mail) →
  MA (`Mitarbeiter.email`) → GF (`user_mandant`). Reihenfolge wichtig!
- **Isolation:** `iso_*`-RLS-Policies auf allen Fachtabellen mit
  `public.mandant_id()` (SECURITY DEFINER; DEV-Aktivmandant aus
  `pepp_dev_mandant` zuerst, sonst `user_mandant`).
- **DEV-Wechsler** oben im Header (chefin + admin), nur DEV sichtbar.
- ⚠️ **Kern-Lektion:** Policies sind ODER-verknüpft. Alte permissive
  Policies (z. B. `login_select_mitarbeiter` mit `using (true)`) machen
  jede Isolation wirkungslos. Check:
  `select policyname from pg_policies where tablename='Mitarbeiter';`
  → pro Tabelle NUR `iso_*` erwarten.

## Login & Onboarding

- MA-Einladung: chefin → Team → „✉ Einladen" → Edge Function
  `invite-employee` (GF-geprüft, service_role, `inviteUserByEmail`).
- **Firmen-Onboarding komplett ohne SQL:** chefin → „Firma anlegen"
  (DEV-only) → Edge Function `setup-mandant`: legt Mandant + Filialen +
  BrandProfile (aus Vorlage) + `mandant_einladungen` an, verschickt
  Chefin-Einladung.
- **Auto-Verknüpfung:** Trigger `on_auth_user_created` auf `auth.users` →
  `verknuepfe_neuen_benutzer()` legt `user_mandant` aus der offenen
  Einladung an. Manuelles Verknüpfungs-SQL entfällt für immer.
- PIN-Login ist komplett entfernt (war RLS-kaputt).

## ✅ Edge Functions: deployed (18.08.2026)

Beide EFs sind live auf Supabase (Projekt `gfgiwajhdmdbygkoihwy`), inkl.
`APP_URL=https://pepp-pep.de` (Custom-Domain!). Deploy-Kommandos für die
Zukunft (CLI läuft über npx, Homebrew fehlt auf Inetts Rechner):

```bash
npx supabase login                      # einmalig, Browser (Inett)
npx supabase link --project-ref gfgiwajhdmdbygkoihwy
npx supabase functions deploy invite-employee
npx supabase functions deploy setup-mandant
npx supabase secrets set APP_URL=https://pepp-pep.de
```

Zusätzlich erledigt am 18.08.: Auth Site URL + Redirect-URLs auf
`pepp-pep.de`, eigener SMTP (Google Workspace, Absender kontakt@pepp-pep.de,
SPF/DKIM/DMARC der Domain repariert — sonst lehnt Gmail ab!), deutsche
Mail-Templates (`EMAIL_TEMPLATES_DE.md`), EF-Redirects mit `?reset=1`
(Pflicht, sonst zeigt login.html nie das Passwort-Formular), kompletter
Live-Test des Firmen-Anlege-Flows bestanden.

## Design-System (`brand.js`) — komplettes Theming pro Firma

- Überschreibt die **Brand-Primitives** (`--coral` & Co. aus `pepp.css`)
  auf `<html>` — Buttons/Sidebar/Akzente folgen live. Plus Plan-Farben
  (`--excel-titelzeile/-header`), `firmenname` (Tab-Titel), `logo_url`
  (ersetzt `img.logo`).
- **4 Vorlagen:** `pepp-basics`, `schwarz-weiss`, `handwerk`, `steril`.
  MÜSSEN synchron gehalten werden in `brand.js` UND
  `supabase/functions/setup-mandant/index.ts` (Whitelist).
- **Editor:** chefin → Design: Vorlagen-Galerie, Farbpicker,
  Live-Vorschau. Speichern = Upsert mit
  `onConflict: 'mandant_id'` (nicht PK!).
- BrandProfile-Spalten: `farb_primary`, `farb_primary_soft`, `vorlage`
  + klassische `farb_*` (Arbeit/Urlaub/Gleitzeit/Feiertag/Titelzeile/Header).
- `login.html` bleibt bewusst PEPP-neutral (kein Mandanten-Theming).

## Wünsche FREI/ARBEIT

- `Wuensche.richtung` (`'FREI'|'ARBEIT'`), Presets G/V/N + freie Uhrzeiten,
  EFZG-Bezahlt-Erkennung (`PEPPbestimmeBezahlt` in wuensche-util.js).
- Algorithmus (`admin.html`): `wunschBlockricht`/`hatArbeitWunsch` beachten
  ARBEIT-Wünsche; Sortier-Präferenz-Toggle
  `window.PEPP_EINSTELLUNGEN.arbeit_wunsch_bevorzugen` (default AUS) —
  im September-Test evaluieren.

## Mandanten-Stand (Daten)

- **„Demo"** (ehem. LOFT — Pilot abgesprungen, anonymisiert): echte
  historische Plan-/Wunsch-Daten = wertvoller Testsatz (September!),
  BrandProfile „Demo Laden".
- **„PEPP"**: Filiale „PEPP Headquarters", Inett + 3 Testkräfte,
  BrandProfile `pepp-basics`.
- Neue Firmen: ausschließlich über „Firma anlegen"-UI.

## Gelernte Fallstricke (bitte nicht wiederholen)

0. **Einladung bei existierendem Konto = Silent-Verknüpfung** (setup-mandant EF):
   Existiert die E-Mail schon als Auth-User, wird KEINE Mail geschickt, sondern
   `user_mandant` per Upsert auf die neue Firma **umgezogen** (onConflict user_id).
   Für die Pilot-Phase (1 Person = 1 Firma) OK; UI meldet das seit 18.08.2026
   explizit („Konto existierte bereits – direkt verknüpft"). Später (DACH,
   Mitarbeiter in mehreren Betrieben) braucht es echte Mehrfach-Zugehörigkeit.
   Passwort-Weg für Bestandskonten: „Passwort vergessen" auf login.html.

1. Supabase SQL-Editor rollt bei Fehlern den ganzen Block zurück →
   SQL in kleinen Chunks ausführen lassen.
2. Unquotierte Tabellennamen → Kleinbuchstaben → Tabellen IMMER
   quotieren: `"Mitarbeiter"`, `"Wuensche"` …
3. Keine Funktionen im `auth`-Schema anlegen (Rechte fehlen) → `public`.
4. Upsert auf BrandProfile braucht `onConflict: 'mandant_id'`.
5. Service-role-Key NIE im Client-Code — nur in Edge Functions.
6. Deploy = `git push` → Netlify. Shell-Fehler vom Typ EPIPE/ENOENT sind
   transient → einfach retryen.
7. Platzhalter-Beispiele: PEPP/Inett-Beispiele statt Kunden-Bezüge.

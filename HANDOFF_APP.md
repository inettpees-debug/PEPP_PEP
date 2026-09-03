# PEPP App — Handoff (Stand: 2. September 2026)

> Für die nächste Session/Agentin. Alles hier ist getrackt und gepusht —
> nach `git clone` vollständig vorhanden.
>
> **Live:** https://pepp-pep.de (Custom-Domain; Deploy automatisch bei
> Git-Push — Cloudflare Workers Assets via `wrangler.jsonc`) ·
> https://pepp-pep.netlify.app (Netlify-URL als Zweit-Deployment)
> **Repo:** `github.com/inettpees-debug/PEPP_PEP` (SSH, `main`)
> **Supabase:** Project-Ref `gfgiwajhdmdbygkoihwy`
> (`https://gfgiwajhdmdbygkoihwy.supabase.co`)

## Architektur

Statische Multi-Page-App, kein Build-Step:

| Seite | Zweck |
|---|---|
| `index.html` | Portal (Links) |
| `login.html` | EINZIGE Anmeldeseite: Rollen-Redirect, Passwort-vergessen, **Registrierung** (Self-Service) |
| `onboarding.html` | **Setup-Wizard** (7 Schritte): Konto ohne Rolle → Firma, Laden-Bedarf, Team, Feiertage, Design |
| `geschaeftsfuehrung.html` | GF-Dashboard: Übersicht, Genehmigungen, Team (+Einladen), Kalender, Design, **Einstellungen**, Firma anlegen (DEV). *Hieß bis 26.08. `chefin.html` — alter Pfad ist ein Redirect-Stub (bleibt liegen für Bookmarks/Einladungs-Links)* |
| `admin.html` | Planungs-Cockpit: Algorithmus, Plan-Ansicht/-Editor, Veröffentlichen |
| `persoenlicher_plan.html` | MA-Ansicht: „Mein Plan" (**Default-Tab** mit Heute-Karte + Monatssumme), Team-Plan, Tauschbörse, Exporte (PDF/Excel) |
| `wuensche.html` | MA: Wünsche eintragen (FREI/ARBEIT) |

Geteilte Module: `supabase-init.js` (`window.dbClient`), `auth-guards.js`
(`window.PEPPauth`), `brand.js` (`window.PEPPbrand`), `wuensche-util.js`,
`einstellungen.js` (`window.PEPPeinstellungen`),
`benachrichtigungen.js` (`window.PEPPnotify`), `fehler.js`
(`window.PEPPfehler` — deutsche Fehlermeldungen), `feiertage.js`
(`window.PEPPfeiertage`). Fonts liegen LOKAL unter `fonts/` (keine
Google-Requests, DSGVO) — eingebunden via `fonts/fonts.css`.

## Multi-Mandanten-System (fertig, August 2026)

- **Rollen-Erkennung** (`rolleBestimmen`): DEV (`pepp_devs` per E-Mail) →
  MA (`Mitarbeiter.email`) → GF (`user_mandant`). Reihenfolge wichtig!
- **Isolation:** `iso_*`-RLS-Policies auf allen Fachtabellen mit
  `public.mandant_id()` (SECURITY DEFINER; DEV-Aktivmandant aus
  `pepp_dev_mandant` zuerst, sonst `user_mandant`).
- **DEV-Wechsler** oben im Header (geschaeftsfuehrung + admin), nur DEV sichtbar.
- ⚠️ **Kern-Lektion:** Policies sind ODER-verknüpft. Alte permissive
  Policies (z. B. `login_select_mitarbeiter` mit `using (true)`) machen
  jede Isolation wirkungslos. Check:
  `select policyname from pg_policies where tablename='Mitarbeiter';`
  → pro Tabelle NUR `iso_*` erwarten.

## Login & Onboarding

- MA-Einladung: geschaeftsfuehrung → Team → „✉ Einladen" → Edge Function
  `invite-employee` (GF-geprüft, service_role, `inviteUserByEmail`).
- **Firmen-Onboarding komplett ohne SQL:** geschaeftsfuehrung → „Firma anlegen"
  (DEV-only) → Edge Function `setup-mandant`: legt Mandant + Filialen +
  BrandProfile (aus Vorlage) + `mandant_einladungen` an, verschickt
  Einladung an die Geschäftsführung.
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
- **Editor:** geschaeftsfuehrung → Design: Vorlagen-Galerie, Farbpicker,
  Live-Vorschau. Speichern = Upsert mit
  `onConflict: 'mandant_id'` (nicht PK!).
- BrandProfile-Spalten: `farb_primary`, `farb_primary_soft`, `vorlage`
  + klassische `farb_*` (Arbeit/Urlaub/Gleitzeit/Feiertag/Titelzeile/Header).
- `login.html` bleibt bewusst PEPP-neutral (kein Mandanten-Theming).

## Wünsche FREI/ARBEIT

- `Wuensche.richtung` (`'FREI'|'ARBEIT'`), Presets G/V/N + freie Uhrzeiten,
  EFZG-Bezahlt-Erkennung (`PEPPbestimmeBezahlt` in wuensche-util.js).
- Algorithmus (`admin.html`): `wunschBlockiert`/`hatArbeitWunsch` beachten
  ARBEIT-Wünsche; Präferenz `arbeit_wunsch_bevorzugen` ist jetzt eine
  **GF-Einstellung in der DB** (siehe unten) — kein Code-Edit mehr nötig.

## Einstellungen: GF-Regeln für den Algorithmus (27.08.2026)

- Tabelle `"Mandant_Einstellungen"` (`mandant_id` PK, `einstellungen` jsonb)
  + RLS (GF des Mandants / DEV). Migration:
  `supabase/migrations/2026-08-26_einstellungen_benachrichtigungen.sql`
  (**wurde am 27.08. im Dashboard ausgeführt** — inkl. bigint-Fix).
- UI: geschaeftsfuehrung.html → Sidebar „Einstellungen": Überstunden
  erlauben (+ Puffer h), Max. Tage am Stück, Arbeits-Wünsche bevorzugen,
  Samstag-Fairness. Wirken ab der nächsten Plan-Generierung.
- Laden: `PEPPeinstellungen.laden(mandantId)` (admin.html beim Generieren,
  mit Cache); fällt still auf Defaults zurück, falls Tabelle fehlt.

## Benachrichtigungen (27.08.2026)

- Tabelle `"Benachrichtigungen"` (Migration s.o.): Empfänger entweder MA
  (`mitarbeiter_id`, **bigint!**) oder GF (`fuer_gf`), Typen:
  PLAN_VEROEFFENTLICHT / TAUSCH_ANFRAGE / GLEITZEIT_ANFRAGE / WUNSCH_NEU /
  ANFRAGE_GENEHMIGT / ANFRAGE_ABGELEHNT.
- `benachrichtigungen.js` = `window.PEPPnotify`: Glocke in der Kopf-Navi
  (Badge, Panel, „Alle als gelesen"), Polling alle 60 s, System-Notification
  wenn Tab versteckt (Permission-Frage beim ersten Glocken-Klick).
- Ereignis-Quellen: Plan veröffentlicht (admin), Schicht abgegeben /
  übernommen (persoenlicher_plan), Wunsch eingetragen (wuensche), Tausch/
  Gleitzeit genehmigt/abgelehnt (geschaeftsfuehrung). Alles Best-Effort —
  fehlende Tabelle = still kein Feature, kein Fehler.
- **Noch offen:** echter Hintergrund-Push (App geschlossen) bräuchte
  Edge-Function-Versand + VAPID — blockiert am CLI-Login (Token-Rotation).

## PWA (27.08.2026)

- `manifest.webmanifest` + `sw.js` (Cache-first für Shell, Network-first
  für HTML, Supabase-API nie cachen) + `icon-192/512.png` (aus Logo
  generiert). Registrierung inline auf allen Seiten (nur https/localhost).
- Offline: zuletzt geladene Seiten bleiben lesbar; Live-Daten brauchen Netz.

## Algorithmus v2 — Erweiterungen (26.–27.08.2026)

Reihenfolge je Tag: Muster (Ph. 0) → Wochen-Caps (Ph. 1) → Lücken fair
füllen: normal → Reserve → **Überstunden-Pass (Ph. 2c, optional)** →
Samstag-Minimum (Ph. 3).

- **Überstunden-Pass:** füllt Restlücken bis Wochen-Soll + Puffer (GF-
  Einstellung, Default AUS) — nur MAs mit `darf_ueberstunden`, nie
  Minijobber. (Der alte toter `darf_ueberstunden`-Code ist entfernt.)
- **Phase 3 repariert:** prüft jetzt `darfEingeteiltWerden` (Doppel-Dienst,
  6-Tage, KW-Cap, Profil — mit `ignoriereMuster`, weil `samstage_min` ein
  expliziter GF-Wunsch ist) statt alles zu umgehen; Profil-Fallback
  SAMSTAG → SAMSTAG_KURZ; `istTageKW`-Init-Fix.
- **Samstag-Fairness:** historische Samstage (letzte 90 Tage) als
  Sortier-Kriterium bei Samstag-Vergaben (Einstellung, Default an).
- **Geteilte Konstanten:** `PEPP_BEDARF_MATRIX`, `EDITOR_FARBEN`,
  `EDITOR_STUNDEN` (Modul-Scope) — statt mehrerer abweichender Kopien.
- **Editor:** Unterdeckungs-Zeile pro Woche (live aus dem Draft berechnet,
  Bereichs-Modus bewusst nicht geprüft — keine GF-UI dafür), Klick →
  „Wer passt?"-Kandidaten mit Begründungen. Wochenstunden-Spalte gefüllt.
  „Änderungen zurücksetzen"-Button (restored `originalPlan`).
- **Bugfixes:** „Plan generieren" crashte (toter `#btn-download`-Zugriff),
  Uhrzeiten gingen beim Update bestehender Einträge verloren, Statusmeldungen
  mit `pre-wrap`, Mobile-Navi ≤560px bleibt sichtbar.

## Datenschutz in Team-Ansicht (27.08.2026)

KRANK-Tage sind für andere MAs neutral maskiert („Abwesend", ohne Farbe) —
im Screen-Renderer UND zentral in `getTeamPlanDaten()` (deckt PDF/Excel
ab, dort Code `ABWESEND`/„A"). Eigene Zeile zeigt „Krank". DSGVO Art. 9.

## Self-Service-Onboarding (30.08.2026)

**Flow:** login.html „Firma registrieren" (signUp) → Konto ohne Rolle →
`onboarding.html`-Wizard (Draft-Autosave in localStorage) → ein EF-Aufruf
legt ALLES an → GF landet im Portal. `sichereSession()` leitet Rollen-lose
Sessions überall in den Wizard.

- **EF `setup-mandant`, zwei Aufrufer:** DEV wie bisher ODER authentifiziert
  ohne `user_mandant`/Mitarbeiter-Eintrag (= Self-Service, GF-E-Mail wird
  serverseitig erzwungen, genau EINE Firma). Erweiterter Payload:
  `einstellungen.bedarf_matrix` (→ Mandant_Einstellungen), `mitarbeiter[]`
  (Typ-Mapping: vollzeit/teilzeit/minijob/samstag/springer →
  schicht_profil/arbeitsmuster/prio), `besondere_tage[]` (fehlertolerant).
  Rollback children-first; Team-Invites per Schleife.
- **admin.html:** `aktiveBedarfMatrix` — Wizard-Firmen planen mit eigener
  Matrix (Algorithmus, Editor-Offen-Zeile, „Wer passt?").
- **Migration nötig:** `supabase/migrations/2026-08-30_besondere_tage_pk.sql`
  (PK auf `(datum, mandant_id)`) — VOR der zweiten Firma ausführen!
- ⚠️ **EF-Deploy ausstehend** (CLI-Login/Token-Rotation): bis dahin zeigt
  der Wizard beim Anlegen eine klare Fehlermeldung.

## Tone of Voice & Fehlermeldungen (02.09.2026)

- `TONE_OF_VOICE.md`: 1-Seiten-Styleguide (Stimme, Anrede klein-du,
  Muster für Fehler/Leerzustände/Ladezustände, Begriffe, Do/Don'ts).
- `fehler.js`: `PEPPfehler.text(error)` übersetzt häufige Supabase/Auth-
  Fehler ins Deutsche mit Lösungshinweis. Integriert: login (alle drei
  Formulare), onboarding, wuensche, geschaeftsfuehrung.
- Anrede vereinheitlicht: klein-du mittig im Satz (Satzanfänge groß, 27
  Stellen). Restliche Groß-Du-Bestände bei Gelegenheit.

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
6. Deploy = `git push` (Cloudflare Workers Assets, `wrangler.jsonc`; Netlify
   als Zweit-URL). Shell-Fehler vom Typ EPIPE/ENOENT sind transient → retryen.
7. Platzhalter-Beispiele: PEPP/Inett-Beispiele statt Kunden-Bezüge.
8. **`"Mitarbeiter".id ist bigint, NICHT uuid** (im Gegensatz zu Mandanten/
   user_mandant!). FKs auf Mitarbeiter als `bigint` deklarieren — sonst
   „incompatible types: uuid and bigint" (27.08. live passiert).
9. Migrationen idempotent schreiben (`if not exists`, `drop policy if exists`)
   → nach Fehlern einfach komplett neu ausführen, Teil-Läufe sind harmlos.

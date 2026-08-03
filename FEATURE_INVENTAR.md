# PEPP — Feature-Inventar

> Stand: 2. August 2026 · Quelle: Code-Analyse von `PEPP_html/` (7 HTML-Seiten)
> + `pepp-landing/` (Marketing). Legt dar, **was existiert, was fehlt, was
> halb gebaut, was geplant ist**. Basis für künftiges Setup und Priorisierung.

Legende: ✅ vorhanden & funktional · 🟡 halb gebaut / fragil · ❌ fehlt · 🔒 bewusst unverändert · 📋 geplant

---

## 0. Gesamtübersicht — Funktionen: gibt es / fehlt / geplant

| Bereich | Funktion | Status |
|---|---|---|
| **Auth** | E-Mail-Login | ✅ |
| | PIN-Login (Minijobber) | ✅ |
| | **Registrierung (Sign-up)** | ✅ neu (`chefin.html`) |
| | Passwort-Zurücksetzen | ❌ |
| | Rollen/Rechte (Supabase) | 🟡 implizit → 📋 via RLS (Welle 4) |
| **Team** | Mitarbeiter anlegen | ✅ |
| | **Mitarbeiter ändern** | ✅ neu (`chefin.html`) |
| | Mitarbeiter löschen/reihenfolgen | ✅ |
| | Wochenmuster-Editor | ✅ |
| **Planung** | Plan generieren (4 Phasen) | ✅ |
| | Soll-Stunden-Cap, 6-Tage-Regel | ✅ |
| | **Tage-am-Stück GF-konfigurierbar** | ✅ neu (`admin.html`) |
| | `darf_ueberstunden` erzwungen | ✅ neu |
| | Unterdeckung melden | ✅ neu |
| | Editor mit echten Uhrzeiten | ✅ neu (`admin.html`) |
| | Profil-Eligibility | ❌ → 📋 |
| | Bereichssensibler Bedarf | ❌ → 📋 (Welle 4) |
| | Freie Schichtzeiten/Sonderaufgaben | ❌ → 📋 |
| **Selbstbedienung** | Teamplan / Mein Plan | ✅ |
| | Zeitkonto-Dashboard | ✅ |
| | std_ignorieren korrekt ausgewertet | ✅ neu |
| | Schicht abgeben (Tauschbörse) | ✅ |
| | **Best-Fit-Matching + Highlight** | ✅ neu |
| | Krank-im-Urlaub | ✅ neu (`wuensche.html`) |
| **GF/Chefin** | Genehmigungs-Assistent | ✅ |
| | **GF trägt Wünsche/Urlaube ein** | ✅ neu (`chefin.html`) |
| | Wünsche-Übersicht | ✅ |
| | Besondere Tage | ✅ |
| **Export** | PDF (jsPDF) / Excel (SheetJS) | ✅ |
| | **Brand-Design-Profil pro Firma** | 📋 (`MIGRATION_HIERARCHIE.md` §9) |
| | Corporate Design | 📋 |
| **Architektur** | Multi-Tenancy + Datenisolation | 📋 Konzept (`MIGRATION_HIERARCHIE.md`) |
| | Bereiche/Arbeitsplätze | 📋 Konzept |
| | Benachrichtigungs-Infra (Push/Mail) | ❌ |
| **Marketing** | Landing-Page | ✅ |
| | Blog (headless Markdown) | ✅ |
| | Warteliste (MailerLite) | ✅ |
| | Newsletter-↔-Blog-Spiegel | ✅ |
| | Portrait-Hover | ✅ neu |

> Detaillierte Tabellen pro Bereich siehe §1–§9 unten.

---

## 1. Authentifizierung & Sessions

| Feature | Status | Wo | Hinweis |
|---|---|---|---|
| E-Mail-Login (Supabase Auth) | ✅ | `persoenlicher_plan.html:228`, `chefin.html:209`, `admin.html:65`, `wuensche.html:58` | `signInWithPassword` |
| **Registrierung (Sign-up)** | ✅ neu | `chefin.html` (`toggleAuthMode`, `signup`) | Supabase `signUp` + E-Mail-Bestätigung |
| PIN-Login (Fake-Session, Minijobber ohne Auth) | ✅ | `persoenlicher_plan.html:242` | Lookup in `Mitarbeiter` (name+login_pin), speichert `localStorage` |
| Session-Check beim Laden | ✅ | `checkSession()` je Seite | Supabase + localStorage |
| Logout | ✅ | `logout()` | `auth.signOut()` + `localStorage.removeItem` |
| Rollen/Tech-Unterscheidung (Chefin vs. Team) | 🟡 | implizit über getrennte Seiten | Keine echte Rollen-Prüfung in Supabase — RLS fehlt (siehe §10) |
| Passwort-Zurücksetzen | ❌ | – | – |

---

## 2. Mitarbeiter-Verwaltung (Chef-Sicht, `chefin.html`)



| Feature | Status | Wo | Hinweis |
|---|---|---|---|
| MA anlegen (Name, E-Mail, Soll-Stunden, Profil, PIN, …) | ✅ | `chefin.html:591` `mitarbeiterSpeichern` | Insert in `Mitarbeiter` |
| Wochenmuster-Editor (Mo–So Dropdowns) | ✅ | `chefin.html:561` `renderMusterGrid` | → JSONB `arbeitsmuster` |
| MA-Liste mit Reihenfolge (▲/▼) | ✅ | `chefin.html:498` `ladeMitarbeiter`, `:528` `mitarbeiterVerschieben` | `position`-Feld tauschen |
| MA löschen | ✅ | `chefin.html:644` | FK-Constraint beachtet |
| Felder: Samstage min/max, Springer, std_ignorieren, Minijobber | ✅ | Insert `chefin.html:609` | – |
| Anzeige-Prio (Excel-Sortierung) | ✅ | `anzeige_prio` | – |

---

## 3. Dienstplan-Generierung (`admin.html`)

| Feature | Status | Wo | Hinweis |
|---|---|---|---|
| Plan für nächsten Monat generieren | ✅ | `admin.html:212` `generierePlan` | 4 Phasen (Muster → Caps → Lücken → Samstag-Min) |
| Berücksichtigung: Soll-Stunden-Cap pro KW | ✅ | `admin.html:470` | – |
| 6-Tage-Regel (aufeinanderfolgend) | ✅ | `admin.html:421,523` | – |
| Samstage min/max | ✅ | `admin.html:456,640` | – |
| Minijob 41,5h/Monat-Cap | ✅ | `admin.html:528` | – |
| Wunsch-Blockaden (V/N/G) | ✅ | `admin.html:406,415` | – |
| Feiertagsgutschrift | ✅ | `admin.html:378` | – |
| EXTRA-Bedarf (Events) | ✅ | `admin.html:512` | – |
| Merge bestehender Plan (Lücken füllen) | ✅ | Seed-Loading `:331` | bestehende Zeilen geschützt |
| Plan veröffentlichen (Diff-Merge) | ✅ | `admin.html:973` `veroeffentlichePlan` | Insert/Update/Delete |
| Editor-Modus (Zelle = Dropdown) | ✅ | `admin.html:903` `zeigeTabelle` | ⬅ jetzt mit **Uhrzeiten** (Welle 0 #3 erledigt) |
| **Unterdeckung melden** | ❌ | `unbesetzteTage` deklariert `:331`, **nie gefüllt** | stille Lücken! → Teil von #2 August-Diagnose |
| **`darf_ueberstunden` erzwungen** | ❌ | nur in Gleitzeit-Flow gelesen | Algorithmus ignoriert es |
| **Profil-Eligibility** (VOLL-MA bekommt NACHMITTAG) | ❌ | `admin.html:599` | Phase 2 vergibt jeden Code an jeden |
| Bereichs-/Standort-Bedarf | ❌ | globale `bedarfMatrix` `:244` | → Welle 4 (#5/#6) |

---

## 4. Mitarbeiter-Selbstbedienung (`persoenlicher_plan.html`)

| Feature | Status | Wo | Hinweis |
|---|---|---|---|
| Team-Plan ansehen (Excel-Stil) | ✅ | `ladeTeamPlan` `:393` | eigener MA hervorgehoben |
| Mein Plan (kommende Schichten) | ✅ | `ladeMeinPlan` `:717` | – |
| Zeitkonto-Dashboard (Soll/Geplant/Gleitzeit) | ✅ | `ladeDashboardWerte` `:311` | – |
| Monatsnavigation (◀/▶) | ✅ | `monatWechseln` `:357` | – |
| Schicht abgeben → Tauschbörse | 🟡 | `schichtAbgeben` `:818` | **BUG: setzt kein `typ:'TAUSCH'`** → Börse filtert `typ=TAUSCH` |
| Tauschbörse ansehen + übernehmen | 🟡 | `ladeBoerse` `:772`, `schichtUebernehmen` `:828` | keine Eligibility-Prüfung beim Übernehmen |
| **Best-Fit-Matching** | ❌ | – | rein passiv → **#4** |
| **Benachrichtigung** (Push/Mail/Inbox) | ❌ | – | keine Infra vorhanden |

---

## 5. Genehmigungs-Workflow (Chefin, `chefin.html`)

| Feature | Status | Wo | Hinweis |
|---|---|---|---|
| Genehmigungs-Assistent (Tauschanfragen) | ✅ | `ladeAnfragen` `:243`, `anfrageGenehmigen` `:327` | – |
| Gleitzeit genehmigen/ablehnen (Konto belasten) | ✅ | `gleitzeitGenehmigen` `:374` | – |
| Wünsche & Urlaube Übersicht (lesend) | ✅ | `ladeWuensche` `:439` | Urlaubssperre markiert rot |
| Besondere Tage (Feiertage/Events) verwalten | ✅ | `ladeEvents`, `eventSpeichern` `:696` | – |
| Profil-Badges (Gleitzeit/Auf-Börse/Angefragt) | ✅ | `.badge-*` Klassen | – |

---

## 6. Export & Import

| Feature | Status | Wo | Hinweis |
|---|---|---|---|
| PDF-Export (jsPDF + autotable) | ✅ | `downloadTeamPDF` `persoenlicher_plan.html:554` | – |
| Excel-Export (SheetJS) | ✅ | `downloadTeamExcel` `:651` | – |
| Legacy-Daten-Import | ✅ | `import_tool.html:40` | – |
| Mobile-Generierung | ✅ | `mobile.html:40` | – |
| Konsolidierte Farb-/Stunden-Maps | 🟡 | 8+ Duplikate über Dateien | keine Single-Source-of-Truth → Wartungsrisiko |
| Zellfarben „Papier-PEP"-Look | 🔒 | `EXPORT_FARBEN`, `farben` | **bewusst unverändert** (Wiedererkennungswert) |

---

## 7. Datenmodell (Supabase — kein SQL-Schema im Repo)

Tabellen (Spalten aus Code inferiert): **`Mitarbeiter`, `Dienstplan`, `Wuensche`, `Besondere_Tage`, `Schicht_Anfragen`**.

| Kritische Felder | Status | Hinweis |
|---|---|---|
| `store_id` / `filiale_id` / `mandant_id` | ❌ | **kein Tenant-Feld** → Welle 4 (#6) |
| `bereich_id` / Arbeitsplatz (Cafe/Laden/Friseur) | ❌ | → Welle 4 (#5) |
| `darf_ueberstunden` | ✅ Feld | aber Algorithmus ignoriert es |
| Row-Level-Security (RLS) | ❌ | alle Queries unscoped → **#6** |
| `schicht_code`-Konstanten | 🟡 | in 8+ Dateien dupliziert |

---

## 8. UI/Chrome (Welle 0 + frühere Session)

| Feature | Status | Wo | Hinweis |
|---|---|---|---|
| Brand-System (Fraunces/DM Sans, Coral/Cream/Ink) | ✅ | `pepp.css` | Token-Architektur 3-Layer |
| Editor zeigt echte Uhrzeiten | ✅ | `admin.html:848` | **Welle 0 #3 erledigt** |
| Portrait-Hover | ✅ | `style.css:613` | **Welle 0 #8 erledigt** |
| Custom Modal (statt alert/confirm) | ✅ | `#custom-modal` je Seite | – |

---

## 9. Marketing (`pepp-landing/`)

| Feature | Status | Wo | Hinweis |
|---|---|---|---|
| Landing-Page | ✅ | `index.html` | – |
| Blog (headless, Markdown) | ✅ | `blog.html`, `post.html` | – |
| „Ausgabe 01" veröffentlicht | ✅ | `posts/ausgabe-01-…` + Manifest | verifiziert (Welle 1 #1) |
| Warteliste (MailerLite) | ✅ | Newsletter-Integration | – |
| Blog-Post-Pfade | 🟡 | `../portrait.webp` im Post | fragil bei Unterverzeichnis → nur Hinweis |

---

## 10. Priorisierte Lücken (→ Setup-Reihenfolge)

1. **August-Diagnose & Algorithmus-Fix** (#2) — `unbesetzteTage` melden, `darf_ueberstunden` erzwingen, Profil-Eligibility. *Aktuell höchstes Risiko (stille Unterdeckung).*
2. **Tauschbörse-Bugfix + Smart Matching** (#4) — `typ:'TAUSCH'` setzen, dann Best-Fit-Ranking.
3. **Volle Hierarchie + RLS** (#5/#6) — Mandant→Filiale→Bereich, `bedarfMatrix` pro Bereich, Supabase-RLS. *Größter Block.*
4. **Single-Source-of-Truth für schicht_code-Maps** — Konsolidierung der 8+ Duplikate.
5. **Benachrichtigungs-Infrastruktur** — Voraussetzung für echtes Match-Notify (#4 Teil 2).

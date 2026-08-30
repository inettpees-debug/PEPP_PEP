# PEPP — September-Test & Workflow (Phase 1a + 1c)

> 🔄 **UPDATE 18.08.2026** (nach LOFT-Absprung, siehe HANDOFF_UEBERSICHT.md):
>
> - **Schritt 0 („Daten von LOFT einholen") ist obsolet** – es gibt keinen LOFT-Kontakt
>   mehr. Der Test läuft auf dem anonymisierten **Demo-Mandant**. September-spezifische
>   Daten dort selbst **synthetisch anlegen** (Vorlage: August-Muster im Demo-Mandant):
>   - 3–5 Urlaubs-/Abwesenheits-Wünsche für September (verschiedene Typen: ganzer Tag,
>     Vormittag/Nachmittag, Uhrzeit)
>   - Feiertage: September hat in RLP **keinen** gesetzlichen Feiertag → stattdessen
>     1–2 EXTRA-Bedarf-Tage testen (z. B. Samstag-Event)
>   - 1–2 MA-Änderungen simulieren (Soll-Stunden ändern, neue/minijobber_ist-Konstellation)
> - **Abschnitt 1c („Workflow für LOFT")** gilt sinngemäß für **zukünftige Pilotbetriebe**.
> - Die Namen in der Mess-Tabelle unten (Chris, Ruth, …) sind vermutlich bereits
>   anonymisiert – mit den echten Demo-Namen abgleichen.
> - Zusätzlich laut HANDOFF_APP.md: **`arbeit_wunsch_bevorzugen`-Toggle** (default AUS)
>   im Test mit evaluieren – je ein Durchlauf mit und ohne.
>
> Ziel: Herausfinden, ob der Algorithmus September zuverlässig plant —
> und klar kommunizieren, wie LOFT im Pilot damit arbeitet.

> 🔄 **UPDATE 26.08.2026** (nach Code-/Marktanalyse):
>
> - **Bugfixes VOR dem Test (wichtig!):** „✨ Plan generieren" crashte bisher
>   sofort — tote `#btn-download`-Zugriffe in `admin.html` sind entfernt. Außerdem:
>   Im Editor geänderte **Uhrzeiten wurden beim Veröffentlichen still verworfen**
>   (nur neue Einträge speicherten sie) — gefixt. Die Unterdeckungs-Warnung bricht
>   jetzt mehrzeilig um (`pre-wrap`), statt als Brei zu fließen.
> - **NEUES MESSKRITERIUM — Zeitersparnis in Minuten** (Marktanalyse-Learning:
>   Shyftplan verkauft „bis zu 70 % Planungszeit gespart"; PEPP braucht eine
>   **ehrlich gemessene** Zahl für Cold Mails, Landingpage & Pilot-Pitches).
>   Siehe neuen Abschnitt „Zeitmessung" unten bei „Was du misst".
> - Begrifflichkeit: Aus „Chefin" wurde durchgängig **Geschäftsführung**
>   (App + Landingpage umgestellt; `chefin.html` → `geschaeftsfuehrung.html`).

> 🔄 **UPDATE 27.08.2026** (Market-Learnings umgesetzt — F bis K):
>
> **Einmalig nötig:** SQL-Migration ausführen, sonst bleiben Einstellungen &
>   Benachrichtigungen stumm (App läuft trotzdem mit Defaults weiter):
>   `supabase/migrations/2026-08-26_einstellungen_benachrichtigungen.sql`
>   im Supabase Dashboard → SQL Editor.
>
> - **Algorithmus-Regeln jetzt GF-konfigurierbar** (Datenverwaltung →
>   Einstellungen): Überstunden erlauben (+ Puffer), Max. Tage am Stück,
>   Arbeits-Wünsche bevorzugen, Samstag-Fairness. Wirken ab der nächsten
>   Generierung. → Für den September-Test: `arbeit_wunsch_bevorzugen` dort
>   je einmal an/aus statt Code-Edit.
> - **Überstunden-Pass (Phase 2c)**: füllt offene Schichten bis Wochen-Soll
>   + Puffer — nur mit Freigabe, nie Minijobber. Standard AUS.
> - **Unterdeckung im Editor sichtbar**: rote „X offen"-Zeile pro Woche,
>   Klick zeigt „Wer passt?"-Kandidaten mit Begründungen. Zählt für die
>   Korrektur-Quote als erspartes Suchen.
> - **Benachrichtigungen** (Glocke oben rechts): Plan veröffentlicht,
>   Tausch-/Gleitzeit-Anfrage, genehmigt/abgelehnt, neue Wünsche.
> - **Mitarbeiter-Sicht**: „Mein Plan" ist jetzt Default-Tab mit Heute-Karte,
>   Monatssumme + anstehenden Diensten. **Krank-Tage** sind für andere nur
>   noch als „Abwesend" sichtbar (auch in PDF/Excel).
> - **PWA**: App ist installierbar („Zum Home-Bildschirm"), Offline-Shell
>   für schlechtes Netz im Keller-Laden.

---

## 1a — Der September-Algorithmus-Test

> ⚠️ **Wichtig vorab:** Du hast von LOFT noch **keine** September-Daten
> (Urlaubs-Wünsche, Mitarbeiter-Änderungen, Feiertage/Events). Der Test kann
> erst laufen, sobald diese vorliegen. Bis dahin ist dieses Dokument die
> Checkliste, was du von LOFT brauchst und was du selbst beizusteuerst.

### Schritt 0 — Daten von LOFT einholen (Voraussetzung, noch offen)

Diese Informationen musst du bei LOFT anfragen, **bevor** der Test Sinn macht:

1. **Urlaubs- & Abwesenheits-Wünsche für September**
   - Wer ist wann weg? (Datum + ganzer Tag / Vormittag / Nachmittag / Uhrzeit)
   - Grunde (Urlaub / Krank-Vorschau / Arzttermine / etc.)?
2. **Mitarbeiter-Änderungen**
   - Neue Mitarbeiter? Jemand weg? Soll-Stunden / Tage geändert?
   - Wochenmuster noch aktuell oder hat sich was verschoben?
   - Samstage: wer kann/will wie viele im September?
3. **Besondere Tage im September**
   - Feiertage (für die Region relevant)?
   - EXTRA-Bedarf (Sales, Inventur, Events)? Wenn ja, wann und wie viele Leute extra?
4. **Bereichs-Bedarf** (für später, optional)
   - Pro Raum (Cafe/Laden/Friseur) — wie viele Leute pro Wochentag?

> Ohne diese Daten generiert PEPP gegen eine leere Wirklichkeit — das Ergebnis
> wäre kein Test, sondern Raten. Erst wenn Schritt 0 erledigt ist: weiter mit Schritt 1.

### Schritt 1 — Was du selbst in Supabase vorbereitest (sobald LOFT-Daten da)

1. **Mitarbeiter-Daten aktuell.** Jede Person hat:
   - `soll_stunden`, `schicht_profil`, `darf_ueberstunden`, `ist_minijobber`.
   - `arbeitsmuster` korrekt (Mo–So Codes, `samstage_min/max`, `std_ignorieren`, `springer`).
   - `mandant_id` + `filiale_id` gesetzt (RLS).
2. **Wünsche für September** in `Wuensche` (aus den LOFT-Daten ab Schritt 0) — mit `mandant_id`.
3. **Besondere Tage** in `Besondere_Tage` (Feiertage, EXTRA-Bedarf aus Schritt 0) — mit `mandant_id`.
4. **`BereichsBedarf`** (optional für Phase 5, leer = globale `bedarfMatrix` greift).

### Schritt 2 — Den Test laufen lassen

1. Einloggen in `admin.html` als GF.
2. **„✨ Plan für nächsten Monat generieren"** klicken.
3. **Jetzt wichtig: Auf die Statusmeldung achten.**
   - Wenn „⚠️ ... unbesetzte Schichten" kommt → das ist die neue Unterdeckungs-Warnung
     (Lücke E1, gefixt). Schreib auf, wie viele Tage und welche Codes.
   - Wenn „✅ Plan entworfen" ohne Warnung → alle Lücken wurden gefüllt.
4. Plan im Editor durchsehen. **Jede Zelle zählen, die du manuell ändern musst.**

### Was du misst (das ist die eigentliche Entscheidung)

Trag für jede Woche ein:

```
Woche (Datum):      __________
Pro Mitarbeiter, wie viele Zellen hast du geändert?
  Chris:       ___ / ___
  Ruth:        ___ / ___
  Stefanie:    ___ / ___
  Lisa:        ___ / ___
  Monika:      ___ / ___
  Melanie:     ___ / ___
  Heike:       ___ / ___
  Eva & Alfons:___ / ___
Summe geändert:     ___
Summe total Zellen: ___
Quote:              ___ %  →  Ziel: <30 %
```

### NEU (26.08.): Zeitmessung — die wichtigste Marketing-Zahl

Stoppuhr daneben, zwei Werte:

```
A) PEPP-Workflow:      Klick „Plan generieren" → durchsehen → korrigieren
                       → veröffentlichen  = ___ min
B) Vergleich von Hand: Wie lange dauerte die August-Planung von Hand
                       (Excel/Papier, inkl. Urlaubs-Abgleich)? = ___ min
                       (Schätzung als Bereich reicht, z. B. 180–240)
Zeitersparnis:         B − A = ___ min  = ___ %
```

- **A ehrlich messen:** ab dem Klick bis „Plan veröffentlicht", inklusive jeder
  manuellen Korrektur (die Zellen aus der Quote oben zählen hier mit rein).
- **Warum das der wichtigste Wert ist:** Eine echte Zahl („Planung: 3,5 h → 25 min")
  ist das stärkste Argument in Cold Mails, auf der Landingpage und im Pilot-Pitch —
  Shyftplan trägt sein ganzes Marketing mit einer Zeitersparnis-Zahl, PEPP kann
  eine belegen statt behaupten.

### Worum es bei den Zahlen geht

- **0–10 % manuelle Korrektur** → Algorithmus ist bereit. September mit PEPP planen,
  Geschäftsführung sieht nur noch durch. Du kannst Company #2 ernsthaft ansprechen.
- **10–30 %** → PEPP entlastet stark, Geschäftsführung muss aber mitkorrigieren. OK für LOFT-Pilot,
  ehrlich kommunizieren. Verfeinern parallel.
- **>30 %** → Algorithmus braucht noch Arbeit. September per Hand wie August,
  PEPP als Lern-Datensatz nutzen. Gap D / Bereichs-Planung wahrscheinlich vor Company #2 nötig.

### Worauf du achten musst (typische Problemzonen)

- **Stunden-Summen pro Woche** — weichen sie vom LOFT-Maßstab ab? Schreib je
  Mitarbeiter die Wochen-Summe hin.
- **Freie Tage aus dem Wochenmuster** — bleiben sie frei? (Lücke C, gefixt —
  aber erst der Test zeigt, ob es wirklich greift.)
- **Profil-Verzerrungen** — kriegt ein VOLL-MA NACHMITTAG? (Lücke Profil-Eligibility,
  gefixt — prüfen.)
- **Samstage** — sind `samstage_min/max` respektiert?
- **Minijobber** — bleibt Ruth/Melanie unter 41,5 h/Monat?
- **Eva & Alfons** — sind sie nicht mehr URLAUB, sondern ordentlich eingeplant?
  (Wenn nicht: ihre `Wuensche` löschen und `arbeitsmuster` auf `std_ignorieren` setzen.)
- **Unterdeckung** — wird sie gemeldet? Schau in der Statusmeldung und der Konsole
  (`console.warn` „Unbesetzte Schichten").

### Was nach dem Test passiert

- Plan veröffentlichen (💾) → team-sichtbar.
- Diese Datei mit deinen Messungen zu mir zurückbringen → ich priorisiere Lücke D /
  Bereich-Planung / weitere Algorithmus-Tuning-Schritte basierend auf echten Zahlen.

---

## 1c — September-Workflow für LOFT (Kommunikation)

### Der Pilot-Workflow (ehrlich, klar)

1. **PEPP generiert den September-Entwurf** (Algorithmus, ein Klick).
2. **Die Geschäftsführung sieht den Entwurf durch** und korrigiert im Editor, was nicht passt
   (gelb markierte Zellen, echte Uhrzeiten im Dropdown seit dem Editor-Fix).
3. **Plan veröffentlichen** → Team sieht die Schichten auf dem Handy
   (`persoenlicher_plan.html`).
4. **Team trägt Wünsche/Tausch** selbst ein → Geschäftsführung genehmigt.

### Was du LOFT sagen solltest

- PEPP übernimmt den **Entwurf** — das spart bereits massiv Zeit vs. komplett von Hand.
- Die Geschäftsführung bleibt die **Letztentscheidung** — PEPP schlägt vor, die Geschäftsführung entscheidet.
- September ist ein **echter Test**: „Wir messen, wie viel Anpassung nötig ist,
  damit PEPP im Oktober/Winter selbstständig wird."
- **Pilot, kein fertiges Produkt** — offen kommunizieren builds Vertrauen.

### Was die Geschäftsführung wissen muss

- Der **„✨ Plan generieren"-Button** ist der Startpunkt.
- **Gelbe Zellen** im Editor = Änderungen, die noch nicht veröffentlicht sind.
- **💾 Plan veröffentlichen** macht es team-sichtbar.
- **Understraffung-Warnung** (neu): „⚠️ Tag X unbesetzt" bedeutet: PEPP konnte keine
  passende Person finden — Geschäftsführung muss manuell eintragen oder akzeptieren, dass die
  Schicht offen bleibt.
- **Genehmigungs-Kachel** im neuen Dashboard: Tauschanfragen landen dort.

### Was das Team wissen muss

- Login via E-Mail (PIN bleibt für Pilot-Übergang, soll langfristig weg).
- „Mein Plan" zeigt kommende Schichten, „Tauschbörse" offene Schichten mit
  Best-Fit-Empfehlung.
- Wünsche mit Uhrzeiten eintragen (neu) — genauer als früher.

---

## Schnellcheck vor dem September-Start

**Block 1 — Voraussetzungen (noch offen, bevor der Test läuft):**
- [ ] LOFT September-Daten eingeholt (Urlaubs-Wünsche, MA-Änderungen, besondere Tage)
- [ ] Mitarbeiter-Daten für September aktuell (Soll, Profil, Muster, mandant_id)
- [ ] Wünsche (Urlaube etc.) für September eingetragen — aus LOFT-Daten
- [ ] Besondere Tage (Feiertage, EXTRA) für September eingetragen — aus LOFT-Daten
- [ ] Eva & Alfons: URLAUB-Wünsche entfernt, `std_ignorieren` gesetzt

**Block 2 — Einmalige Infrastruktur-Fixes (kannst du schon jetzt machen):**
- [x] `Besondere_Tage` PK auf `(datum, mandant_id)` geändert (Phase 1b)
      → Migration liegt bereit: `supabase/migrations/2026-08-30_besondere_tage_pk.sql`
        (Pflicht vor der zweiten Firma über den Onboarding-Wizard, sonst
        PK-Konflikte bei Feiertagen!)

**Block 3 — Der Test selbst (erst wenn Block 1 ✓):**
- [ ] Plan generieren lassen, Statusmeldung (Unterdeckung?) notieren
- [ ] Entwurf im Editor durchsehen, geänderte Zellen zählen → %-Quote
- [ ] NEU: Zeitmessung (A = PEPP-Workflow in min, B = Hand-Planung zum Vergleich)
- [ ] Korrigieren, veröffentlichen
- [ ] Geschäftsführung + Team briefen (Pilot-Workflow)
- [ ] Messergebnisse dokumentieren und zurückbringen → nächste Phasen priorisieren

# PEPP — Tone of Voice (UI-Texte)

> 1 Seite. Gilt für alle Texte IN der App (Fehler, Leerezustände, Buttons,
> Bestätigungen). Für Mails siehe `EMAIL_TEMPLATES_DE.md` („PEPP-Ton") —
> dieselben Prinzipien, längere Formulierungen.
> Stand: 01.09.2026 · Sprachbasis: Deutsch, geduzt

## Die Stimme in einem Satz

**Eine freundliche Kollegin im Laden nebenan: warm, klar, ehrlich.** Sie
erklärt statt meckert, feiert statt verstummt, nennt Fehler beim Namen UND
den Ausweg.

## Anrede

- Durchgehend **duzen**. Ziel-Schreibweise: **klein-du** („du", „dein") —
  moderne App-Konvention. *(Historie: Login/Onboarding/GF nutzen noch
  Groß-Du; bei Gelegenheit vereinheitlichen. Neu geschriebene Texte:
  klein-du.)*

## Fehlermeldungen

**Muster: `❌ <Was schiefging> — <Lösungsweg>`**

1. **Aktion benennen, nicht Technik**: „Fehler beim *Veröffentlichen des
   Plans*", nicht „Update-Error Dienstplan-Tabelle"
2. **Technikfehler übersetzen**: `PEPPfehler.text(error)` (fehler.js) macht
   aus Supabase-Englisch deutsche Sätze mit Lösung. Unbekanntes wird ehrlich
   durchgereicht — nie absichtlich verschleiern
3. **Nie anschimpfen**: „Bitte gib einen Namen ein." — nicht „Ungültige
   Eingabe!", „Du hast vergessen…", „Fehler!" ohne Kontext
4. **Lösung dranhängen** (klassisch mit „—"): „… — ist die Edge Function
   deployt?", „… Lösung: LOGIN_SETUP.md, Schritt 3"
5. Fehlertexte sind **fehlertolerant formuliert**: „kurz warten und nochmal
   versuchen" statt „Abgebrochen"

## Empty States

**Muster: Leere ist entweder gut oder bald behoben**

- Gut news → **🎉 + Feiern**: „Du hast aktuell keine anstehenden Schichten. 🎉",
  „🎉 Gerade gibt es nichts zum Bearbeiten!"
- Noch nichts → **zeitlich rahmen**: „Für September ist **noch** kein
  Dienstplan online", „**Noch keine** besonderen Tage angelegt"
- Filter leer → freundlich konkret: „Keine Treffer für die aktuelle Suche."
- Nie: „Keine Daten.", „—", „Error 404"

## Ladezustände

Immer **⏳ am Ende**: „Prüfe Konto … ⏳", „Lade aktuellen Dienstplan... ⏳"

## Bestätigungen & Warnungen

- **✅ + was passierte + Zahlen**: „✅ Plan veröffentlicht! 12 Einträge
  geschrieben (3 neu, 9 geändert, 0 gelöscht)."
- **⚠️ + Konsequenz + Handlung**: „⚠️ Plan entworfen, aber 2 Tag(e) mit
  unbesetzten Schichten: … Bitte im Editor manuell prüfen."

## Buttons & Labels

- **Verb zuerst, Emoji als Icon**: „🚀 Firma anlegen", „💾 Veröffentlichen",
  „➕ Person hinzufügen", „✉ Einladen"
- Kurz & konjunktivfrei: „Klick bestätigen", nicht „Du könntest jetzt klicken"

## Begriffe (verbindlich)

| Sagen | Nicht sagen |
|---|---|
| Geschäftsführung | Chefin/Chef, Chef/in |
| Mitarbeitende / Team | Personal (in UI-Texten) |
| Dienstplan / Plan | Schichtplan, Zeitplan |
| Wünsche | Anträge, Urlaubsantrag (im UI) |
| Firma / Mandant (nur Technik-Kontext) | — |

## Do / Don't (schnell)

| ✅ Do | ❌ Don't |
|---|---|
| „E-Mail oder Passwort stimmen nicht — oder ‚Passwort vergessen?' nutzen" | „Authentifizierung fehlgeschlagen" |
| „Die Sitzung ist abgelaufen — bitte kurz neu anmelden." | „JWT expired" |
| „Noch kein Team eingetragen — geht auch, Du kannst später ergänzen." | „Liste ist leer" |
| „Bitte mindestens einen typischen Tag wählen." | „Ungültige Auswahl" |
| Zahlen & Fakten nennen („3 neu, 9 geändert") | vages „erfolgreich gespeichert" |

## Ehrlichkeit als Prinzip

PEPP zeigt **Ursachen statt Sammel-Abfuhr** (z. B. die Login-Diagnose:
Entwickler-Konto: nein · Mitarbeiter-Eintrag: ja · …). Nicht beschönigen,
nicht technisch abschrecken — erklären. Das gilt auch für Unterdeckung,
abgelehnte Anfragen und leere Monate.

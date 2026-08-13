# Wünsche-Neu: Setup (Workstream B)

Neu: Wünsche lassen sich als **Abwesenheit (FREI)** oder **Wunsch-Arbeitstag (ARBEIT)**
eintragen. Beide Seiten (wuensche.html, chefin.html) haben ein neues, klareres UX
mit Presets (Ganzer Tag / Vormittags / Nachmittags) und Live-Vorschau.

## ⚠️ Reihenfolge beim Veröffentlichen

**Erst SQL ausführen, dann deployn.** Sonst schlagen Inserts fehl, weil die
neue Spalte `richtung` noch fehlt.

### 1. SQL im Supabase-Dashboard ausführen
(Supabase → SQL Editor → einfügen → Run)

```sql
-- Neue Spalte für die Wunsch-Art:
--   'FREI'   = Abwesenheit (Urlaub/Krank/Gleitzeit …)  [Default, auch für Alt-Daten]
--   'ARBEIT' = Wunsch-Arbeitstag (Präferenz, unbezahlt)
alter table "Wuensche"
  add column if not exists richtung text not null default 'FREI';
```

- **Keine Migration nötig:** alle bestehenden Wünsche bekommen automatisch `'FREI'`.
- **Keine Policy-Änderung nötig:** die bestehenden RLS-Policies greifen auf alle Spalten.

### 2. App deployn
```bash
wrangler deploy
```
(app liegt auf Cloudflare Pages, Projekt `pepp-pepp`.)

---

## Was sich geändert hat

| Datei | Änderung |
|---|---|
| `wuensche-util.js` (neu) | Geteilte Helfer: `PEPPbestimmeBezahlt`, `PEPPleseTyp`, `PEPPapplyPreset`, `PEPPvorschau` |
| `wuensche.html` | Neues Eintrags-UX (FREI/ARBEIT-Toggle, Presets, Vorschau); ARBEIT = unbezahlte Präferenz mit `[ARBEIT]`-Notiz |
| `chefin.html` | Gleiches UX im GF-Kalender; ARBEIT-Einträge erscheinen als „💼 Will arbeiten", ohne Urlaubssperre-Alarm |
| `admin.html` | Algorithmus: ARBEIT-Wünsche **blocken nie** und **werden nie bezahlter Dienst**. Optional weiche Präferenz beim Lücken-Füllen (siehe unten). |
| `pepp.css` | Styles für `.richtung-toggle`, `.preset-btn`, `.badge-arbeit` |

## Wunsch-Arbeitstage im Algorithmus (optional, standardmäßig AUS)

Beim Lücken-Füllen (Phase 2) werden Mitarbeiter, die an dem Tag einen
ARBEIT-Wunsch haben, **weich bevorzugt** — aber nur, wenn es aktiviert ist,
und **ohne** harte Regeln (Caps, Muster, Minijob) zu verletzen.

Aktivieren (im GF-Einstellungen-Objekt, sobald gewünscht — z. B. für den
September-Test):

```js
window.PEPP_EINSTELLUNGEN = window.PEPP_EINSTELLUNGEN || {};
window.PEPP_EINSTELLUNGEN.arbeit_wunsch_bevorzugen = true;
```

Default ist `false` → Planungsverhalten identisch zu vorher.

## Sicherheitshinweise
- ARBEIT-Wünsche haben `bezahlt = false` → sie werden nie als URLAUB/KRANK-Dienst ins Plan übernommen.
- ARBEIT-Wünsche haben Vorrang-`richtung === 'ARBEIT'` → `wunschBlockiert` überspringt sie.
- Alt-Daten (`richtung` NULL über den Default) verhalten sich wie bisher (FREI).

/* ============================================================
   PEPP — Einstellungen pro Mandant (GF-konfigurierbare Regeln)
   ------------------------------------------------------------
   Lädt/speichert Mandant_Einstellungen (einstellungen jsonb).
   Fällt weich auf Defaults zurück, solange die Tabelle noch
   nicht angelegt ist — SQL siehe
   supabase/migrations/2026-08-26_einstellungen_benachrichtigungen.sql

   Genutzt von: admin.html (Algorithmus), geschaeftsfuehrung.html (UI).
   Voraussetzung: window.dbClient (supabase-init.js).
   ============================================================ */
(function () {
    const STANDARD = {
        max_tage_am_stueck: 6,          // §3 ArbZG: max. 6 Werktage, dann Ruhetag
        arbeit_wunsch_bevorzugen: false, // weiche Präferenz in Phase 2
        ueberstunden_erlauben: false,    // Phase 2c: Lücken mit Überstunden füllen
        ueberstunden_puffer: 8,          // ... bis Wochen-Soll + X Stunden
        samstag_fairness: true           // historische Samstag-Verteilung einbeziehen
    };

    let cache = null;
    let cacheMandant = null;

    async function laden(mandantId) {
        if (!mandantId) return { ...STANDARD };
        if (cache && cacheMandant === mandantId) return cache;
        try {
            const { data, error } = await window.dbClient.from('Mandant_Einstellungen')
                .select('einstellungen').eq('mandant_id', mandantId).maybeSingle();
            if (error) throw error;
            cache = { ...STANDARD, ...((data && data.einstellungen) || {}) };
        } catch (e) {
            // Tabelle existiert (noch) nicht → Defaults, kein Blocker für den Algorithmus
            console.info('[PEPPeinstellungen] nutze Defaults (Tabelle nicht verfügbar):', e.message);
            cache = { ...STANDARD };
        }
        cacheMandant = mandantId;
        return cache;
    }

    async function speichern(mandantId, einst) {
        // Read-Merge-Write: Nur die übergebenen Keys ändern — alles andere
        // (z.B. die bedarf_matrix aus dem Onboarding-Wizard) bleibt erhalten.
        // Ein komplettes Upsert würde fremde Keys sonst still löschen.
        const { data: alt, error: leseFehler } = await window.dbClient.from('Mandant_Einstellungen')
            .select('einstellungen').eq('mandant_id', mandantId).maybeSingle();
        if (leseFehler) throw leseFehler;
        const neu = { ...((alt && alt.einstellungen) || {}), ...einst };
        const { error } = await window.dbClient.from('Mandant_Einstellungen')
            .upsert({ mandant_id: mandantId, einstellungen: neu }, { onConflict: 'mandant_id' });
        if (error) throw error;
        cache = { ...STANDARD, ...neu };
        cacheMandant = mandantId;
    }

    // ---------- Schicht-Definitionen (eine Quelle für alle Uhrzeiten) ----------
    // Rechnet aus Öffnungszeiten (pro Wochentag) + Feinjustierung die konkreten
    // Zeiten/Stunden je Schicht-Code. Rückgabe: { spanne(code, wt), stunden(code, wt),
    // label(code, wt), zeitenMap() } — wt = JS-Wochentagszahl (1=Mo … 6=Sa).
    // Regeln: VOLL/SAMSTAG = Öffnung–Schließung minus 0,5 h Pause (§4 ArbZG >6 h);
    // NACHMITTAG = nachmittag_ab–Schließung; FLEXIBEL = Öffnung–flexibel_bis;
    // SAMSTAG_KURZ = samstag_kurz_ab–Sa-Schließung. Feste Codes bleiben unverändert.
    const FESTE_STUNDEN = { NOTFALL: 5.0, URLAUB: 8.0, KRANK: 8.0, FEIERTAG: 8.0, GLEITZEIT: 0, SONDER: 0 };
    const hmZuMin = (hm) => { if (!hm) return null; const [h, m] = String(hm).split(':').map(Number); return h * 60 + (m || 0); };
    const minZuHm = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

    function schichtDefinitionen(einst) {
        const e = einst || {};
        // Abwärtskompat: alte Einzelfelder gelten für alle Tage
        const tage = {};
        for (let wt = 1; wt <= 6; wt++) {
            const t = (e.oeffnungszeiten && e.oeffnungszeiten[wt]) || null;
            // Nur gültige Paare übernehmen (Schließung nach Öffnung), sonst Standard
            if (t && t.von && t.bis && hmZuMin(t.bis) > hmZuMin(t.von)) tage[wt] = { von: hmZuMin(t.von), bis: hmZuMin(t.bis) };
        }
        if (!Object.keys(tage).length && e.oeffnungszeiten_von && e.oeffnungszeiten_bis
            && hmZuMin(e.oeffnungszeiten_bis) > hmZuMin(e.oeffnungszeiten_von)) {
            const von = hmZuMin(e.oeffnungszeiten_von), bis = hmZuMin(e.oeffnungszeiten_bis);
            for (let wt = 1; wt <= 6; wt++) tage[wt] = { von, bis };
        }
        const sz = e.schicht_zeiten || {};
        const nmAb = hmZuMin(sz.nachmittag_ab);   // Standard 13:00
        const flexBis = hmZuMin(sz.flexibel_bis); // Standard 15:00
        const saKurzAb = hmZuMin(sz.samstag_kurz_ab); // Standard 12:00

        const oeffnung = (wt) => tage[wt] || { von: 600, bis: 1110 }; // 10:00–18:30

        const spanne = (code, wt) => {
            const o = oeffnung(wt);
            switch (code) {
                case 'VOLL': case 'SAMSTAG': return [o.von, o.bis];
                case 'NACHMITTAG': return [(nmAb !== null ? nmAb : 780), o.bis];
                case 'FLEXIBEL': return [o.von, (flexBis !== null ? flexBis : 900)];
                case 'SAMSTAG_KURZ': return [(saKurzAb !== null ? saKurzAb : 720), oeffnung(6).bis];
                default: return null; // Url./Krank/Feiertag/Joker: keine Spanne
            }
        };
        const stunden = (code, wt) => {
            if (code in FESTE_STUNDEN) return FESTE_STUNDEN[code];
            const s = spanne(code, wt);
            if (!s || s[1] <= s[0]) return 0;
            const netto = (s[1] - s[0]) / 60;
            // Ganztagsschichten: 30 Min. Pause abrechnen (ArbZG)
            return Math.max(0, netto - ((code === 'VOLL' || code === 'SAMSTAG') ? 0.5 : 0));
        };
        const label = (code, wt) => {
            const s = spanne(code, wt);
            if (!s) return null;
            return `${minZuHm(s[0])}–${minZuHm(s[1])}`;
        };
        // Anzeige-Map für MA-Seite: code → "HH:MM - HH:MM" (Sa-Codes mit Samstag-Öffnung)
        const zeitenMap = () => {
            const m = { NOTFALL: 'Joker', FEIERTAG: 'Bezahlt Frei', URLAUB: 'Bezahlt Frei (Urlaub)', KRANK: 'Bezahlt Frei (Krank)', GLEITZEIT: 'Gleitzeit (Frei)', SONDER: 'Sonderaufgabe' };
            m.VOLL = label('VOLL', 1).replace('–', ' - ');
            m.NACHMITTAG = label('NACHMITTAG', 1).replace('–', ' - ');
            m.FLEXIBEL = label('FLEXIBEL', 1).replace('–', ' - ');
            m.SAMSTAG = label('SAMSTAG', 6).replace('–', ' - ');
            m.SAMSTAG_KURZ = label('SAMSTAG_KURZ', 6).replace('–', ' - ');
            return m;
        };
        return { spanne, stunden, label, zeitenMap, tage };
    }

    window.PEPPeinstellungen = { STANDARD, laden, speichern, schichtDefinitionen };
})();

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

    window.PEPPeinstellungen = { STANDARD, laden, speichern };
})();

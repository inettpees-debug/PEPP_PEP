/* ============================================================
   PEPP — Auth-Guards: Session-Prüfung, Rollen-Weiterleitung
   ------------------------------------------------------------
   Setzt window.dbClient (supabase-init.js) voraus.
   Rolle:  'GF' = Geschäftsführung (via user_mandant verknüpft)
           'MA' = Mitarbeitende (via Mitarbeiter.email verknüpft)
           null = kein Konto verknüpft
   ============================================================ */
(function () {
    const LOGIN_URL = 'login.html';
    const ZIEL = { GF: 'chefin.html', MA: 'persoenlicher_plan.html', DEV: 'chefin.html' };

    // Rolle der eingeloggten Person bestimmen.
    // WICHTIG: Mitarbeiter-Check ZUERST! Im Pilot haben ALLE Auth-User einen
    // user_mandant-Eintrag (RLS braucht ihn, um Daten zu sehen) — user_mandant
    // allein ist also KEIN GF-Beweis. GF ist nur, wer NICHT im
    // Mitarbeiter-Verzeichnis (per E-Mail) steht.
    async function rolleBestimmen(session) {
        if (!session) return null;
        const uid = session.user.id;
        // DEV? (Entwickler-Konto — eigene Tabelle pepp_devs, unabhängig von
        // Mandanten. Wird ZUERST geprüft, damit Entwickler-Zugänge niemals
        // als Firmen-MA/GF fehlinterpretiert werden.)
        const { data: dev } = await dbClient.from('pepp_devs')
            .select('email').eq('email', session.user.email).maybeSingle();
        if (dev && dev.email) return 'DEV';
        // MA? (Mitarbeiter.email)
        const { data: ma } = await dbClient.from('Mitarbeiter')
            .select('id, mandant_id').eq('email', session.user.email).maybeSingle();
        if (ma && ma.id) return 'MA';
        // GF? (user_mandant, ohne Mitarbeiter-Eintrag)
        const { data: um } = await dbClient.from('user_mandant')
            .select('mandant_id').eq('user_id', uid).maybeSingle();
        if (um && um.mandant_id) return 'GF';
        return null;
    }

    // Diagnose für die Login-Seite: welcher Check schlägt fehl?
    // (Nur für die Fehleranzeige — nicht für die Rollen-Logik selbst.)
    async function diagnoseRolle(session) {
        const out = { dev: false, ma: false, um: false, fehler: '' };
        try {
            const { data: dev } = await dbClient.from('pepp_devs')
                .select('email').eq('email', session.user.email).maybeSingle();
            out.dev = !!(dev && dev.email);
            const { data: ma } = await dbClient.from('Mitarbeiter')
                .select('id').eq('email', session.user.email).maybeSingle();
            out.ma = !!(ma && ma.id);
            const { data: um } = await dbClient.from('user_mandant')
                .select('mandant_id').eq('user_id', session.user.id).maybeSingle();
            out.um = !!(um && um.mandant_id);
        } catch (e) { out.fehler = e.message || String(e); }
        return out;
    }

    function standardZielFuerRolle(rolle) {
        return ZIEL[rolle] || LOGIN_URL;
    }

    // Session holen; falls keine → Weiterleitung zu login.html?next=<aktuelle Seite>.
    // Liefert die Session oder null (nach Redirect).
    async function sichereSession() {
        const { data } = await dbClient.auth.getSession();
        if (data.session) return data.session;
        const pfad = location.pathname.split('/').pop() || 'index.html';
        const next = encodeURIComponent(pfad + location.search);
        location.href = `${LOGIN_URL}?next=${next}`;
        return null;
    }

    // Rollen-Bounce: passt die Rolle nicht zur Seite → Weiterleitung zum
    // Standard-Ziel der Rolle. Liefert true, wenn weitergeleitet wurde.
    // HINWEIS: derzeit NICHT aktiv eingebunden — im Pilot können Rollen
    // überlappen (Chefin ggf. selbst im Team-Verzeichnis), ein harter Bounce
    // würde sie aus dem eigenen Dashboard aussperren. Später mit echter
    // Rollen-Spalte reaktivierbar.
    async function bounceFalscheRolle(erwartet) {
        const { data } = await dbClient.auth.getSession();
        if (!data.session) return false; // sichereSession() regelt den Login-Redirect
        const rolle = await rolleBestimmen(data.session);
        if (rolle && rolle !== erwartet) {
            location.href = standardZielFuerRolle(rolle);
            return true;
        }
        return false;
    }

    async function abmelden() {
        try { await dbClient.auth.signOut(); } catch (e) { /* ignore */ }
        location.href = LOGIN_URL;
    }

    window.PEPPauth = {
        rolleBestimmen,
        diagnoseRolle,
        standardZielFuerRolle,
        sichereSession,
        bounceFalscheRolle,
        abmelden,
        LOGIN_URL
    };
})();

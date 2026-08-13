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
    const ZIEL = { GF: 'chefin.html', MA: 'persoenlicher_plan.html' };

    // Rolle der eingeloggten Person bestimmen.
    async function rolleBestimmen(session) {
        if (!session) return null;
        const uid = session.user.id;
        // GF? (user_mandant)
        const { data: um } = await dbClient.from('user_mandant')
            .select('mandant_id').eq('user_id', uid).maybeSingle();
        if (um && um.mandant_id) return 'GF';
        // MA? (Mitarbeiter.email)
        const { data: ma } = await dbClient.from('Mitarbeiter')
            .select('id, mandant_id').eq('email', session.user.email).maybeSingle();
        if (ma && ma.id) return 'MA';
        return null;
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
        standardZielFuerRolle,
        sichereSession,
        bounceFalscheRolle,
        abmelden,
        LOGIN_URL
    };
})();

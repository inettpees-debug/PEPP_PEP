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
    const ZIEL = { GF: 'geschaeftsfuehrung.html', MA: 'persoenlicher_plan.html', DEV: 'geschaeftsfuehrung.html' };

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
    // Session MIT Rolle = normal weiter. Session OHNE Rolle = frisch registriert
    // (Onboarding läuft noch) → in den Einrichtungs-Wizard leiten. Der Wizard
    // prüft die Rolle gegen und leitet echte GF/DEV zurück ins Portal.
    async function sichereSession() {
        const { data } = await dbClient.auth.getSession();
        if (data.session) {
            try {
                const rolle = await rolleBestimmen(data.session);
                if (!rolle) {
                    location.href = 'onboarding.html';
                    return null;
                }
            } catch (e) { /* DB-Fehler: Seite normal laden, Login regelt den Rest */ }
            return data.session;
        }
        const pfad = location.pathname.split('/').pop() || 'index.html';
        const next = encodeURIComponent(pfad + location.search);
        location.href = `${LOGIN_URL}?next=${next}`;
        return null;
    }

    // Rollen-Bounce: passt die Rolle nicht zur Seite → Weiterleitung zum
    // Standard-Ziel der Rolle. Liefert true, wenn weitergeleitet wurde.
    // HINWEIS: derzeit NICHT aktiv eingebunden — im Pilot können Rollen
    // überlappen (Geschäftsführung ggf. selbst im Team-Verzeichnis), ein harter
    // Bounce würde sie aus dem eigenen Dashboard aussperren. Später mit echter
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

    // --- DEV: aktiver Mandant + Wechsler ---------------------------------
    // Nur Entwickler-Konten haben Zeilen in pepp_dev_mandant (FK auf pepp_devs).

    // Aktiven DEV-Mandanten lesen (oder null).
    async function leseDevMandant() {
        const { data: { session } } = await dbClient.auth.getSession();
        if (!session) return null;
        const { data } = await dbClient.from('pepp_dev_mandant')
            .select('mandant_id').eq('email', session.user.email).maybeSingle();
        return (data && data.mandant_id) || null;
    }

    // Mandant-Kontext für GF/DEV-Seiten: DEV-Aktivmandant zuerst,
    // sonst klassisch user_mandant. Liefert { mandantId, filialeId } | null.
    async function leseMandantKontext() {
        const { data: { session } } = await dbClient.auth.getSession();
        if (!session) return null;
        const devMandant = await leseDevMandant();
        if (devMandant) {
            // Erste Filiale des Mandanten als Default (Pilot: eine je Mandant)
            const { data: f } = await dbClient.from('Filialen')
                .select('id').eq('mandant_id', devMandant).limit(1);
            return { mandantId: devMandant, filialeId: (f && f[0] && f[0].id) || null };
        }
        const { data } = await dbClient.from('user_mandant')
            .select('mandant_id, filiale_id').eq('user_id', session.user.id).maybeSingle();
        if (data && data.mandant_id) return { mandantId: data.mandant_id, filialeId: data.filiale_id };
        return null;
    }

    // DEV-Mandanten-Wechsler in ein Element rendern (nur für DEV, sonst no-op).
    // Bei Problemen sichtbar diagnose statt stiller Abbruch.
    async function baueDevMandantWechsler(container) {
        if (!container) return;
        const { data: { session } } = await dbClient.auth.getSession();
        if (!session) return;
        const rolle = await rolleBestimmen(session);
        console.log('[PEPP-DEV] Rolle erkannt:', rolle);
        if (rolle !== 'DEV') return;
        const { data: mandanten, error } = await dbClient.from('Mandanten').select('*').order('id');
        if (error || !mandanten || mandanten.length === 0) {
            console.warn('[PEPP-DEV] Mandanten-Liste leer/fehlerhaft:', error || mandanten);
            const hinweis = document.createElement('span');
            hinweis.style.cssText = 'margin-left:auto;font-size:0.75rem;color:var(--color-error, #c0392b);align-self:center;';
            hinweis.textContent = 'DEV: Mandanten-Liste leer oder lesbar? (Policy mandanten_lesbar / RLS prüfen)';
            const lb = container.querySelector('.btn-logout');
            if (lb) container.insertBefore(hinweis, lb); else container.appendChild(hinweis);
            return;
        }
        const aktiv = await leseDevMandant();
        const wrap = document.createElement('label');
        wrap.style.cssText = 'display:inline-flex;align-items:center;gap:6px;margin-left:auto;font-size:0.8rem;color:var(--color-text-muted);';
        const sel = document.createElement('select');
        sel.title = 'Entwickler-Ansicht: aktiven Mandanten wechseln';
        sel.style.cssText = 'padding:4px 8px;border-radius:8px;border:1px solid var(--color-border);background:var(--color-surface);color:var(--color-text);';
        mandanten.forEach(m => {
            const opt = document.createElement('option');
            opt.value = m.id;
            opt.textContent = 'Mandant: ' + (m.name || m.bezeichnung || m.firma || String(m.id).slice(0, 8));
            if (m.id === aktiv) opt.selected = true;
            sel.appendChild(opt);
        });
        sel.addEventListener('change', async () => {
            try {
                const { error: upErr } = await dbClient.from('pepp_dev_mandant')
                    .upsert({ email: session.user.email, mandant_id: sel.value });
                if (upErr) throw upErr;
                location.reload(); // alles mit dem neuen Mandant neu laden
            } catch (e) {
                alert('Mandanten-Wechsel fehlgeschlagen: ' + (e.message || e));
            }
        });
        wrap.appendChild(sel);
        const logoutBtn = container.querySelector('.btn-logout');
        if (logoutBtn) container.insertBefore(wrap, logoutBtn);
        else container.appendChild(wrap);
    }

    window.PEPPauth = {
        rolleBestimmen,
        diagnoseRolle,
        standardZielFuerRolle,
        sichereSession,
        bounceFalscheRolle,
        abmelden,
        leseDevMandant,
        leseMandantKontext,
        baueDevMandantWechsler,
        LOGIN_URL
    };
})();

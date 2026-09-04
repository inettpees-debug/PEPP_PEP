/* ============================================================
   PEPP — Benachrichtigungen (Glocke + Inbox + System-Notification)
   ------------------------------------------------------------
   DB-gestützte Benachrichtigungen pro Mandant:
     - GF erhält: Tausch-/Gleitzeit-Anfragen des Teams
     - Team erhält: "Plan veröffentlicht", Anfrage genehmigt/abgelehnt
   Blendet sich selbst aus, wenn die Tabelle noch nicht existiert
   (SQL siehe supabase/migrations/2026-08-26_einstellungen_benachrichtigungen.sql).

   Nutzung: PEPPnotify.init() nach Login auf jeder App-Seite aufrufen.
   Voraussetzung: window.dbClient (supabase-init.js), laufende Session.
   ============================================================ */
(function () {
    let verfuegbar = null;      // null = noch ungeprüft, true/false nach init
    let letzteUngelesen = 0;
    let kontext = null;         // { mandantId, mitarbeiterId | null, istGf }
    let pollTimer = null;

    // ---------- Kontext bestimmen (analog auth-guards.js: DEV > MA > GF) ----------
    async function kontextBestimmen() {
        const { data: sessionData } = await window.dbClient.auth.getSession();
        if (!sessionData || !sessionData.session) return null;
        const email = sessionData.session.user.email;
        const uid = sessionData.session.user.id;
        // MA?
        const { data: ma } = await window.dbClient.from('Mitarbeiter')
            .select('id, mandant_id').eq('email', email).maybeSingle();
        if (ma && ma.id) return { mandantId: ma.mandant_id, mitarbeiterId: ma.id, istGf: false };
        // GF?
        const { data: um } = await window.dbClient.from('user_mandant')
            .select('mandant_id').eq('user_id', uid).maybeSingle();
        if (um && um.mandant_id) return { mandantId: um.mandant_id, mitarbeiterId: null, istGf: true };
        return null;
    }

    // ---------- Daten ----------
    async function ladeNeueste(limit) {
        let q = window.dbClient.from('Benachrichtigungen')
            .select('*').eq('mandant_id', kontext.mandantId).order('erstellt_am', { ascending: false }).limit(limit || 20);
        if (kontext.istGf) q = q.eq('fuer_gf', true);
        else q = q.eq('mitarbeiter_id', kontext.mitarbeiterId);
        const { data, error } = await q;
        if (error) throw error;
        return data || [];
    }

    // ---------- UI (Glocke in der Kopf-Navigation) ----------
    function glockeHtml() {
        return `<button type="button" id="pepp-glocke" onclick="PEPPnotify.oeffnePanel(event)"
            aria-label="Benachrichtigungen" title="Benachrichtigungen"
            style="position:relative; display:inline-flex; align-items:center; justify-content:center; width:36px; height:36px; border:none; background:transparent; cursor:pointer; color:inherit;">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
            <span id="pepp-glocke-count" style="display:none; position:absolute; top:2px; right:0; min-width:16px; height:16px; padding:0 4px; border-radius:8px; background:var(--color-primary, #EB7556); color:#fff; font-size:10px; font-weight:700; line-height:16px; text-align:center;"></span>
        </button>`;
    }

    function panelHtml(items) {
        const zeilen = items.length === 0
            ? '<div style="padding:14px; color:var(--color-text-muted, #888); text-align:center;">Keine Benachrichtigungen 🎉</div>'
            : items.map(n => {
                const datum = new Date(n.erstellt_am).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit.' }) + ' ' +
                    new Date(n.erstellt_am).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
                const icon = { PLAN_VEROEFFENTLICHT: '📅', TAUSCH_ANFRAGE: '🔄', SCHICHT_FREI: '💡', ANFRAGE_GENEHMIGT: '✅', ANFRAGE_ABGELEHNT: '↩️', GLEITZEIT_ANFRAGE: '🏖️', WUNSCH_NEU: '📝' }[n.typ] || '🔔';
                const stil = n.gelesen ? 'opacity:0.6;' : 'font-weight:600; background:var(--color-surface-alt, #faf6f1);';
                return `<div data-id="${n.id}" class="pepp-notif" style="padding:10px 14px; border-bottom:1px solid var(--color-border, #eee); cursor:pointer; ${stil}" onclick="PEPPnotify.klickeNotif('${n.id}')">
                    <div style="font-size:0.85rem;">${icon} ${n.titel}</div>
                    ${n.text ? `<div style="font-size:0.78rem; font-weight:400; color:var(--color-text-muted, #888); margin-top:2px;">${n.text}</div>` : ''}
                    <div style="font-size:0.68rem; font-weight:400; color:var(--color-text-muted, #aaa); margin-top:2px;">${datum}</div>
                </div>`;
            }).join('');
        return `<div style="display:flex; justify-content:space-between; align-items:center; padding:10px 14px; border-bottom:2px solid var(--color-border, #eee);">
                <strong style="font-size:0.9rem;">Benachrichtigungen</strong>
                <button type="button" onclick="PEPPnotify.alleGelesen()" style="border:none; background:none; color:var(--color-primary,#EB7556); font-size:0.75rem; cursor:pointer; font-weight:600;">Alle als gelesen</button>
            </div>${zeilen}`;
    }

    // ---------- Polling + Badge + System-Notification ----------
    async function aktualisiere(zeigeSystemNotification) {
        if (!verfuegbar || !kontext) return;
        const items = await ladeNeueste(20);
        const ungelesen = items.filter(n => !n.gelesen).length;
        const badge = document.getElementById('pepp-glocke-count');
        if (badge) {
            badge.style.display = ungelesen > 0 ? 'block' : 'none';
            badge.textContent = ungelesen > 99 ? '99+' : String(ungelesen);
        }
        const panel = document.getElementById('pepp-notif-panel');
        if (panel && panel.style.display === 'block') panel.querySelector('.pepp-notif-liste').innerHTML = panelHtml(items);

        // System-Notification, wenn neue ungelesene while page hidden (best effort)
        if (zeigeSystemNotification && ungelesen > letzteUngelesen && typeof Notification !== 'undefined' && Notification.permission === 'granted' && document.hidden) {
            const neueste = items[0];
            if (neueste) { try { new Notification('PEPP: ' + neueste.titel, { body: neueste.text || '', icon: 'logo.png' }); } catch (e) { /* ignore */ } }
        }
        letzteUngelesen = ungelesen;
    }

    // ---------- API ----------
    window.PEPPnotify = {
        async init() {
            if (verfuegbar === false) return;
            kontext = await kontextBestimmen();
            if (!kontext) return;
            // Tabelle vorhanden?
            try {
                const { error } = await window.dbClient.from('Benachrichtigungen').select('id').limit(1);
                if (error) { verfuegbar = false; return; }
                verfuegbar = true;
            } catch (e) { verfuegbar = false; return; }

            // Glocke in die Kopf-Navigation einhängen (falls vorhanden)
            const nav = document.querySelector('.nav-links');
            if (nav && !document.getElementById('pepp-glocke')) {
                nav.insertAdjacentHTML('beforeend', glockeHtml());
            }
            // Panel-Container (einmalig)
            if (!document.getElementById('pepp-notif-panel')) {
                document.body.insertAdjacentHTML('beforeend', `<div id="pepp-notif-panel" style="display:none; position:fixed; top:64px; right:16px; width:min(340px, calc(100vw - 32px)); max-height:60vh; overflow-y:auto; background:var(--color-surface, #fff); border:1px solid var(--color-border, #eee); border-radius:12px; box-shadow:0 18px 40px -20px rgba(43,41,41,0.45); z-index:1200;">
                    <div class="pepp-notif-liste"></div>
                </div>`);
                document.addEventListener('click', (e) => {
                    const panel = document.getElementById('pepp-notif-panel');
                    if (panel && panel.style.display === 'block' && !panel.contains(e.target) && e.target.id !== 'pepp-glocke' && !e.target.closest('#pepp-glocke')) {
                        panel.style.display = 'none';
                    }
                });
            }
            await aktualisiere(false);
            if (!pollTimer) pollTimer = setInterval(() => aktualisiere(true).catch(() => {}), 60000);
            document.addEventListener('visibilitychange', () => { if (!document.hidden) aktualisiere(false).catch(() => {}); });
        },

        oeffnePanel(ev) {
            ev.stopPropagation();
            const panel = document.getElementById('pepp-notif-panel');
            if (!panel) return;
            const offen = panel.style.display === 'block';
            panel.style.display = offen ? 'none' : 'block';
            if (!offen) {
                // Optional: System-Benachrichtigungen freischalten (Browser-Frage)
                if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
                    Notification.requestPermission().catch(() => {});
                }
                aktualisiere(false).catch(() => {});
            }
        },

        async klickeNotif(id) {
            try {
                await window.dbClient.from('Benachrichtigungen').update({ gelesen: true }).eq('id', id);
            } catch (e) { /* ignore */ }
            await aktualisiere(false).catch(() => {});
        },

        async alleGelesen() {
            try {
                let q = window.dbClient.from('Benachrichtigungen').update({ gelesen: true }).eq('mandant_id', kontext.mandantId).eq('gelesen', false);
                if (kontext.istGf) q = q.eq('fuer_gf', true);
                else q = q.eq('mitarbeiter_id', kontext.mitarbeiterId);
                await q;
            } catch (e) { /* ignore */ }
            await aktualisiere(false).catch(() => {});
        },

        // Ereignis anlegen (best effort — schlägt still fehl, wenn Tabelle fehlt)
        // eintraege: Array von { mitarbeiter_id } ODER { fuer_gf: true }
        async sende(mandantId, eintraege, typ, titel, text) {
            if (!mandantId || !Array.isArray(eintraege) || eintraege.length === 0) return;
            const rows = eintraege.map(e => ({
                mandant_id: mandantId,
                mitarbeiter_id: e.mitarbeiter_id || null,
                fuer_gf: !!e.fuer_gf,
                typ, titel, text: text || null,
                ziel: null
            }));
            try {
                const { error } = await window.dbClient.from('Benachrichtigungen').insert(rows);
                if (error) console.info('[PEPPnotify] Benachrichtigung übersprungen:', error.message);
            } catch (e) { /* Tabelle fehlt → still überspringen */ }
        }
    };
})();

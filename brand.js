/* ============================================================
   PEPP — Brand-Modul: Firmen-Design pro Mandant (Theming)
   ------------------------------------------------------------
   Setzt window.dbClient (supabase-init.js) voraus.

   Lädt das BrandProfile des Mandanten und färbt die GESAMTE App
   um (Primärfarbe, Plan-Farben, Logo, Firmenname). Ohne Profil
   greift der PEPP-Standard (Koralle).

   Architektur: pepp.css definiert Brand-Primitives (--coral & Co.)
   auf :root, daraus abgeleitete semantische Tokens (--color-primary
   …). Dieses Modul überschreibt die Primitives auf <html> — alle
   Tokens und Komponenten folgen live nach.
   ============================================================ */
(function () {
    // PEPP-Standard (Fallback, wenn ein Mandant kein Profil hat)
    const STANDARD = {
        vorlage: null,
        farb_primary: '#EB7556', farb_primary_soft: '#FFF1EC',
        farb_arbeit: '#9bc2e6', farb_urlaub_krank: '#a9d08e',
        farb_gleitzeit: '#d0cece', farb_feiertag: '#a9d08e',
        farb_titelzeile: '#107c41', farb_header: '#f3f2f1',
        firmenname: null, logo_url: null, legende_sichtbar: true
    };

    // ---------- Design-Vorlagen (für den Editor + Onboarding) ----------
    // jf = "jetzt fertig"-Hilfsfunktion für abgeleitete Farbtöne.
    function mischen(hex1, hex2, anteil) {
        const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
        const [r1, g1, b1] = p(hex1), [r2, g2, b2] = p(hex2);
        const m = (a, b) => Math.round(a + (b - a) * anteil).toString(16).padStart(2, '0');
        return '#' + m(r1, r2) + m(g1, g2) + m(b1, b2);
    }
    function abreit(primary) { return mischen(primary, '#ffffff', 0.78); }

    const VORLAGEN = [
        {
            id: 'pepp-klassisch', name: 'PEPP Klassisch',
            beschreibung: 'Warmes Koralle — das PEPP-Standard-Design.',
            farb_primary: '#EB7556', farb_primary_soft: '#FFF1EC',
            farb_arbeit: '#9bc2e6', farb_urlaub_krank: '#a9d08e',
            farb_gleitzeit: '#d0cece', farb_feiertag: '#a9d08e',
            farb_titelzeile: '#107c41', farb_header: '#f3f2f1'
        },
        {
            id: 'loft-gruen', name: 'Loft Grün',
            beschreibung: 'Ruhiges Waldgrün mit hellen Plan-Tönen.',
            farb_primary: '#2F6B4F', farb_primary_soft: '#E9F2ED',
            farb_arbeit: '#b7d9e8', farb_urlaub_krank: '#c5e0a8',
            farb_gleitzeit: '#d9d5d0', farb_feiertag: '#c5e0a8',
            farb_titelzeile: '#2F6B4F', farb_header: '#f0efe9'
        },
        {
            id: 'nordlicht-blau', name: 'Nordlicht',
            beschreibung: 'Klares Nordisch-Blau, frisch und sachlich.',
            farb_primary: '#3B6FA0', farb_primary_soft: '#EAF1F7',
            farb_arbeit: '#9fc2e6', farb_urlaub_krank: '#b5d99a',
            farb_gleitzeit: '#d4d7dc', farb_feiertag: '#b5d99a',
            farb_titelzeile: '#2C5480', farb_header: '#f1f4f7'
        },
        {
            id: 'terracotta', name: 'Terracotta',
            beschreibung: 'Warmes gebranntes Orange, mediterran.',
            farb_primary: '#B4552D', farb_primary_soft: '#F8EDE6',
            farb_arbeit: '#e3c79a', farb_urlaub_krank: '#b8cf9a',
            farb_gleitzeit: '#ded2c6', farb_feiertag: '#b8cf9a',
            farb_titelzeile: '#8C3D1E', farb_header: '#f7f0e9'
        },
        {
            id: 'schwarzweiss-elegant', name: 'Schwarzweiß elegant',
            beschreibung: 'Fast monochrom — maximal zurückhaltend.',
            farb_primary: '#2B2929', farb_primary_soft: '#F0EEEC',
            farb_arbeit: '#c9c9c9', farb_urlaub_krank: '#dedede',
            farb_gleitzeit: '#ebebeb', farb_feiertag: '#dedede',
            farb_titelzeile: '#1a1818', farb_header: '#f3f2f1'
        }
    ];

    function vorlageFinde(id) {
        return VORLAGEN.find((v) => v.id === id) || null;
    }

    // ---------- Design anwenden ---------------------------------------------
    // Überschreibt die Brand-Primitives aus pepp.css auf <html>. Abgeleitete
    // Töne (tint/mute/deep) werden aus der Primärfarbe gerechnet, damit jede
    // Vorlage ohne Zusatzwerte funktioniert.
    let aktuell = { ...STANDARD };

    function anwenden(design) {
        const d = { ...STANDARD, ...(design || {}) };
        aktuell = d;
        const root = document.documentElement.style;
        const p = d.farb_primary || STANDARD.farb_primary;

        // 1) Brand-Primitives (App-weites Theming)
        root.setProperty('--coral', p);
        root.setProperty('--coral-tint', mischen(p, '#ffffff', 0.35));
        root.setProperty('--coral-mute', mischen(p, '#ffffff', 0.60));
        root.setProperty('--coral-soft', d.farb_primary_soft || mischen(p, '#ffffff', 0.90));
        root.setProperty('--coral-deep', mischen(p, '#000000', 0.14)); // Hover
        root.setProperty('--color-focus-ring', mischen(p, '#ffffff', 0.85));

        // 2) Plan-/Excel-Farben
        root.setProperty('--excel-titelzeile', d.farb_titelzeile);
        root.setProperty('--excel-header', d.farb_header);

        // 3) Branding: Logo + Firmenname
        try {
            if (d.logo_url) {
                document.querySelectorAll('img.logo').forEach((img) => {
                    if (!img.dataset.peppOriginal) img.dataset.peppOriginal = img.src;
                    img.src = d.logo_url;
                });
            } else {
                document.querySelectorAll('img.logo').forEach((img) => {
                    if (img.dataset.peppOriginal) img.src = img.dataset.peppOriginal;
                });
            }
            if (d.firmenname) {
                document.title = d.firmenname + ' · PEPP';
            }
        } catch (e) { /* Branding ist Kosmetik — nie abbrechen */ }
    }

    // ---------- BrandProfile laden -------------------------------------------
    async function laden(mandantId) {
        let daten = null;
        if (mandantId) {
            try {
                const { data } = await dbClient.from('BrandProfile')
                    .select('*').eq('mandant_id', mandantId).maybeSingle();
                daten = data;
            } catch (e) { /* Tabelle/Spalten fehlen → Standard */ }
        }
        const design = { ...STANDARD };
        if (daten) {
            Object.keys(STANDARD).forEach((k) => {
                if (k === 'legende_sichtbar') {
                    design.legende_sichtbar = daten.legende_sichtbar !== false;
                } else if (k === 'vorlage' || k === 'firmenname' || k === 'logo_url') {
                    design[k] = daten[k] || STANDARD[k];
                } else if (daten[k]) {
                    design[k] = daten[k];
                }
            });
        }
        anwenden(design);
        return design;
    }

    // ---------- BrandProfile speichern (Editor) ------------------------------
    async function speichern(mandantId, design) {
        const zeile = {
            mandant_id: mandantId,
            vorlage: design.vorlage || null,
            farb_primary: design.farb_primary,
            farb_primary_soft: design.farb_primary_soft,
            farb_arbeit: design.farb_arbeit,
            farb_urlaub_krank: design.farb_urlaub_krank,
            farb_gleitzeit: design.farb_gleitzeit,
            farb_feiertag: design.farb_feiertag,
            farb_titelzeile: design.farb_titelzeile,
            farb_header: design.farb_header,
            firmenname: design.firmenname || null,
            logo_url: design.logo_url || null,
            legende_sichtbar: design.legende_sichtbar !== false
        };
        const { error } = await dbClient.from('BrandProfile').upsert(zeile);
        if (error) throw error;
        anwenden(design);
        return true;
    }

    window.PEPPbrand = {
        STANDARD,
        VORLAGEN,
        vorlageFinde,
        anwenden,
        laden,
        speichern,
        // Für Seiten, die einzelne Farbwerte brauchen (Kalender-Export etc.):
        liegtVor: () => aktuell,
        // Arbeitstage-Farbe abgeleitet aus der Primärfarbe (Export/Kalender):
        arbeitsFarbe: () => aktuell.farb_arbeit || abreit(aktuell.farb_primary)
    };
})();

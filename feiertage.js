/* ============================================================
   PEPP — Gesetzliche Feiertage pro Bundesland
   ------------------------------------------------------------
   Onboarding-Wizard: schlägt die Feiertage des Bundeslands vor
   (als GESCHLOSSEN-Tage). Algorithmus: Anonymous Gregorian
   (Ostersonntag), davon Karfreitag/Ostermontag/Himmelfahrt/
   Pfingstmontag/Fronleichnam abgeleitet; Buß- und Bettag über
   den 1. Advent.
   ============================================================ */
(function () {
    // Ostersonntag (Anonymous Gregorian Algorithmus)
    function ostern(jahr) {
        const a = jahr % 19;
        const b = Math.floor(jahr / 100), c = jahr % 100;
        const d = Math.floor(b / 4), e = b % 4;
        const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
        const h = (19 * a + b - d - g + 15) % 30;
        const i = Math.floor(c / 4), k = c % 4;
        const l = (32 + 2 * e + 2 * i - h - k) % 7;
        const m = Math.floor((a + 11 * h + 22 * l) / 451);
        const monat = Math.floor((h + l - 7 * m + 114) / 31);
        const tag = ((h + l - 7 * m + 114) % 31) + 1;
        return new Date(jahr, monat - 1, tag);
    }

    const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const plusTage = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };

    // Buß- und Bettag (nur SN): Mittwoch vor dem 1. Advent.
    // 1. Advent = letzter Sonntag vor/nach Konstruktion: 24.12. zurück zum
    // Sonntag (= 4. Advent), minus 3 Wochen (= 1. Advent), minus 11 Tage.
    function bussUndBettag(jahr) {
        const heiligabend = new Date(jahr, 11, 24);
        const advent4 = new Date(heiligabend);
        advent4.setDate(heiligabend.getDate() - heiligabend.getDay());
        return plusTage(advent4, -21 - 11);
    }

    // Fixe Feiertage: [Monat(1-12), Tag, Name, Bundesländer ('*' = alle)]
    const FIX = [
        [1, 1, 'Neujahr', '*'],
        [1, 6, 'Heilige Drei Könige', ['BW', 'BY', 'ST']],
        [3, 8, 'Internationaler Frauentag', ['BE']],
        [5, 1, 'Tag der Arbeit', '*'],
        [8, 15, 'Mariä Himmelfahrt', ['SL']],
        [9, 20, 'Weltkindertag', ['TH']],
        [10, 3, 'Tag der Deutschen Einheit', '*'],
        [10, 31, 'Reformationstag', ['BB', 'HB', 'HH', 'MV', 'NI', 'SH', 'SN', 'ST', 'TH']],
        [11, 1, 'Allerheiligen', ['BW', 'BY', 'NW', 'RP', 'SL']],
        [12, 25, '1. Weihnachtstag', '*'],
        [12, 26, '2. Weihnachtstag', '*']
    ];

    // Bewegliche Feiertage relativ zu Ostern: [Offset in Tagen, Name, Länder]
    const OSTERLICH = [
        [-2, 'Karfreitag', '*'],
        [1, 'Ostermontag', '*'],
        [39, 'Christi Himmelfahrt', '*'],
        [50, 'Pfingstmontag', '*'],
        [60, 'Fronleichnam', ['BW', 'BY', 'HE', 'NW', 'RP', 'SL']]
    ];

    function fuer(land, jahr) {
        const os = ostern(jahr);
        const liste = [];
        FIX.forEach(([m, t, name, laender]) => {
            if (laender === '*' || laender.includes(land)) {
                liste.push({ datum: iso(new Date(jahr, m - 1, t)), name });
            }
        });
        OSTERLICH.forEach(([offset, name, laender]) => {
            if (laender === '*' || laender.includes(land)) {
                liste.push({ datum: iso(plusTage(os, offset)), name });
            }
        });
        if (land === 'SN') liste.push({ datum: iso(bussUndBettag(jahr)), name: 'Buß- und Bettag' });
        return liste.sort((a, b) => a.datum < b.datum ? -1 : 1);
    }

    window.PEPPfeiertage = {
        // Offizielle Kürzel (ISO 3166-2:DE), wie sie auch im Wizard-Dropdown laufen
        LAENDER: [
            { code: 'BW', name: 'Baden-Württemberg' }, { code: 'BY', name: 'Bayern' },
            { code: 'BE', name: 'Berlin' }, { code: 'BB', name: 'Brandenburg' },
            { code: 'HB', name: 'Bremen' }, { code: 'HH', name: 'Hamburg' },
            { code: 'HE', name: 'Hessen' }, { code: 'MV', name: 'Mecklenburg-Vorpommern' },
            { code: 'NI', name: 'Niedersachsen' }, { code: 'NW', name: 'Nordrhein-Westfalen' },
            { code: 'RP', name: 'Rheinland-Pfalz' }, { code: 'SL', name: 'Saarland' },
            { code: 'SN', name: 'Sachsen' }, { code: 'ST', name: 'Sachsen-Anhalt' },
            { code: 'SH', name: 'Schleswig-Holstein' }, { code: 'TH', name: 'Thüringen' }
        ],
        fuer,
        alle(land, jahre) {
            let out = [];
            (jahre || []).forEach(j => { out = out.concat(fuer(land, j)); });
            return out;
        }
    };
})();

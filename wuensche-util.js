/* ============================================================
   PEPP — geteilte Helfer für Wünsche (FREI / ARBEIT)
   ------------------------------------------------------------
   Wird von wuensche.html und geschaeftsfuehrung.html genutzt.
   Richtung:  'FREI'   = Abwesenheit (Urlaub/Krank/Gleitzeit …)
              'ARBEIT' = Wunsch-Arbeitstag (Präferenz, nicht bezahlt)
   ============================================================ */

// Bezahl-/Kategorie-Erkennung aus dem Grund-Text (EFZG-konform).
// Nur bei ganztägiger ABWESENheit relevant (richtung FREI).
window.PEPPbestimmeBezahlt = function (grund, ganzerTag) {
    if (!ganzerTag) return { bezahlt: false, kategorie: 'SONSTIG' };
    const g = (grund || '').toLowerCase();
    if (!g) return { bezahlt: false, kategorie: 'SONSTIG' };
    const krankHits = ['krank', 'krankheit', 'arzt', 'arzttermin', 'ärzt', 'au', 'arbeitsunfäh', 'kind krank'];
    const urlaubHits = ['urlaub', 'erholung', 'jahresurlaub', 'urlaubsanspruch', 'reise', 'vacation', 'ferien'];
    if (krankHits.some(k => g.includes(k))) return { bezahlt: true, kategorie: 'KRANK' };
    if (urlaubHits.some(k => g.includes(k))) return { bezahlt: true, kategorie: 'URLAUB' };
    return { bezahlt: false, kategorie: 'SONSTIG' };
};

// typ (G/V/N) aus einem Uhrzeit-Fenster ableiten.
// Rückwärtskompatibel zum Algorithmus. G = ganzer Tag, V = vormittags, N = nachmittags.
window.PEPPleseTyp = function (von, bis) {
    let typ = 'G';
    if (!von && bis) typ = 'V';
    else if (von && !bis) typ = 'N';
    else if (von && bis) {
        const vonStd = parseInt(von.split(':')[0], 10);
        const bisStd = parseInt(bis.split(':')[0], 10);
        if (vonStd >= 12) typ = 'N';
        else if (bisStd <= 13) typ = 'V';
        else typ = 'G';
    }
    return { typ, uhrzeit_von: von || null, uhrzeit_bis: bis || null };
};

// Preset → {von, bis}.
// FREI: Fenster = Abwesenheit.  ARBEIT: Fenster = gewünschte Arbeitszeit.
//   GANZER TAG   → ganzer Tag
//   VORMITTAG    → bis 13:00
//   NACHMITTAG   → ab 13:00
window.PEPPapplyPreset = function (name) {
    if (name === 'VORMITTAG')  return { von: '',    bis: '13:00' };
    if (name === 'NACHMITTAG') return { von: '13:00', bis: ''    };
    return { von: '', bis: '' }; // GANZER TAG
};

// Menschenlesbare Live-Vorschau (für den Hinweis unter dem Zeit-Feld).
window.PEPPvorschau = function (richtung, typ, von, bis) {
    const art = richtung === 'ARBEIT' ? 'arbeiten' : 'frei haben';
    if (!von && !bis) return `→ Ganzer Tag ${art}.`;
    if (typ === 'V') return `→ Vormittags ${art} (bis ${bis || '13:00'}).`;
    if (typ === 'N') return `→ Nachmittags ${art} (ab ${von || '13:00'}).`;
    if (von && bis)  return `→ ${von}–${bis} ${art}.`;
    return `→ ${art}.`;
};

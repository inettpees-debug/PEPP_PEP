/* ============================================================
   PEPP — Freundliche Fehlermeldungen (Tone of Voice, s. TONE_OF_VOICE.md)
   ------------------------------------------------------------
   Übersetzt die häufigsten Supabase/Auth-Technikfehler in klares
   Deutsch mit Lösungshinweis. Alles Unbekannte wird unverändert
   durchgereicht (Ehrlichkeit vor Beschönigung — aber mit Kontext).

   Nutzung:  PEPPfehler.text(errorOderMessage)  →  "deutscher Text"
   Voraussetzung: nichts — standalone ladbar.
   ============================================================ */
(function () {
    // [Matcher (Teilstring, case-insensitiv), deutsche Meldung]
    const REGELN = [
        [/invalid login credentials/i,
            'E-Mail oder Passwort stimmen nicht. Bitte überprüfen — oder unten „Passwort vergessen?" nutzen.'],
        [/email not confirmed|not.*confirmed/i,
            'Bitte zuerst Deine E-Mail-Adresse bestätigen: Der Link dafür ist in der Mail, die wir Dir geschickt haben (auch Spam prüfen).'],
        [/already (been )?registered|user already exists|already exists/i,
            'Für diese E-Mail gibt es bereits ein Konto. Versuch es beim Login — oder setze das Passwort über „Passwort vergessen?" zurück.'],
        [/password should be at least|weak password/i,
            'Das Passwort braucht mindestens 6 Zeichen.'],
        [/rate limit|too many requests|over_email_send_rate/i,
            'Zu viele Versuche in kurzer Zeit — bitte eine Minute warten und dann nochmal versuchen.'],
        [/failed to fetch|network error|networkerror|fetch failed/i,
            'Keine Verbindung zum Server. Bitte Internetverbindung prüfen und Seite neu laden (im Zweifel kurz warten).'],
        [/signature (has )?expired|jwt expired|refresh_token/i,
            'Deine Sitzung ist abgelaufen. Bitte melde Dich kurz neu an.'],
        [/non-2xx|edge function|functions\.invoke/i,
            'Der Server hat geantwortet, aber etwas ist schiefgelaufen. Falls das wiederholt passiert: Edge Functions aktuell? (Deploy-Hinweis im Handoff.)'],
        [/row-level security|permission denied|forbidden/i,
            'Dürfen wir das? Deinem Konto fehlt offenbar der Zugriff auf diesen Bereich. Bitte ab- und wieder anmelden — falls es bleibt, kurz melden.'],
        [/duplicate key|unique constraint/i,
            'Dieser Eintrag existiert bereits.'],
        [/timeout|timed out/i,
            'Der Server hat zu lange gebraucht. Bitte nochmal versuchen.'],
    ];

    function text(fehler) {
        const msg = (fehler && fehler.message) ? fehler.message : String(fehler || '');
        if (!msg) return 'Unbekannter Fehler.';
        for (const [muster, deutsch] of REGELN) {
            if (muster.test(msg)) return deutsch;
        }
        // Unbekannt: roh durchreichen, aber ohne Technik-Krampf-Marker
        return msg.replace(/^Error:\s*/i, '');
    }

    window.PEPPfehler = { text };
})();

# Deutsche Auth-E-Mail-Templates für Supabase (PEPP-Ton)

> Einmalig einpflegen: Supabase Dashboard → Authentication → Email Templates.
> Jeweils **Betreff** und **Nachricht** ersetzen, `{{ .ConfirmationURL }}` als
> Link belassen (Supabase setzt dort den persönlichen, gültigen Link ein).
> Tonalität: Marketingplan Kapitel 7.4 – Du-Form, warm, konkret, keine Anglizismen.

## 1. Template „Invite User"

**Betreff:**
```
Dein Zugang zu PEPP – in 2 Minuten fertig
```

**Nachricht:**
```html
<h2>Willkommen bei PEPP!</h2>

<p>Hallo,</p>

<p>du wurdest zu <strong>PEPP</strong> eingeladen – der Dienstplanung, die sich
von selbst schreibt. Von jetzt an siehst du deine Dienste einfach am Handy:
Wünsche eintragen, Schichten tauschen, immer den aktuellen Plan dabei.</p>

<p><strong>So geht's los:</strong></p>
<ol>
  <li>Button unten anklicken</li>
  <li>Dein Passwort festlegen</li>
  <li>Fertig – der Plan wartet auf dich</li>
</ol>

<p style="margin: 24px 0;">
  <a href="{{ .ConfirmationURL }}"
     style="background-color:#EB7556; color:#ffffff; padding: 12px 24px;
            border-radius: 8px; text-decoration: none; font-weight: bold;
            display: inline-block;">
    Passwort festlegen &rarr;
  </a>
</p>

<p>Der Link ist persönlich und nur für dich. Wenn du ihn nicht angefordert
hast, kannst du diese Mail einfach ignorieren.</p>

<p>Bis bald im Dienstplan!<br>
Dein PEPP-Team</p>
```

## 2. Template „Reset Password"

**Betreff:**
```
Neues Passwort für PEPP festlegen
```

**Nachricht:**
```html
<h2>Passwort vergessen? Kein Problem.</h2>

<p>Hallo,</p>

<p>du (oder jemand anderes) hat ein neues Passwort für deinen PEPP-Zugang
angefordert. Klick auf den Button und leg ein neues Passwort fest:</p>

<p style="margin: 24px 0;">
  <a href="{{ .ConfirmationURL }}"
     style="background-color:#EB7556; color:#ffffff; padding: 12px 24px;
            border-radius: 8px; text-decoration: none; font-weight: bold;
            display: inline-block;">
    Neues Passwort festlegen &rarr;
  </a>
</p>

<p>Der Link läuft in Kürze ab. Warst du das nicht? Dann kannst du diese Mail
getrost ignorieren – dein Passwort bleibt, wie es ist.</p>

<p>Dein PEPP-Team</p>
```

## Hinweise

- Beide Templates nutzen `{{ .ConfirmationURL }}` – **Pflicht**, nicht durch
  etwas anderes ersetzen (sonst brechen die Links).
- Optional verfügbar: `{{ .Email }}` (Adresse des Empfängers) und
  `{{ .SiteURL }}` – für die Pilot-Phase nicht nötig.
- Wenn später „Confirm email" aktiviert wird (LOGIN_SETUP.md Schritt 2),
  auch das Template „Confirmation" nach gleichem Muster übersetzen.
- Brand-Farbe im Button (`#EB7556`) = PEPP-Coral von der Landingpage.

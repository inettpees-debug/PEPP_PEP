// Supabase Edge Function: setup-mandant
// ----------------------------------------------------------------
// Legt eine komplette neue Firma an. Zwei Aufrufer:
//
//   1) DEV (pepp_devs): wie bisher — Firma für eine BELIEBIGE E-Mail
//      anlegen, GF bekommt Einladungs-Mail (Auto-Verknüpfung per Trigger).
//
//   2) SELF-SERVICE (ab 27.08.2026): authentifizierter Nutzer OHNE
//      bestehende Firma (kein user_mandant, kein Mitarbeiter-Eintrag)
//      richtet per Onboarding-Wizard die eigene Firma ein.
//      GF-E-Mail wird serverseitig auf die Caller-E-Mail erzwungen;
//      user_mandant wird direkt angelegt (kein Einladungs-Umweg).
//
// Payload (JSON):
//   name*            Firmenname
//   email*           GF-E-Mail (nur DEV-Pfad; Self-Service ignoriert/überschreibt)
//   vorlage          Design-Vorlage (Whitelist)
//   filialen[]       Filialnamen (Default: [name])
//   einstellungen    { bedarf_matrix: { "<wochentagNr>": ["VOLL", ...] } }
//   mitarbeiter[]    [{ name, email?, typ, stunden, tage:[1..6,0], darf_ueberstunden }]
//                    typ: vollzeit | teilzeit | minijob | samstag | springer
//   besondere_tage[] [{ datum, titel, kategorie: GESCHLOSSEN|OFFEN_SO|INFO|EXTRA, extra_*? }]
//
// Sicherheitsmodell:
//   - Aufrufer MUSS authentifiziert sein UND (DEV ODER firma-los) sein.
//   - Mandanten/Filialen/Team anlegen braucht service_role → nie im Browser.
//   - Self-Service darf genau EINE Firma anlegen (user_mandant-Check).
//
// Benötigte Secrets (auto-injiziert, bis auf APP_URL):
//   SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY  (auto)
//   APP_URL  – z. B. https://pepp-pep.de  (Redirect der Einladungs-Mails)
// ----------------------------------------------------------------
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const APP_URL = Deno.env.get("APP_URL") || "";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}

// Erlaubte Design-Vorlagen (Server-seitige Whitelist, Werte aus brand.js).
const VORLAGEN: Record<string, Record<string, string | boolean>> = {
  "pepp-basics": {
    farb_primary: "#EB7556", farb_primary_soft: "#FFF1EC",
    farb_arbeit: "#9bc2e6", farb_urlaub_krank: "#a9d08e",
    farb_gleitzeit: "#d0cece", farb_feiertag: "#a9d08e",
    farb_titelzeile: "#107c41", farb_header: "#f3f2f1",
  },
  "schwarz-weiss": {
    farb_primary: "#2B2929", farb_primary_soft: "#F0EEEC",
    farb_arbeit: "#c9c9c9", farb_urlaub_krank: "#dedede",
    farb_gleitzeit: "#ebebeb", farb_feiertag: "#dedede",
    farb_titelzeile: "#1a1818", farb_header: "#f3f2f1",
  },
  handwerk: {
    farb_primary: "#A9432B", farb_primary_soft: "#F6EFE6",
    farb_arbeit: "#E4C9AB", farb_urlaub_krank: "#F2D5CC",
    farb_gleitzeit: "#EDE3D8", farb_feiertag: "#E4C9AB",
    farb_titelzeile: "#3B241C", farb_header: "#F6EFE6",
  },
  steril: {
    farb_primary: "#26A6A0", farb_primary_soft: "#E6F3F2",
    farb_arbeit: "#C7E7E3", farb_urlaub_krank: "#E6F3F2",
    farb_gleitzeit: "#E3E8E9", farb_feiertag: "#C7E7E3",
    farb_titelzeile: "#10353F", farb_header: "#E6F3F2",
  },
};

// Wizard-Typen → vollständige Mitarbeiter-Attribute (Mapping-Doku im Handoff).
const TAG_NAMEN: Record<number, string> = {
  0: "Sonntag", 1: "Montag", 2: "Dienstag", 3: "Mittwoch",
  4: "Donnerstag", 5: "Freitag", 6: "Samstag",
};
const TYPEN: Record<string, { profil: string; prio: number; minijob: boolean; sa_min: number }> = {
  vollzeit: { profil: "VOLL", prio: 1, minijob: false, sa_min: 0 },
  teilzeit: { profil: "FLEXIBEL", prio: 2, minijob: false, sa_min: 0 },
  minijob: { profil: "NACHMITTAG", prio: 3, minijob: true, sa_min: 0 },
  samstag: { profil: "SAMSTAG_KURZ", prio: 4, minijob: false, sa_min: 1 },
  springer: { profil: "NOTFALL", prio: 4, minijob: false, sa_min: 0 },
};
function codeFuerTag(typ: string, tagNr: number): string {
  switch (typ) {
    case "vollzeit": return tagNr === 6 ? "SAMSTAG" : "VOLL";
    case "teilzeit": return tagNr === 6 ? "SAMSTAG_KURZ" : "VOLL";
    case "minijob": return tagNr === 6 ? "SAMSTAG_KURZ" : "NACHMITTAG";
    case "samstag": return tagNr === 6 ? "SAMSTAG_KURZ" : "NACHMITTAG";
    default: return "NOTFALL"; // springer: schichten bleibt leer, Wert egal
  }
}
interface WizardMa {
  name: string; email?: string | null; typ: string;
  stunden: number; tage: number[]; darf_ueberstunden: boolean;
}
function baueMitarbeiterZeile(m: WizardMa, mandantId: string, filialeId: string) {
  const typ = TYPEN[m.typ] ? m.typ : "teilzeit";
  const t = TYPEN[typ];
  const schichten: Record<string, string> = {};
  if (typ !== "springer") {
    (m.tage || []).forEach((nr) => {
      if (TAG_NAMEN[nr] !== undefined) schichten[TAG_NAMEN[nr]] = codeFuerTag(typ, nr);
    });
  }
  const stunden = Number(m.stunden) || 0;
  return {
    name: String(m.name || "").trim(),
    email: m.email ? String(m.email).trim().toLowerCase() : null,
    mandant_id: mandantId,
    filiale_id: filialeId,
    soll_stunden: stunden,
    tage_pro_woche: (m.tage || []).length,
    schicht_profil: t.profil,
    darf_ueberstunden: m.darf_ueberstunden !== false && !t.minijob,
    ist_minijobber: t.minijob,
    anzeige_prio: t.prio,
    feste_arbeitstage: null,
    arbeitsmuster: {
      schichten,
      soll_stunden: stunden,
      samstage_min: t.sa_min,
      samstage_max: typ === "samstag" ? 2 : 5,
      std_ignorieren: false,
      springer: typ === "springer",
    },
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);

  // 1) Aufrufer authentifizieren
  const authHeader = req.headers.get("Authorization") || "";
  const userClient = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: { user } } = await userClient.auth.getUser();
  if (!user?.email) return json({ error: "Nicht angemeldet." }, 401);

  // 2) Rolle: DEV ODER firma-los (Self-Service)
  const { data: dev } = await userClient
    .from("pepp_devs")
    .select("email")
    .eq("email", user.email)
    .maybeSingle();

  let selfService = false;
  if (!dev) {
    // Self-Service nur ohne bestehende Firma & ohne MA-Eintrag
    const { data: um } = await userClient
      .from("user_mandant").select("mandant_id").eq("user_id", user.id).maybeSingle();
    const { data: ma } = await userClient
      .from("Mitarbeiter").select("id").eq("email", user.email).maybeSingle();
    if (um || ma) {
      return json({ error: "Dieses Konto leitet bereits eine Firma oder ist im Team." }, 403);
    }
    selfService = true;
  }

  // 3) Body lesen & validieren
  let name = "", email = "", vorlage = "pepp-basics";
  let filialen: string[] = [];
  let bedarfMatrix: Record<string, string[]> | null = null;
  let mitarbeiter: WizardMa[] = [];
  let besondereTage: Array<{ datum: string; titel?: string; kategorie?: string; extra_voll?: number; extra_nachmittag?: number; extra_flexibel?: number }> = [];
  try {
    const body = await req.json();
    name = (body?.name || "").trim();
    email = (body?.email || "").trim();
    vorlage = (body?.vorlage || "pepp-basics").trim();
    filialen = Array.isArray(body?.filialen) ? body.filialen : [];
    filialen = filialen.map((f: unknown) => String(f || "").trim()).filter(Boolean);
    if (body?.einstellungen?.bedarf_matrix && typeof body.einstellungen.bedarf_matrix === "object") {
      bedarfMatrix = body.einstellungen.bedarf_matrix;
    }
    if (Array.isArray(body?.mitarbeiter)) mitarbeiter = body.mitarbeiter;
    if (Array.isArray(body?.besondere_tage)) besondereTage = body.besondere_tage;
  } catch {
    /* leer */
  }
  if (!name) return json({ error: "Firmenname fehlt." }, 400);
  if (selfService) email = user.email; // Server entscheidet, nicht der Client
  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return json({ error: "Ungültige E-Mail-Adresse der Geschäftsführung." }, 400);
  }
  if (filialen.length === 0) filialen = [name];
  if (!VORLAGEN[vorlage]) vorlage = "pepp-basics";

  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

  // Kinder-first-Rollback (Mitarbeiter/Besondere_Tage/Einstellungen haben
  // bewusst KEIN cascade — Reihenfolge zählt).
  const rollback = async (mandantId: string) => {
    await admin.from("Mitarbeiter").delete().eq("mandant_id", mandantId);
    await admin.from("Besondere_Tage").delete().eq("mandant_id", mandantId);
    await admin.from("Mandant_Einstellungen").delete().eq("mandant_id", mandantId);
    await admin.from("mandant_einladungen").delete().eq("mandant_id", mandantId);
    await admin.from("Mandanten").delete().eq("id", mandantId); // Filialen/BrandProfile cascaden
  };

  // 4) Mandant anlegen (Doppel-Schutz gegen Gleichnamige)
  const { data: existiert } = await admin
    .from("Mandanten").select("id").ilike("name", name).maybeSingle();
  if (existiert) {
    return json({ error: `Eine Firma „${name}" existiert bereits. Tipp: Namen ergänzen (z. B. „${name} Koblenz").` }, 409);
  }
  const { data: mandant, error: mandantErr } = await admin
    .from("Mandanten").insert({ name }).select("id, name").single();
  if (mandantErr || !mandant) {
    return json({ error: "Mandant konnte nicht angelegt werden: " + mandantErr?.message }, 500);
  }

  // 5) Filialen anlegen
  const { data: filialenRows, error: filialenErr } = await admin
    .from("Filialen")
    .insert(filialen.map((f) => ({ mandant_id: mandant.id, name: f })))
    .select("id, name");
  if (filialenErr || !filialenRows || filialenRows.length === 0) {
    await rollback(mandant.id);
    return json({ error: "Filialen konnten nicht angelegt werden: " + filialenErr?.message }, 500);
  }
  const ersteFiliale = filialenRows[0];

  // 6) Design-Profil aus der Vorlage
  const { error: brandErr } = await admin
    .from("BrandProfile")
    .insert({ mandant_id: mandant.id, vorlage, firmenname: name, ...VORLAGEN[vorlage] });
  if (brandErr) console.warn("BrandProfile nicht angelegt:", brandErr.message); // nicht fatal

  // 6b) Einstellungen inkl. eigener Bedarfsmatrix (Wizard „Dein Laden")
  if (bedarfMatrix) {
    const { error: einstErr } = await admin
      .from("Mandant_Einstellungen")
      .upsert({ mandant_id: mandant.id, einstellungen: { bedarf_matrix: bedarfMatrix } },
        { onConflict: "mandant_id" });
    if (einstErr) console.warn("Mandant_Einstellungen nicht angelegt:", einstErr.message); // nicht fatal
  }

  // 6c) Besondere Tage (Feiertage & eigene Tage). einzeln & fehlertolerant:
  //     Duplikat-Datum (PK-Konflikt mit anderem Mandanten) überspringen.
  let tageAngelegt = 0;
  for (const t of besondereTage) {
    if (!t?.datum || !/^\d{4}-\d{2}-\d{2}$/.test(t.datum)) continue;
    const { error: tErr } = await admin.from("Besondere_Tage").insert({
      datum: t.datum,
      mandant_id: mandant.id,
      titel: t.titel || null,
      kategorie: ["GESCHLOSSEN", "OFFEN_SO", "INFO", "EXTRA"].includes(String(t.kategorie)) ? t.kategorie : "GESCHLOSSEN",
      extra_voll: Number(t.extra_voll) || 0,
      extra_nachmittag: Number(t.extra_nachmittag) || 0,
      extra_flexibel: Number(t.extra_flexibel) || 0,
    });
    if (tErr) console.warn("Besonderer Tag übersprungen:", t.datum, tErr.message);
    else tageAngelegt++;
  }

  // 6d) Team anlegen (Wizard-Typen → vollständige Sätze)
  let maAngelegt = 0;
  for (const m of mitarbeiter) {
    if (!m?.name || !String(m.name).trim()) continue;
    const zeile = baueMitarbeiterZeile(m, mandant.id, ersteFiliale.id);
    const { error: maErr } = await admin.from("Mitarbeiter").insert(zeile);
    if (maErr) console.warn("Mitarbeiter übersprungen:", zeile.name, maErr.message);
    else maAngelegt++;
  }

  let verknuepft = false;
  let eingeladen = 0;

  if (selfService) {
    // 7a) Self-Service: GF ist der Caller — direkt verknüpfen, keine Mail.
    const { error: umErr } = await admin
      .from("user_mandant")
      .upsert({ user_id: user.id, mandant_id: mandant.id, filiale_id: ersteFiliale.id },
        { onConflict: "user_id" });
    if (umErr) {
      await rollback(mandant.id);
      return json({ error: "Firmen-Verknüpfung schlug fehl: " + umErr.message }, 500);
    }
    verknuepft = true;
  } else {
    // 7b) DEV-Pfad: Einladung vorbereiten (Trigger verknüpft nach Annahme).
    const emailNorm = email.toLowerCase();
    await admin.from("mandant_einladungen").delete().eq("email", emailNorm);
    const { error: einladungErr } = await admin
      .from("mandant_einladungen")
      .insert({ email: emailNorm, mandant_id: mandant.id, filiale_id: ersteFiliale.id, rolle: "GF" });
    if (einladungErr) {
      await rollback(mandant.id);
      return json({ error: "Einladung konnte nicht vorbereitet werden: " + einladungErr.message }, 500);
    }

    // 8) Einladungs-Mail. Konto existiert schon → direkt verknüpfen.
    const redirectTo = APP_URL ? `${APP_URL.replace(/\/$/, "")}/login.html?reset=1` : undefined;
    const { error: inviteErr } = await admin.auth.admin.inviteUserByEmail(
      email,
      redirectTo ? { emailRedirectTo: redirectTo } : undefined
    );
    if (inviteErr) {
      const bereits = /already|exist/i.test(inviteErr.message || "");
      if (!bereits) {
        await rollback(mandant.id);
        return json({ error: "Einladungs-Mail fehlgeschlagen: " + inviteErr.message }, 500);
      }
      const { data: liste } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
      const bestehend = (liste?.users || []).find(
        (u) => (u.email || "").toLowerCase() === emailNorm
      );
      if (!bestehend) {
        await rollback(mandant.id);
        return json({ error: "Konto existiert, konnte aber nicht gefunden werden." }, 500);
      }
      const { error: umErr } = await admin
        .from("user_mandant")
        .upsert({ user_id: bestehend.id, mandant_id: mandant.id, filiale_id: ersteFiliale.id },
          { onConflict: "user_id" });
      if (umErr) {
        await rollback(mandant.id);
        return json({ error: "Konto gefunden, Verknüpfung schlug fehl: " + umErr.message }, 500);
      }
      await admin.from("mandant_einladungen").delete().eq("email", emailNorm);
      verknuepft = true;
    }
  }

  // 9) Team-Einladungen (beide Pfade): nur Zeilen mit E-Mail, Best-Effort.
  const redirectTo = APP_URL ? `${APP_URL.replace(/\/$/, "")}/login.html?reset=1` : undefined;
  for (const m of mitarbeiter) {
    const mail = (m?.email || "").trim();
    if (!mail || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) continue;
    const { error: iErr } = await admin.auth.admin.inviteUserByEmail(
      mail, redirectTo ? { emailRedirectTo: redirectTo } : undefined
    );
    if (iErr) console.warn("Team-Einladung fehlgeschlagen:", mail, iErr.message);
    else eingeladen++;
  }

  return json({
    ok: true,
    firma: mandant.name,
    filialen: filialenRows.length,
    verknuepft,          // true = Konto direkt verknüpft (Self-Service oder Bestandskonto)
    mitarbeiter: maAngelegt,
    besondere_tage: tageAngelegt,
    eingeladen,
  });
});

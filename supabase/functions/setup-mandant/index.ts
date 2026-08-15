// Supabase Edge Function: setup-mandant
// ----------------------------------------------------------------
// DEV-seitiges Onboarding einer kompletten neuen Firma:
//   Mandant + Filialen + BrandProfile (aus Design-Vorlage) anlegen,
//   Chefin-Einladung verschicken und die Auto-Verknüpfung vorbereiten
//   (mandant_einladungen; der Trigger on_auth_user_created legt nach
//   Annahme die user_mandant-Zeile an — siehe SETUP_MANDANTEN_FINAL.md).
//
// Sicherheitsmodell:
//   - Der Aufrufer MUSS authentifiziert sein UND in pepp_devs stehen
//     (DEV-Rolle). Sonst 401/403.
//   - Mandanten/Filialen anlegen + Einladung verschicken braucht
//     service_role → darf NIE im Browser laufen. Daher diese EF.
//
// Benötigte Secrets (auto-injiziert, bis auf APP_URL):
//   SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY  (auto)
//   APP_URL  – z. B. https://pepp-pep.netlify.app  (Redirect der Mail)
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
  "pepp-klassisch": {
    farb_primary: "#EB7556", farb_primary_soft: "#FFF1EC",
    farb_arbeit: "#9bc2e6", farb_urlaub_krank: "#a9d08e",
    farb_gleitzeit: "#d0cece", farb_feiertag: "#a9d08e",
    farb_titelzeile: "#107c41", farb_header: "#f3f2f1",
  },
  "loft-gruen": {
    farb_primary: "#2F6B4F", farb_primary_soft: "#E9F2ED",
    farb_arbeit: "#b7d9e8", farb_urlaub_krank: "#c5e0a8",
    farb_gleitzeit: "#d9d5d0", farb_feiertag: "#c5e0a8",
    farb_titelzeile: "#2F6B4F", farb_header: "#f0efe9",
  },
  "nordlicht-blau": {
    farb_primary: "#3B6FA0", farb_primary_soft: "#EAF1F7",
    farb_arbeit: "#9fc2e6", farb_urlaub_krank: "#b5d99a",
    farb_gleitzeit: "#d4d7dc", farb_feiertag: "#b5d99a",
    farb_titelzeile: "#2C5480", farb_header: "#f1f4f7",
  },
  terracotta: {
    farb_primary: "#B4552D", farb_primary_soft: "#F8EDE6",
    farb_arbeit: "#e3c79a", farb_urlaub_krank: "#b8cf9a",
    farb_gleitzeit: "#ded2c6", farb_feiertag: "#b8cf9a",
    farb_titelzeile: "#8C3D1E", farb_header: "#f7f0e9",
  },
  "schwarzweiss-elegant": {
    farb_primary: "#2B2929", farb_primary_soft: "#F0EEEC",
    farb_arbeit: "#c9c9c9", farb_urlaub_krank: "#dedede",
    farb_gleitzeit: "#ebebeb", farb_feiertag: "#dedede",
    farb_titelzeile: "#1a1818", farb_header: "#f3f2f1",
  },
};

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

  // 2) Nur DEV (pepp_devs) darf Firmen anlegen
  const { data: dev } = await userClient
    .from("pepp_devs")
    .select("email")
    .eq("email", user.email)
    .maybeSingle();
  if (!dev) {
    return json({ error: "Nur Entwickler-Konten dürfen Firmen anlegen." }, 403);
  }

  // 3) Body lesen & validieren
  let name = "", email = "", vorlage = "pepp-klassisch";
  let filialen: string[] = [];
  try {
    const body = await req.json();
    name = (body?.name || "").trim();
    email = (body?.email || "").trim();
    vorlage = (body?.vorlage || "pepp-klassisch").trim();
    filialen = Array.isArray(body?.filialen) ? body.filialen : [];
    filialen = filialen.map((f: unknown) => String(f || "").trim()).filter(Boolean);
  } catch {
    /* leer */
  }
  if (!name) return json({ error: "Firmenname fehlt." }, 400);
  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return json({ error: "Ungültige Chefin-E-Mail." }, 400);
  }
  if (filialen.length === 0) filialen = [name];
  if (!VORLAGEN[vorlage]) vorlage = "pepp-klassisch";

  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

  // 4) Mandant anlegen (Doppel-Schutz gegen Gleichnamige)
  const { data: existiert } = await admin
    .from("Mandanten")
    .select("id")
    .ilike("name", name)
    .maybeSingle();
  if (existiert) {
    return json({ error: `Eine Firma „${name}" existiert bereits.` }, 409);
  }
  const { data: mandant, error: mandantErr } = await admin
    .from("Mandanten")
    .insert({ name })
    .select("id, name")
    .single();
  if (mandantErr || !mandant) {
    return json({ error: "Mandant konnte nicht angelegt werden: " + mandantErr?.message }, 500);
  }

  // 5) Filialen anlegen
  const { data: filialenRows, error: filialenErr } = await admin
    .from("Filialen")
    .insert(filialen.map((f) => ({ mandant_id: mandant.id, name: f })))
    .select("id, name");
  if (filialenErr || !filialenRows || filialenRows.length === 0) {
    // Mandanten wieder entfernen, damit kein halbes Gebilde bleibt.
    await admin.from("Mandanten").delete().eq("id", mandant.id);
    return json({ error: "Filialen konnten nicht angelegt werden: " + filialenErr?.message }, 500);
  }
  const ersteFiliale = filialenRows[0];

  // 6) Design-Profil aus der Vorlage
  const { error: brandErr } = await admin
    .from("BrandProfile")
    .insert({
      mandant_id: mandant.id,
      vorlage,
      firmenname: name,
      ...VORLAGEN[vorlage],
    });
  if (brandErr) console.warn("BrandProfile nicht angelegt:", brandErr.message); // nicht fatal

  // 7) Einladung vorbereiten (Trigger verknüpft nach Annahme automatisch).
  //    Delete+Insert statt Upsert: email hat keinen Unique-Index.
  const emailNorm = email.toLowerCase();
  await admin.from("mandant_einladungen").delete().eq("email", emailNorm);
  const { error: einladungErr } = await admin
    .from("mandant_einladungen")
    .insert({ email: emailNorm, mandant_id: mandant.id, filiale_id: ersteFiliale.id, rolle: "GF" });
  if (einladungErr) {
    return json({ error: "Einladung konnte nicht vorbereitet werden: " + einladungErr.message }, 500);
  }

  // 8) Einladungs-Mail verschicken. Existiert der Account schon, verknüpfen
  //    wir ihn direkt (user_mandant per service role).
  const redirectTo = APP_URL ? `${APP_URL.replace(/\/$/, "")}/login.html` : undefined;
  const { error: inviteErr } = await admin.auth.admin.inviteUserByEmail(
    email,
    redirectTo ? { emailRedirectTo: redirectTo } : undefined
  );
  let verknuepft = false;
  if (inviteErr) {
    const bereits = /already|exist/i.test(inviteErr.message || "");
    if (!bereits) {
      return json({ error: "Einladungs-Mail fehlgeschlagen: " + inviteErr.message }, 500);
    }
    const { data: liste } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    const bestehend = (liste?.users || []).find(
      (u) => (u.email || "").toLowerCase() === emailNorm
    );
    if (!bestehend) {
      return json({ error: "Konto existiert, konnte aber nicht gefunden werden." }, 500);
    }
    const { error: umErr } = await admin
      .from("user_mandant")
      .upsert(
        { user_id: bestehend.id, mandant_id: mandant.id, filiale_id: ersteFiliale.id },
        { onConflict: "user_id" }
      );
    if (umErr) {
      return json({ error: "Konto gefunden, Verknüpfung schlug fehl: " + umErr.message }, 500);
    }
    await admin.from("mandant_einladungen").delete().eq("email", emailNorm);
    verknuepft = true;
  }

  return json({
    ok: true,
    firma: mandant.name,
    filialen: filialenRows.length,
    verknuepft, // true = Konto existierte schon und wurde direkt verknüpft
  });
});

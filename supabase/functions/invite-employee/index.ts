// Supabase Edge Function: invite-employee
// ----------------------------------------------------------------
// Ruft GF-seitig ein Mitarbeiter-Konto ins Leben: schickt über Supabase
// Auth einen Einladungs-Link per E-Mail. Die Mitarbeiterin setzt darüber
// ihr Passwort und ist danach über login.html mit dem Team verknüpft
// (die Verknüpfung läuft über Mitarbeiter.email → mandant_id).
//
// Sicherheitsmodell:
//   - Der Aufrufer MUSS authentifiziert sein UND einen user_mandant-
//     Eintrag haben (GF-Rolle). Sonst 401/403.
//   - inviteUserByEmail braucht service_role → darf NIE im Browser laufen.
//     Daher diese Edge Function.
//
// Benötigte Secrets (von Supabase automatisch injiziert, bis auf APP_URL):
//   SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY  (auto)
//   APP_URL  – z. B. https://pepp-pepp.pages.dev  (für den Redirect-Link)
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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);

  // 1) Aufrufer authentifizieren (anon-Client mit dem Authorization-Header des Aufrufers)
  const authHeader = req.headers.get("Authorization") || "";
  const userClient = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: { user } } = await userClient.auth.getUser();
  if (!user) return json({ error: "Nicht angemeldet." }, 401);

  // 2) Nur GF (user_mandant-Eintrag) darf einladen
  const { data: um } = await userClient
    .from("user_mandant")
    .select("mandant_id")
    .eq("user_id", user.id)
    .maybeSingle();
  if (!um || !um.mandant_id) {
    return json({ error: "Nur Geschäftsführung darf einladen." }, 403);
  }

  // 3) E-Mail aus dem Body
  let email = "";
  try {
    const body = await req.json();
    email = (body?.email || "").trim();
  } catch {
    /* leer */
  }
  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return json({ error: "Ungültige E-Mail-Adresse." }, 400);
  }

  // 4) service_role → inviteUserByEmail (Supabase verschickt die Mail).
  //    Falls schon ein Konto existiert, liefert Supabase einen Fehler zurück.
  //    ?reset=1: login.html zeigt das "Neues Passwort"-Formular nur damit.
  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);
  const redirectTo = APP_URL ? `${APP_URL.replace(/\/$/, "")}/login.html?reset=1` : undefined;
  const { error } = await admin.auth.admin.inviteUserByEmail(
    email,
    redirectTo ? { emailRedirectTo: redirectTo } : undefined
  );
  if (error) return json({ error: error.message }, 400);

  return json({ ok: true });
});

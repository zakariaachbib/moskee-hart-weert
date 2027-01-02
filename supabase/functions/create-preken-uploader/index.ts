import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { denyUnless } from "../_shared/authorize.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const ALLOWED_EMAIL = "imad.gasmi@hotmail.com";
const ALLOWED: Record<string, string> = {
  "imad.gasmi@hotmail.com": "Imad Gasmi",
  "youssramarouan@gmail.com": "Youssra Marouan",
  "jawharatajjiou@hotmail.com": "Jawhara Tajjiou",
};

function generatePassword(length = 12): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  let pwd = "";
  const arr = new Uint32Array(length);
  crypto.getRandomValues(arr);
  for (let i = 0; i < length; i++) pwd += chars[arr[i] % chars.length];
  return pwd + "!";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    // Creating or resetting an uploader account is for the mosque administrator (or a server-side call).
    if (req.headers.get("Authorization") !== `Bearer ${serviceRoleKey}`) {
      const denied = await denyUnless(req, ["mosque_admin"]);
      if (denied) {
        return new Response(JSON.stringify({ error: "Niet geautoriseerd" }), { status: denied, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
    }
    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    const body = await req.json().catch(() => ({}));
    const reqEmail = String(body?.email || ALLOWED_EMAIL).toLowerCase();
    const entry = ALLOWED[reqEmail];
    if (!entry) {
      return new Response(JSON.stringify({ error: "E-mail niet toegestaan" }), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const email = reqEmail;
    const naam = entry;
    const password = generatePassword(12);

    let userId: string | null = null;
    const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: naam },
    });

    if (createErr) {
      const msg = (createErr.message || "").toLowerCase();
      if (msg.includes("already") || msg.includes("registered")) {
        const { data: list } = await adminClient.auth.admin.listUsers({ page: 1, perPage: 1000 });
        const existing = list?.users?.find((u: any) => u.email?.toLowerCase() === email.toLowerCase());
        if (!existing) {
          return new Response(JSON.stringify({ error: "Gebruiker bestaat maar niet gevonden" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
        userId = existing.id;
        await adminClient.auth.admin.updateUserById(existing.id, { password, email_confirm: true });
      } else {
        return new Response(JSON.stringify({ error: createErr.message }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
    } else {
      userId = created.user.id;
    }

    if (!userId) {
      return new Response(JSON.stringify({ error: "Kon gebruiker niet aanmaken" }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    await adminClient.from("profiles").update({ full_name: naam }).eq("id", userId);

    const { error: roleErr } = await adminClient
      .from("user_roles")
      .upsert({ user_id: userId, role: "preken_uploader" as any }, { onConflict: "user_id,role" });
    if (roleErr) {
      return new Response(JSON.stringify({ error: `Rol toekennen mislukt: ${roleErr.message}` }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    try {
      const emailResponse = await fetch(`${supabaseUrl}/functions/v1/send-email`, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${serviceRoleKey}`,
          "apikey": serviceRoleKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ type: "preken_uploader_invite", data: { email, naam, password } }),
      });
      const emailData = await emailResponse.json().catch(() => null);
      if (!emailResponse.ok || !emailData?.success) {
        const details = emailData?.error || `Mailfunctie gaf status ${emailResponse.status}`;
        throw new Error(details);
      }
    } catch (e) {
      console.error("Email send failed:", e);
      return new Response(JSON.stringify({ success: false, error: "Account is aangemaakt, maar de e-mail kon niet worden verzonden.", details: e instanceof Error ? e.message : String(e) }), { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    return new Response(JSON.stringify({ success: true, user_id: userId }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (err: any) {
    console.error("create-preken-uploader error:", err);
    return new Response(JSON.stringify({ error: err.message || "Onbekende fout" }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});

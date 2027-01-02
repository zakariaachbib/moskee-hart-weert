import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
};


const ADMIN_ROLES = ["admin", "education_management"];
async function sendAdminInvite(adminClient: any, supabaseUrl: string, serviceRoleKey: string, userId: string, role: string, inviteType = "edu_admin_invite", expires = "") {
  const { data: u } = await adminClient.auth.admin.getUserById(userId);
  const email = u?.user?.email;
  if (!email) return;
  const { data: prof } = await adminClient.from("profiles").select("full_name").eq("id", userId).maybeSingle();
  const { data: link, error } = await adminClient.auth.admin.generateLink({
    type: "recovery",
    email,
    options: { redirectTo: "https://www.simweert.nl/wachtwoord-instellen" },
  });
  if (error) throw error;
  const res = await fetch(`${supabaseUrl}/functions/v1/send-email`, {
    method: "POST",
    headers: { Authorization: `Bearer ${serviceRoleKey}`, apikey: serviceRoleKey, "Content-Type": "application/json" },
    body: JSON.stringify({ type: inviteType, data: { email, naam: prof?.full_name || "", role, link: link.properties.action_link, expires } }),
  });
  if (!res.ok) throw new Error(`Mail mislukt (${res.status})`);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    // Verify the caller is an edu admin
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Niet geautoriseerd" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;

    // Client with caller's token to check permissions
    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: { user: caller } } = await callerClient.auth.getUser();
    if (!caller) {
      return new Response(JSON.stringify({ error: "Niet geautoriseerd" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Check if caller is edu admin OR mosque admin (superadmin)
    const { data: isEduAdmin } = await callerClient.rpc("has_edu_role", {
      _user_id: caller.id,
      _role: "admin",
    });
    const { data: isMosqueAdmin } = await callerClient.rpc("has_role", {
      _user_id: caller.id,
      _role: "admin",
    });

    if (!isEduAdmin && !isMosqueAdmin) {
      return new Response(JSON.stringify({ error: "Geen admin rechten" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Admin client with service role
    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    const url = new URL(req.url);
    const method = req.method;

    // GET: list users with their edu roles
    if (method === "GET") {
      const { data: roles } = await adminClient
        .from("edu_user_roles")
        .select("user_id, role");

      const { data: profiles } = await adminClient
        .from("profiles")
        .select("id, full_name, email, phone_number, is_active, created_at")
        .order("created_at", { ascending: false });

      const users = (profiles || []).map((p: any) => {
        const userRole = (roles || []).find((r: any) => r.user_id === p.id);
        return { ...p, edu_role: userRole?.role || null };
      });

      return new Response(JSON.stringify({ users }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // POST: create user
    if (method === "POST") {
      const body = await req.json();
      const { email, password, full_name, phone_number, role, tenant_id, function_role } = body;

      if (!email || !role) {
        return new Response(JSON.stringify({ error: "Email en rol zijn verplicht" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Create auth user
      const { data: newUser, error: createError } = await adminClient.auth.admin.createUser({
        email,
        password: password || crypto.randomUUID() + "Aa1!",
        email_confirm: true,
        user_metadata: { full_name: full_name || "" },
      });

      if (createError) {
        return new Response(JSON.stringify({ error: createError.message }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Update profile
      if (full_name || phone_number) {
        await adminClient.from("profiles").update({
          full_name: full_name || "",
          phone_number: phone_number || null,
        }).eq("id", newUser.user.id);
      }

      // Assign edu role
      const { error: roleError } = await adminClient.from("edu_user_roles").insert({
        user_id: newUser.user.id,
        role,
      });

      if (roleError) {
        return new Response(JSON.stringify({ error: roleError.message }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (tenant_id) {
        const { error: tenantError } = await adminClient.from("edu_tenant_members").insert({
          tenant_id,
          user_id: newUser.user.id,
          function_role: function_role || "beheerder",
        });
        if (tenantError) {
          return new Response(JSON.stringify({ error: tenantError.message }), {
            status: 400,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
      }

      let invite_error: string | null = null;
      if (ADMIN_ROLES.includes(role) || tenant_id) {
        try { await sendAdminInvite(adminClient, supabaseUrl, serviceRoleKey, newUser.user.id, role, body.invite_type || "edu_admin_invite", body.expires || ""); }
        catch (e) { console.error("invite failed", e); invite_error = String(e); }
      }
      return new Response(JSON.stringify({ user: newUser.user, invite_error }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // DELETE: delete user
    if (method === "DELETE") {
      const body = await req.json();
      const { user_id } = body;

      if (!user_id) {
        return new Response(JSON.stringify({ error: "user_id is verplicht" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Don't allow deleting yourself
      if (user_id === caller.id) {
        return new Response(JSON.stringify({ error: "Je kunt jezelf niet verwijderen" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { error } = await adminClient.auth.admin.deleteUser(user_id);
      if (error) {
        return new Response(JSON.stringify({ error: error.message }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // PATCH: update user role or toggle active
    if (method === "PATCH") {
      const body = await req.json();
      const { user_id, role, is_active, tenant_id, function_role, invite_type, expires } = body;

      if (!user_id) {
        return new Response(JSON.stringify({ error: "user_id is verplicht" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (role) {
        // Upsert role
        await adminClient.from("edu_user_roles").delete().eq("user_id", user_id);
        await adminClient.from("edu_user_roles").insert({ user_id, role });
        if (tenant_id) {
          await adminClient.from("edu_tenant_members").delete().eq("user_id", user_id).eq("tenant_id", tenant_id);
          await adminClient.from("edu_tenant_members").insert({ tenant_id, user_id, function_role: function_role || "beheerder" });
        }
        if (ADMIN_ROLES.includes(role)) {
          try { await sendAdminInvite(adminClient, supabaseUrl, serviceRoleKey, user_id, role, invite_type || "edu_admin_invite", expires || ""); }
          catch (e) { console.error("invite failed", e); return new Response(JSON.stringify({ success: true, invite_error: String(e) }), { headers: { ...corsHeaders, "Content-Type": "application/json" } }); }
        }
      }

      if (typeof is_active === "boolean") {
        const { data: targetAdmin } = await adminClient.from("user_roles").select("user_id").eq("user_id", user_id).eq("role", "admin").maybeSingle();
        if ((user_id === caller.id && !is_active) || (targetAdmin && !isMosqueAdmin)) {
          return new Response(JSON.stringify({ error: "Dit account mag je niet uitschakelen" }), {
            status: 403,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
        await adminClient.from("profiles").update({ is_active }).eq("id", user_id);
      }

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ error: "Methode niet ondersteund" }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

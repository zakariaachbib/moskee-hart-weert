import { createClient } from "npm:@supabase/supabase-js@2";

export type Access =
  | "mosque_admin"
  | "course_admin"
  | "sermon_uploader"
  | "education_team"
  | "convert_committee";

// Returns null when the signed-in, active caller holds one of the wanted rights,
// otherwise the HTTP status to answer with.
export async function denyUnless(req: Request, wanted: Access[]): Promise<401 | 403 | null> {
  const header = req.headers.get("Authorization");
  if (!header?.startsWith("Bearer ")) return 401;

  const url = Deno.env.get("SUPABASE_URL")!;
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data } = await admin.auth.getUser(header.slice("Bearer ".length));
  const userId = data.user?.id;
  if (!userId) return 401;

  const { data: profile, error } = await admin.from("profiles").select("is_active").eq("id", userId).maybeSingle();
  if (error || profile?.is_active === false) return 403;

  const holds = async (table: string, filter: Record<string, string[]>) => {
    let query = admin.from(table).select("user_id").eq("user_id", userId);
    for (const [column, values] of Object.entries(filter)) query = query.in(column, values);
    const { data: rows } = await query.limit(1);
    return !!rows?.length;
  };
  const mosqueAdmin = () => holds("user_roles", { role: ["admin"] });

  for (const access of wanted) {
    const ok =
      access === "mosque_admin" ? await mosqueAdmin()
      : access === "course_admin" ? (await mosqueAdmin()) || (await holds("edu_user_roles", { role: ["admin", "education_management"] }))
      : access === "sermon_uploader" ? await holds("user_roles", { role: ["admin", "preken_uploader"] })
      : access === "education_team" ? await holds("edu_tenant_members", {})
      : await holds("convert_committee_members", {});
    if (ok) return null;
  }
  return 403;
}

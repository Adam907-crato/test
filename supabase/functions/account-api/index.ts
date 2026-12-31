// Supabase Edge Function: account-api
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const out = (o: unknown, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { ...cors, "content-type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  try {
    if (req.method !== "POST") return out({ error: "POST only" }, 405);
    const supaUrl = Deno.env.get("SUPABASE_URL");
    const svcKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supaUrl || !svcKey) return out({ error: "supabase env missing" }, 500);
    const jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    if (!jwt) return out({ error: "not signed in" }, 401);
    const sb = createClient(supaUrl, svcKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: ud, error: ue } = await sb.auth.getUser(jwt);
    const me = ud?.user;
    if (ue || !me) return out({ error: "invalid session" }, 401);

    let b: any;
    try { b = await req.json(); } catch { return out({ error: "bad json" }, 400); }
    if (String(b.action || "") !== "delete_me") return out({ error: "unknown action" }, 400);

    const reason = String(b.reason || "").trim();
    if (reason.length < 5) return out({ error: "اكتب إيه الحاجة اللي ملقيتهاش في المنصة (5 حروف على الأقل)" }, 400);
    const admins = (Deno.env.get("ADMIN_EMAILS") || "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
    if (me.email && admins.includes(me.email.toLowerCase())) return out({ error: "حساب الأدمن مينفعش يتحذف من هنا" }, 403);
    const asStaff = await sb.from("team_members").select("user_id").eq("user_id", me.id).maybeSingle();
    if (asStaff.data) return out({ error: "ده حساب موظف. صاحب الشغل هو اللي يقدر يحذف الحساب." }, 403);

    const st = await sb.from("records").select("activity:data->>activity, store:data->>storeName").eq("user_id", me.id).eq("kind", "settings").eq("id", "main").maybeSingle();
    const ins = await sb.from("account_deletions").insert({
      user_id: me.id, email: me.email || "", name: me.user_metadata?.full_name || (st.data as any)?.store || "",
      activity: (st.data as any)?.activity || "", reason: reason.slice(0, 2000),
    });
    if (ins.error) throw ins.error;

    const team = await sb.from("team_members").select("user_id").eq("owner_id", me.id);
    for (const t of (team.data || []) as any[]) { await sb.auth.admin.deleteUser(t.user_id); }
    await sb.from("team_members").delete().eq("owner_id", me.id);
    await sb.from("records").delete().eq("user_id", me.id);
    const { error } = await sb.auth.admin.deleteUser(me.id);
    if (error) throw error;
    return out({ ok: true });
  } catch (e) {
    const msg = e && (e as any).message ? (e as any).message : String(e);
    console.error("account-api:", msg);
    return out({ error: msg }, 500);
  }
});
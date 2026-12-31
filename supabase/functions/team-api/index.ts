// Supabase Edge Function: team-api
// صاحب المشروع بيضيف موظفين ويعدّل عليهم. لازم تقفل Verify JWT (الدالة بتتحقق من المستخدم بنفسها).
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const out = (o: unknown, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { ...cors, "content-type": "application/json" } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DOMAIN = "staff.profitapp.local";
const MAX_MEMBERS = 50;

const normPhone = (v: unknown) => {
  let d = String(v || "").replace(/[٠-٩]/g, (c) => String("٠١٢٣٤٥٦٧٨٩".indexOf(c))).replace(/\D/g, "");
  if (d.startsWith("0020")) d = "0" + d.slice(4);
  else if (d.startsWith("20") && d.length === 12) d = "0" + d.slice(2);
  else if (d.length === 10 && d.startsWith("1")) d = "0" + d;
  return d;
};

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

    // الموظف نفسه مينفعش يدير الفريق
    const mine = await sb.from("team_members").select("user_id").eq("user_id", me.id).maybeSingle();
    if (mine.error) throw new Error("team_members: " + mine.error.message + " (شغّل schema-v3.sql)");
    if (mine.data) return out({ error: "not owner" }, 403);

    let b: any;
    try { b = await req.json(); } catch { return out({ error: "bad json" }, 400); }
    const action = String(b.action || "");
    const own = async (id: unknown) => {
      if (!UUID.test(String(id || ""))) throw new Error("bad user id");
      const r = await sb.from("team_members").select("user_id").eq("user_id", String(id)).eq("owner_id", me.id).maybeSingle();
      if (r.error) throw r.error;
      if (!r.data) throw new Error("مش موظف عندك");
      return String(id);
    };

    if (action === "list") {
      const r = await sb.from("team_members").select("user_id,name,phone,role_id,active,created_at").eq("owner_id", me.id).order("created_at");
      if (r.error) throw r.error;
      const rows = await Promise.all((r.data as any[]).map(async (m) => {
        const u = await sb.auth.admin.getUserById(m.user_id);
        return { ...m, last_sign_in_at: u.data?.user?.last_sign_in_at || null };
      }));
      return out({ members: rows });
    }

    if (action === "create") {
      const name = String(b.name || "").trim();
      const phone = normPhone(b.phone);
      const password = String(b.password || "");
      const role = String(b.role_id || "staff").slice(0, 60);
      if (name.length < 2) throw new Error("اكتب اسم الموظف");
      if (!/^01[0125]\d{8}$/.test(phone)) throw new Error("رقم موبايل مصري صحيح من فضلك");
      if (password.length < 8) throw new Error("كلمة السر 8 حروف أو أرقام على الأقل");
      const cnt = await sb.from("team_members").select("user_id", { count: "exact", head: true }).eq("owner_id", me.id);
      if ((cnt.count || 0) >= MAX_MEMBERS) throw new Error("وصلت للحد الأقصى من الموظفين");
      const { data, error } = await sb.auth.admin.createUser({
        email: `${phone}@${DOMAIN}`, password, email_confirm: true,
        user_metadata: { full_name: name, phone, staff: true, must_change: true },
      });
      if (error) throw new Error(/already|registered|exists/i.test(error.message) ? "الرقم ده مسجل قبل كده في المنصة" : error.message);
      const ins = await sb.from("team_members").insert({ user_id: data.user!.id, owner_id: me.id, name, phone, role_id: role });
      if (ins.error) { await sb.auth.admin.deleteUser(data.user!.id); throw ins.error; }
      return out({ ok: true, id: data.user!.id });
    }

    if (action === "update") {
      const id = await own(b.id);
      const patch: Record<string, unknown> = {};
      if (b.name !== undefined) { const n = String(b.name).trim(); if (n.length < 2) throw new Error("اكتب اسم الموظف"); patch.name = n; }
      if (b.role_id !== undefined) patch.role_id = String(b.role_id).slice(0, 60);
      if (b.active !== undefined) patch.active = !!b.active;
      if (Object.keys(patch).length) {
        const r = await sb.from("team_members").update(patch).eq("user_id", id);
        if (r.error) throw r.error;
      }
      if (b.active !== undefined) {
        const r = await sb.auth.admin.updateUserById(id, { ban_duration: b.active ? "none" : "876000h" });
        if (r.error) throw r.error;
      }
      return out({ ok: true });
    }

    if (action === "set_password") {
      const id = await own(b.id);
      const pw = String(b.password || "");
      if (pw.length < 8) throw new Error("كلمة السر 8 حروف أو أرقام على الأقل");
      const cur = await sb.auth.admin.getUserById(id);
      if (cur.error) throw cur.error;
      const r = await sb.auth.admin.updateUserById(id, { password: pw, user_metadata: { ...(cur.data.user?.user_metadata || {}), staff: true, must_change: true } });
      if (r.error) throw r.error;
      return out({ ok: true });
    }

    if (action === "delete") {
      const id = await own(b.id);
      const r = await sb.auth.admin.deleteUser(id);
      if (r.error) throw r.error;
      return out({ ok: true });
    }

    return out({ error: "unknown action" }, 400);
  } catch (e) {
    const msg = e && (e as any).message ? (e as any).message : String(e);
    console.error("team-api:", msg);
    return out({ error: msg }, 500);
  }
});
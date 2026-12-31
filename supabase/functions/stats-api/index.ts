import { createClient } from "npm:@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const out = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...cors, "content-type": "application/json" } });

// أعداد الأجهزة بس (من غير أي بيانات شخصية)، للأدمن فقط
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  try {
    const admins = (Deno.env.get("ADMIN_EMAILS") || "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const { data } = await sb.auth.getUser(jwt);
    const email = data?.user?.email?.toLowerCase();
    if (!email || !admins.includes(email)) return out({ error: "not admin" }, 403);
    const devices: Record<string, number> = { android: 0, iphone: 0, tablet: 0, computer: 0, unknown: 0 };
    for (let page = 1; page <= 20; page++) {
      const { data: l, error } = await sb.auth.admin.listUsers({ page, perPage: 1000 });
      if (error) throw error;
      for (const u of l.users) {
        if (u.user_metadata?.staff) continue;
        const m = u.user_metadata || {};
        const raw: unknown[] = Array.isArray(m.devices) && m.devices.length ? m.devices : [m.device];
        const list = new Set(raw.map((d) => { const k = String(d || "unknown"); return Object.hasOwn(devices, k) ? k : "unknown"; }));
        for (const k of list) devices[k]++;
      }
      if (l.users.length < 1000) break;
    }
    return out({ devices });
  } catch (e) {
    console.error("stats-api:", e);
    return out({ error: "failed" }, 500);
  }
});
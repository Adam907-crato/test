// Supabase Edge Function: billing-api  (verify_jwt = false)
// الباقات والاشتراكات: واجهة العميل + واجهة الأدمن (ADMIN_EMAILS بس).
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const out = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...cors, "content-type": "application/json" } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = 86400000;
const LIMIT_KEYS = ["orders_month", "products", "team", "branches", "customers"];
const FEATURE_KEYS = ["pos", "inventory", "suppliers", "debts", "repairs", "rest", "att", "reports", "winners", "profit", "ship", "customers", "expenses", "webhook", "branches", "team"];
const num = (v: unknown, d = 0) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
const str = (v: unknown, max = 500) => String(v ?? "").trim().slice(0, max);
const MAX_IMG = 900_000; // حجم الصورة (data URL) الأقصى

async function allUsers(sb: any) {
  const users: any[] = [];
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await sb.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    users.push(...data.users);
    if (data.users.length < 1000) break;
  }
  return users;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  try {
    if (req.method !== "POST") return out({ error: "POST only" }, 405);
    const supaUrl = Deno.env.get("SUPABASE_URL"); const svcKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supaUrl || !svcKey) return out({ error: "supabase env missing" }, 500);
    const admins = (Deno.env.get("ADMIN_EMAILS") || "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
    const jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    if (!jwt) return out({ error: "not signed in" }, 401);
    const sb = createClient(supaUrl, svcKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: ud, error: ue } = await sb.auth.getUser(jwt);
    const me = ud?.user;
    if (ue || !me) return out({ error: "invalid session" }, 401);
    const isAdmin = !!me.email && admins.includes(me.email.toLowerCase());
    let b: any;
    try { b = await req.json(); } catch { return out({ error: "bad json" }, 400); }
    const action = String(b.action || "");

    // ---- مين صاحب الحساب؟ (الموظف بيستخدم اشتراك صاحب المحل)
    const tm = await sb.from("team_members").select("owner_id").eq("user_id", me.id).maybeSingle();
    const ownerId: string = tm.data?.owner_id || me.id;
    const isMember = !!tm.data;

    // بنزامن إيميلات الأدمن لقاعدة البيانات علشان القفل على مستوى السيرفر يستثنيهم
    if (isAdmin) { try { await sb.from("billing_settings").update({ exempt_emails: admins }).eq("id", 1); } catch (_e) { /* ignore */ } }
    const settings = async () => { const { data } = await sb.from("billing_settings").select("enabled,note,dev_features").eq("id", 1).maybeSingle(); return data || { enabled: false, note: "", dev_features: [] }; };

    const stateOf = async (uid: string) => {
      const { data: subs } = await sb.from("subscriptions").select("id,plan_id,plan_name,price,period_days,is_trial,status,method_name,admin_note,starts_at,ends_at,created_at,decided_at").eq("user_id", uid).order("created_at", { ascending: false }).limit(50);
      const list = subs || [];
      const now = Date.now();
      // انتهاء تلقائي
      for (const s of list) if (s.status === "active" && s.ends_at && Date.parse(s.ends_at) < now) { s.status = "expired"; await sb.from("subscriptions").update({ status: "expired" }).eq("id", s.id); }
      const active = list.filter((s: any) => s.status === "active").sort((a: any, c: any) => Date.parse(c.ends_at || 0) - Date.parse(a.ends_at || 0))[0] || null;
      const blocked = !active && list[0]?.status === "blocked";
      const pending = list.find((s: any) => s.status === "pending") || null;
      let plan = null;
      if (active?.plan_id) { const { data } = await sb.from("plans").select("id,name,limits,features").eq("id", active.plan_id).maybeSingle(); plan = data; }
      return { list, active, pending, blocked, plan };
    };

    // ================= واجهة العميل =================
    if (action === "status") {
      const st = await settings();
      const s = await stateOf(ownerId);
      let plans: any[] = [];
      let methods: any[] = [];
      if (!isMember) {
        const { data: ps } = await sb.from("plans").select("id,name,description,price,period_days,is_trial,limits,features,visibility,allowed_emails,sort").eq("active", true).order("sort").order("price");
        const hadAny = s.list.length > 0; const hadTrial = s.list.some((x: any) => x.is_trial);
        const mail = (me.email || "").toLowerCase();
        plans = (ps || []).filter((p: any) => {
          if (p.is_trial && hadTrial) return false;
          if (p.visibility === "all") return true;
          if (p.visibility === "new") return !hadAny;
          if (p.visibility === "unsubscribed") return !s.active;
          if (p.visibility === "specific") return (p.allowed_emails || []).map((x: string) => x.toLowerCase()).includes(mail);
          return false;
        }).map((p: any) => { const { allowed_emails, visibility, ...r } = p; return r; });
        const { data: ms } = await sb.from("pay_methods").select("id,name,kind,account,link,qr,ask_sender,note").eq("active", true).order("sort");
        methods = ms || [];
      }
      return out({
        enabled: !!st.enabled, note: st.note || "", dev: st.dev_features || [], exempt: isAdmin, member: isMember,
        active: s.active, pending: s.pending, blocked: s.blocked, history: s.list.slice(0, 20),
        limits: s.plan?.limits || null, features: s.plan?.features || null, plan_name: s.active?.plan_name || "",
        plans, methods,
      });
    }

    if (action === "subscribe") {
      if (isMember) return out({ error: "الاشتراك من حساب صاحب المحل بس." }, 403);
      const st = await stateOf(me.id);
      if (st.pending) return out({ error: "عندك طلب اشتراك لسه تحت المراجعة." }, 400);
      if (!UUID.test(String(b.plan_id || "")) || !UUID.test(String(b.method_id || ""))) return out({ error: "اختار الباقة وطريقة الدفع." }, 400);
      const { data: plan } = await sb.from("plans").select("*").eq("id", b.plan_id).eq("active", true).maybeSingle();
      if (!plan || plan.is_trial) return out({ error: "الباقة مش متاحة." }, 400);
      const { data: m } = await sb.from("pay_methods").select("*").eq("id", b.method_id).eq("active", true).maybeSingle();
      if (!m) return out({ error: "طريقة الدفع مش متاحة." }, 400);
      const sender_name = str(b.sender_name, 120); const sender_phone = str(b.sender_phone, 40); const proof = String(b.proof || "");
      if ((m.ask_sender === "name" || m.ask_sender === "both") && !sender_name) return out({ error: "اكتب اسم الحساب اللي حوّلت منه." }, 400);
      if ((m.ask_sender === "phone" || m.ask_sender === "both") && !sender_phone) return out({ error: "اكتب رقم التليفون اللي حوّلت منه." }, 400);
      if (!proof.startsWith("data:image/")) return out({ error: "ارفع صورة التحويل." }, 400);
      if (proof.length > MAX_IMG) return out({ error: "الصورة كبيرة. جرّب صورة أصغر." }, 400);
      const { error } = await sb.from("subscriptions").insert({ user_id: me.id, plan_id: plan.id, plan_name: plan.name, price: plan.price, period_days: plan.period_days, is_trial: false, status: "pending", method_name: m.name, sender_name, sender_phone, proof });
      if (error) throw error;
      return out({ ok: true });
    }

    if (action === "start_trial") {
      if (isMember) return out({ error: "الاشتراك من حساب صاحب المحل بس." }, 403);
      const st = await stateOf(me.id);
      if (st.active) return out({ error: "عندك اشتراك شغال." }, 400);
      if (st.list.some((x: any) => x.is_trial)) return out({ error: "استخدمت الفترة التجريبية قبل كده." }, 400);
      if (!UUID.test(String(b.plan_id || ""))) return out({ error: "bad plan" }, 400);
      const { data: plan } = await sb.from("plans").select("*").eq("id", b.plan_id).eq("active", true).eq("is_trial", true).maybeSingle();
      if (!plan) return out({ error: "الفترة التجريبية مش متاحة." }, 400);
      const now = new Date(); const end = new Date(now.getTime() + plan.period_days * DAY);
      const { error } = await sb.from("subscriptions").insert({ user_id: me.id, plan_id: plan.id, plan_name: plan.name, price: 0, period_days: plan.period_days, is_trial: true, status: "active", starts_at: now.toISOString(), ends_at: end.toISOString(), decided_at: now.toISOString() });
      if (error) throw error;
      return out({ ok: true });
    }

    // ================= واجهة الأدمن =================
    if (!isAdmin) return out({ error: "not admin" }, 403);

    if (action === "billing_get") { const st = await settings(); return out({ enabled: !!st.enabled, note: st.note || "", dev: st.dev_features || [], limit_keys: LIMIT_KEYS, feature_keys: FEATURE_KEYS }); }
    if (action === "billing_set") {
      const patch: any = { updated_at: new Date().toISOString() };
      if (typeof b.enabled === "boolean") patch.enabled = b.enabled;
      if (b.note !== undefined) patch.note = str(b.note, 500);
      if (Array.isArray(b.dev)) patch.dev_features = b.dev.filter((x: any) => typeof x === "string" && /^[a-z_]{1,20}$/.test(x)).slice(0, 20);
      const { error } = await sb.from("billing_settings").update(patch).eq("id", 1);
      if (error) throw error;
      return out({ ok: true });
    }

    if (action === "plans_list") { const { data, error } = await sb.from("plans").select("*").order("sort").order("price"); if (error) throw error; return out({ plans: data }); }
    if (action === "plan_save") {
      const p = b.plan || {};
      const limits: any = {}; for (const k of LIMIT_KEYS) { const v = p.limits?.[k]; if (v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v)) && Number(v) >= 0) limits[k] = Math.floor(Number(v)); }
      const features: any = {}; for (const k of FEATURE_KEYS) features[k] = !!p.features?.[k];
      const row: any = {
        name: str(p.name, 80), description: str(p.description, 600), price: Math.max(0, num(p.price)), period_days: Math.min(3650, Math.max(1, Math.floor(num(p.period_days, 30)))),
        is_trial: !!p.is_trial, limits, features, visibility: ["all", "new", "unsubscribed", "specific"].includes(p.visibility) ? p.visibility : "all",
        allowed_emails: (Array.isArray(p.allowed_emails) ? p.allowed_emails : String(p.allowed_emails || "").split(/[\s,;]+/)).map((x: unknown) => String(x).trim().toLowerCase()).filter((x: string) => x.includes("@")).slice(0, 500),
        active: p.active !== false, sort: Math.floor(num(p.sort)),
      };
      if (!row.name) return out({ error: "اكتب اسم الباقة." }, 400);
      if (UUID.test(String(p.id || ""))) { const { error } = await sb.from("plans").update(row).eq("id", p.id); if (error) throw error; return out({ ok: true, id: p.id }); }
      const { data, error } = await sb.from("plans").insert(row).select("id").single(); if (error) throw error; return out({ ok: true, id: data.id });
    }
    if (action === "plan_delete") { if (!UUID.test(String(b.id || ""))) return out({ error: "bad id" }, 400); const { error } = await sb.from("plans").delete().eq("id", b.id); if (error) throw error; return out({ ok: true }); }

    if (action === "methods_list") { const { data, error } = await sb.from("pay_methods").select("*").order("sort"); if (error) throw error; return out({ methods: data }); }
    if (action === "method_save") {
      const m = b.method || {};
      const qr = String(m.qr || ""); if (qr && (!qr.startsWith("data:image/") || qr.length > MAX_IMG)) return out({ error: "صورة الـ QR كبيرة أو غير صالحة." }, 400);
      const row: any = { name: str(m.name, 80), kind: str(m.kind || "wallet", 30), account: str(m.account, 200), link: str(m.link, 500), qr, ask_sender: ["name", "phone", "both", "none"].includes(m.ask_sender) ? m.ask_sender : "both", note: str(m.note, 500), active: m.active !== false, sort: Math.floor(num(m.sort)) };
      if (row.link && !/^https?:\/\//i.test(row.link)) return out({ error: "اللينك لازم يبدأ بـ https://" }, 400);
      if (!row.name) return out({ error: "اكتب اسم وسيلة الدفع." }, 400);
      if (UUID.test(String(m.id || ""))) { const { error } = await sb.from("pay_methods").update(row).eq("id", m.id); if (error) throw error; return out({ ok: true }); }
      const { error } = await sb.from("pay_methods").insert(row); if (error) throw error; return out({ ok: true });
    }
    if (action === "method_delete") { if (!UUID.test(String(b.id || ""))) return out({ error: "bad id" }, 400); const { error } = await sb.from("pay_methods").delete().eq("id", b.id); if (error) throw error; return out({ ok: true }); }

    if (action === "subs_list") {
      let q = sb.from("subscriptions").select("id,user_id,plan_id,plan_name,price,period_days,is_trial,status,method_name,sender_name,sender_phone,admin_note,starts_at,ends_at,created_at,decided_at").order("created_at", { ascending: false }).limit(500);
      if (["pending", "active", "rejected", "blocked", "expired"].includes(String(b.status))) q = q.eq("status", b.status);
      const { data, error } = await q; if (error) throw error;
      const users = await allUsers(sb); const mp = new Map(users.map((u: any) => [u.id, u]));
      const now = Date.now();
      const rows = (data || []).map((s: any) => { const u: any = mp.get(s.user_id); return { ...s, status: s.status === "active" && s.ends_at && Date.parse(s.ends_at) < now ? "expired" : s.status, email: u?.email || "", name: u?.user_metadata?.name || "" }; });
      const { count } = await sb.from("subscriptions").select("id", { count: "exact", head: true }).eq("status", "pending");
      return out({ subs: rows, pending: count || 0 });
    }
    if (action === "subs_pending_count") { const { count } = await sb.from("subscriptions").select("id", { count: "exact", head: true }).eq("status", "pending"); return out({ pending: count || 0 }); }
    if (action === "sub_proof") { if (!UUID.test(String(b.id || ""))) return out({ error: "bad id" }, 400); const { data, error } = await sb.from("subscriptions").select("proof").eq("id", b.id).maybeSingle(); if (error) throw error; return out({ proof: data?.proof || "" }); }

    if (action === "sub_decide") {
      if (!UUID.test(String(b.id || ""))) return out({ error: "bad id" }, 400);
      const { data: s } = await sb.from("subscriptions").select("*").eq("id", b.id).maybeSingle();
      if (!s) return out({ error: "not found" }, 404);
      const d = String(b.decision); const note = str(b.note, 300); const now = new Date();
      if (d === "approve") {
        const days = Math.min(3650, Math.max(1, Math.floor(num(b.days, s.period_days))));
        // لو عنده اشتراك شغال، التجديد بيتضاف على آخره
        const { data: cur } = await sb.from("subscriptions").select("ends_at").eq("user_id", s.user_id).eq("status", "active").order("ends_at", { ascending: false }).limit(1).maybeSingle();
        const base = cur?.ends_at && Date.parse(cur.ends_at) > now.getTime() ? new Date(cur.ends_at) : now;
        const end = new Date(base.getTime() + days * DAY);
        const { error } = await sb.from("subscriptions").update({ status: "active", starts_at: now.toISOString(), ends_at: end.toISOString(), admin_note: note, decided_at: now.toISOString() }).eq("id", s.id);
        if (error) throw error; return out({ ok: true });
      }
      if (d === "reject" || d === "block") {
        const { error } = await sb.from("subscriptions").update({ status: d === "reject" ? "rejected" : "blocked", admin_note: note, decided_at: now.toISOString() }).eq("id", s.id);
        if (error) throw error; return out({ ok: true });
      }
      if (d === "end") { const { error } = await sb.from("subscriptions").update({ status: "expired", ends_at: now.toISOString(), admin_note: note, decided_at: now.toISOString() }).eq("id", s.id); if (error) throw error; return out({ ok: true }); }
      return out({ error: "bad decision" }, 400);
    }

    // منح اشتراك مباشر لعميل (بالإيميل)
    if (action === "sub_grant") {
      if (!UUID.test(String(b.plan_id || ""))) return out({ error: "اختار الباقة." }, 400);
      const { data: plan } = await sb.from("plans").select("*").eq("id", b.plan_id).maybeSingle(); if (!plan) return out({ error: "الباقة مش موجودة." }, 404);
      const users = await allUsers(sb); const email = str(b.email, 200).toLowerCase();
      const u = users.find((x: any) => (x.email || "").toLowerCase() === email); if (!u) return out({ error: "مفيش عميل بالإيميل ده." }, 404);
      const days = Math.min(3650, Math.max(1, Math.floor(num(b.days, plan.period_days)))); const now = new Date();
      const { error } = await sb.from("subscriptions").insert({ user_id: u.id, plan_id: plan.id, plan_name: plan.name, price: 0, period_days: days, is_trial: false, status: "active", method_name: "منحة من الإدارة", starts_at: now.toISOString(), ends_at: new Date(now.getTime() + days * DAY).toISOString(), decided_at: now.toISOString(), admin_note: str(b.note, 300) });
      if (error) throw error; return out({ ok: true });
    }
    // منح كل العملاء الحاليين (اللي مالهمش اشتراك) باقة لفترة، علشان محدش يتقفل أول ما تشغّل الباقات
    if (action === "grant_existing") {
      if (!UUID.test(String(b.plan_id || ""))) return out({ error: "اختار الباقة." }, 400);
      const { data: plan } = await sb.from("plans").select("*").eq("id", b.plan_id).maybeSingle(); if (!plan) return out({ error: "الباقة مش موجودة." }, 404);
      const days = Math.min(3650, Math.max(1, Math.floor(num(b.days, 30)))); const now = new Date();
      const users = await allUsers(sb);
      const { data: members } = await sb.from("team_members").select("user_id");
      const mset = new Set((members || []).map((m: any) => m.user_id));
      const { data: has } = await sb.from("subscriptions").select("user_id");
      const hset = new Set((has || []).map((m: any) => m.user_id));
      const rows = users.filter((u: any) => !mset.has(u.id) && !hset.has(u.id) && !admins.includes((u.email || "").toLowerCase())).map((u: any) => ({ user_id: u.id, plan_id: plan.id, plan_name: plan.name, price: 0, period_days: days, is_trial: false, status: "active", method_name: "منحة للعملاء الحاليين", starts_at: now.toISOString(), ends_at: new Date(now.getTime() + days * DAY).toISOString(), decided_at: now.toISOString() }));
      for (let i = 0; i < rows.length; i += 200) { const { error } = await sb.from("subscriptions").insert(rows.slice(i, i + 200)); if (error) throw error; }
      return out({ ok: true, granted: rows.length });
    }

    return out({ error: "unknown action" }, 400);
  } catch (e) {
    return out({ error: String((e as any)?.message || e) }, 500);
  }
});
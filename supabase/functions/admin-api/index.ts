// Supabase Edge Function: admin-api
// واجهة الأدمن: بتسمح لإيميلاتك (ADMIN_EMAILS) بس تشوف وتعدّل حسابات العملاء وبياناتهم، وموظفو الدعم بصلاحيات محددة.
// لازم تقفل Verify JWT (الدالة بتتحقق من المستخدم بنفسها).
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const out = (o: unknown, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { ...cors, "content-type": "application/json" } });

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KINDS = new Set(["product", "batch", "order", "ad", "customer", "settings", "alert", "inbox", "supplier", "shift", "transfer", "attendance", "payroll", "ledger", "expense", "rtab", "ticket"]);
const KIND_OK = /^[a-z_]{1,40}$/;
const chunk = <T,>(a: T[], n: number) => { const r: T[][] = []; for (let i = 0; i < a.length; i += n) r.push(a.slice(i, i + n)); return r; };
const allUsers = async (sb: any) => {
  const users: any[] = [];
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await sb.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    users.push(...data.users);
    if (data.users.length < 1000) break;
  }
  return users;
};

async function upsertRecs(sb: any, uid: string, recs: any): Promise<number> {
  const rows = (Array.isArray(recs) ? recs : []).filter((r: any) => r && KIND_OK.test(String(r.kind)) && String(r.id || "") && r.data && typeof r.data === "object")
    .map((r: any) => ({ user_id: uid, kind: String(r.kind), id: String(r.id), data: r.data, created_at: r.created_at || undefined, updated_at: r.updated_at || new Date().toISOString() }));
  let n = 0;
  for (const c of chunk(rows, 300)) {
    const { error } = await sb.from("records").upsert(c, { onConflict: "user_id,kind,id" });
    if (error) throw error;
    n += c.length;
  }
  return n;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  try {
    if (req.method !== "POST") return out({ error: "POST only" }, 405);
    const supaUrl = Deno.env.get("SUPABASE_URL");
    const svcKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supaUrl || !svcKey) return out({ error: "supabase env missing" }, 500);
    const admins = (Deno.env.get("ADMIN_EMAILS") || "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
    if (!admins.length) return out({ error: "ADMIN_EMAILS secret is not set" }, 500);

    const jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    if (!jwt) return out({ error: "not signed in" }, 401);
    const sb = createClient(supaUrl, svcKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: ud, error: ue } = await sb.auth.getUser(jwt);
    const me = ud?.user;
    if (ue || !me || !me.email) return out({ error: "invalid session" }, 401);
    const isAdmin = admins.includes(me.email.toLowerCase());
    // موظف دعم؟ (بيتضاف من لوحة الأدمن، وليه صلاحيات محددة)
    let perms: string[] = ["all"]; let staffName = "";
    if (!isAdmin) {
      const { data: sr } = await sb.from("support_staff").select("name,perms,active").eq("user_id", me.id).maybeSingle();
      if (!sr || !sr.active) return out({ error: "not admin" }, 403);
      perms = Array.isArray(sr.perms) ? sr.perms : []; staffName = sr.name || "";
    }
    const can = (p: string) => isAdmin || perms.includes(p);
    const need = (p: string) => { if (!can(p)) throw new Error("forbidden"); };

    let b: any;
    try { b = await req.json(); } catch { return out({ error: "bad json" }, 400); }
    const action = String(b.action || "");
    const needId = () => { if (!UUID.test(String(b.id || ""))) throw new Error("bad user id"); return String(b.id); };

    if (action === "whoami") return out({ admin: true, role: isAdmin ? "admin" : "support", perms: isAdmin ? ["all"] : perms, email: me.email });
    // موظف الدعم مسموحله بس الأكشنز اللي صلاحياته تغطيها
    if (!isAdmin) {
      const g = action.startsWith("chat_") ? "chat" : action.startsWith("feedback_") ? "feedback" : action === "deletions_list" ? "deletions" : (action === "marks_list" || action === "mark_set") ? "marks" : "";
      if (!g) return out({ error: "forbidden" }, 403);
      if (g === "marks") { if (!(perms.includes("feedback") || perms.includes("deletions"))) return out({ error: "forbidden" }, 403); if (action === "mark_set" && !perms.includes(String(b.kind) === "deletion" ? "deletions" : "feedback")) return out({ error: "forbidden" }, 403); }
      else need(g);
    }

    if (action === "list_users") {
      const users: any[] = [];
      for (let page = 1; page <= 10; page++) {
        const { data, error } = await sb.auth.admin.listUsers({ page, perPage: 1000 });
        if (error) throw error;
        users.push(...data.users);
        if (data.users.length < 1000) break;
      }
      const st = await sb.rpc("admin_user_stats");
      if (st.error) throw new Error("admin_user_stats: " + st.error.message + " (شغّل schema-v2.sql)");
      const m = new Map<string, any>();
      for (const r of st.data as any[]) {
        const o = m.get(r.user_id) || { counts: {}, last: null };
        o.counts[r.kind] = Number(r.n);
        if (!o.last || r.last_at > o.last) o.last = r.last_at;
        m.set(r.user_id, o);
      }
      // نشاط كل حساب واسم المتجر، وحسابات الموظفين (تابعة لمين)
      const sres = await sb.from("records").select("user_id, activity:data->>activity, activityName:data->>activityName, store:data->>storeName, biz:data->>biz").eq("kind", "settings").eq("id", "main");
      const sm = new Map<string, any>();
      for (const r of (sres.data || []) as any[]) sm.set(r.user_id, r);
      const tres = await sb.from("team_members").select("user_id, owner_id, active");
      const tm = new Map<string, any>();
      for (const r of (tres.data || []) as any[]) tm.set(r.user_id, r);
      const byId = new Map<string, string>();
      users.forEach((u) => byId.set(u.id, u.email || ""));
      return out({
        users: users.map((u) => ({
          id: u.id, email: u.email, name: u.user_metadata?.full_name || "", phone: u.user_metadata?.phone || "", created_at: u.created_at, last_sign_in_at: u.last_sign_in_at,
          confirmed: !!u.email_confirmed_at, banned_until: u.banned_until || null,
          counts: m.get(u.id)?.counts || {}, last_data_at: m.get(u.id)?.last || null,
          activity: sm.get(u.id)?.activity || "", activity_name: sm.get(u.id)?.activityName || "", store: sm.get(u.id)?.store || "", biz: sm.get(u.id)?.biz || "",
          staff_of: tm.get(u.id) ? (byId.get(tm.get(u.id).owner_id) || tm.get(u.id).owner_id) : "",
        })),
      });
    }

    if (action === "create_user") {
      const email = String(b.email || "").trim(); const password = String(b.password || "");
      if (!email || password.length < 8) throw new Error("الإيميل وكلمة سر 8 حروف على الأقل");
      const meta: Record<string, unknown> = {};
      if (b.name) meta.full_name = String(b.name).trim();
      if (b.phone) meta.phone = String(b.phone).trim();
      const { data, error } = await sb.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: meta });
      if (error) throw error;
      return out({ ok: true, id: data.user?.id });
    }

    if (action === "update_user") {
      const id = needId(); const patch: any = {};
      if (b.email) patch.email = String(b.email).trim();
      if (b.password) { if (String(b.password).length < 8) throw new Error("كلمة السر 8 حروف على الأقل"); patch.password = String(b.password); }
      if (b.ban === true) { if (id === me.id) throw new Error("مينفعش توقف حسابك"); patch.ban_duration = "876000h"; }
      if (b.ban === false) patch.ban_duration = "none";
      if (b.confirm === true) patch.email_confirm = true;
      if (b.name !== undefined || b.phone !== undefined) {
        const cur = await sb.auth.admin.getUserById(id);
        const meta: Record<string, unknown> = { ...(cur.data?.user?.user_metadata || {}) };
        if (b.name !== undefined) meta.full_name = String(b.name).trim();
        if (b.phone !== undefined) meta.phone = String(b.phone).trim();
        patch.user_metadata = meta;
      }
      const { error } = await sb.auth.admin.updateUserById(id, patch);
      if (error) throw error;
      return out({ ok: true });
    }

    if (action === "send_reset") {
      const email = String(b.email || "").trim();
      if (!email) throw new Error("email required");
      const { error } = await sb.auth.resetPasswordForEmail(email, b.redirectTo ? { redirectTo: String(b.redirectTo) } : undefined);
      if (error) throw error;
      return out({ ok: true });
    }

    if (action === "delete_user") {
      const id = needId();
      if (id === me.id) throw new Error("مينفعش تحذف حسابك");
      await sb.from("records").delete().eq("user_id", id);
      const { error } = await sb.auth.admin.deleteUser(id);
      if (error) throw error;
      return out({ ok: true });
    }

    if (action === "list_records") {
      const id = needId();
      let q = sb.from("records").select("kind,id,data,updated_at").eq("user_id", id).order("updated_at", { ascending: false }).limit(500);
      if (b.kind) { if (!KINDS.has(String(b.kind))) throw new Error("bad kind"); q = q.eq("kind", String(b.kind)); }
      const { data, error } = await q;
      if (error) throw error;
      return out({ records: data });
    }

    if (action === "save_record") {
      const id = needId(); const kind = String(b.kind || ""); const rid = String(b.rid || "");
      if (!KINDS.has(kind) || !rid) throw new Error("bad kind/id");
      if (!b.data || typeof b.data !== "object") throw new Error("data must be an object");
      const { error } = await sb.from("records").upsert(
        { user_id: id, kind, id: rid, data: b.data, updated_at: new Date().toISOString() },
        { onConflict: "user_id,kind,id" },
      );
      if (error) throw error;
      return out({ ok: true });
    }

    if (action === "delete_record") {
      const id = needId(); const kind = String(b.kind || ""); const rid = String(b.rid || "");
      if (!KINDS.has(kind) || !rid) throw new Error("bad kind/id");
      const { error } = await sb.from("records").delete().eq("user_id", id).eq("kind", kind).eq("id", rid);
      if (error) throw error;
      return out({ ok: true });
    }

    // سجلات نوع معين من كل العملاء (مثلاً الموردين) مع إيميل صاحبها
    if (action === "list_kind") {
      const kind = String(b.kind || "");
      if (!KINDS.has(kind)) throw new Error("bad kind");
      const { data, error } = await sb.from("records").select("user_id,id,data,updated_at").eq("kind", kind).order("updated_at", { ascending: false }).limit(2000);
      if (error) throw error;
      const emails = new Map<string, string>();
      for (let page = 1; page <= 10; page++) {
        const r = await sb.auth.admin.listUsers({ page, perPage: 1000 });
        if (r.error) throw r.error;
        r.data.users.forEach((u) => emails.set(u.id, u.email || ""));
        if (r.data.users.length < 1000) break;
      }
      return out({ records: (data as any[]).map((r) => ({ ...r, email: emails.get(r.user_id) || "" })) });
    }

    // اقتراحات وملاحظات العملاء
    if (action === "feedback_list") {
      const { data, error } = await sb.from("feedback").select("id,user_id,email,kind,text,activity,status,created_at").order("created_at", { ascending: false }).limit(500);
      if (error) throw error;
      return out({ feedback: data });
    }
    if (action === "feedback_set") {
      const fid = String(b.fid || ""); const status = String(b.status || "");
      if (!UUID.test(fid) || !["new", "seen", "done"].includes(status)) throw new Error("bad input");
      const { error } = await sb.from("feedback").update({ status }).eq("id", fid);
      if (error) throw error;
      return out({ ok: true });
    }
    // أسباب حذف الحسابات
    if (action === "deletions_list") {
      const { data, error } = await sb.from("account_deletions").select("id,email,name,activity,reason,created_at").order("created_at", { ascending: false }).limit(500);
      if (error) throw error;
      return out({ deletions: data });
    }

    // علامات "متحرّر" للأدمن (أنشطة جديدة / حذف حسابات)
    if (action === "marks_list") {
      const { data, error } = await sb.from("admin_marks").select("kind,ref,done");
      if (error) throw error;
      return out({ marks: data });
    }
    if (action === "mark_set") {
      const kind = String(b.kind || ""); const ref = String(b.ref || "");
      if (!/^[a-z_]{1,20}$/.test(kind) || !ref || ref.length > 80) throw new Error("bad input");
      const { error } = await sb.from("admin_marks").upsert({ kind, ref, done: !!b.done, updated_at: new Date().toISOString() }, { onConflict: "kind,ref" });
      if (error) throw error;
      return out({ ok: true });
    }
    if (action === "feedback_delete") {
      const fid = String(b.fid || "");
      if (!UUID.test(fid)) throw new Error("bad input");
      const { error } = await sb.from("feedback").delete().eq("id", fid);
      if (error) throw error;
      return out({ ok: true });
    }

    // ===== شات الدعم =====
    if (action === "chat_list") {
      const { data, error } = await sb.from("support_threads").select("id,user_id,visitor_id,email,name,activity,status,unread_admin,last_at").order("last_at", { ascending: false }).limit(200);
      if (error) throw error;
      const ids = (data as any[]).map((t) => t.id);
      const last = new Map<string, any>();
      if (ids.length) {
        const { data: ms } = await sb.from("support_messages").select("thread_id,role,text,created_at").in("thread_id", ids).order("created_at", { ascending: false }).limit(1000);
        for (const m of (ms || []) as any[]) if (!last.has(m.thread_id)) last.set(m.thread_id, m);
      }
      return out({ threads: (data as any[]).map((t) => ({ ...t, last: last.get(t.id) || null })) });
    }
    if (action === "chat_get") {
      const tid = String(b.tid || ""); if (!UUID.test(tid)) throw new Error("bad input");
      const { data, error } = await sb.from("support_messages").select("id,role,text,staff_name,created_at").eq("thread_id", tid).order("created_at", { ascending: true }).limit(300);
      if (error) throw error;
      await sb.from("support_threads").update({ unread_admin: false }).eq("id", tid);
      return out({ messages: data });
    }
    if (action === "chat_reply") {
      const tid = String(b.tid || ""); const text = String(b.text || "").trim().slice(0, 2000);
      if (!UUID.test(tid) || !text) throw new Error("bad input");
      const nm = staffName || "الدعم";
      const { error } = await sb.from("support_messages").insert({ thread_id: tid, role: "staff", text, staff_name: nm });
      if (error) throw error;
      await sb.from("support_threads").update({ status: "human", unread_user: true, unread_admin: false, last_at: new Date().toISOString() }).eq("id", tid);
      return out({ ok: true });
    }
    if (action === "chat_status") {
      const tid = String(b.tid || ""); const status = String(b.status || "");
      if (!UUID.test(tid) || !["ai", "human", "closed"].includes(status)) throw new Error("bad input");
      const { error } = await sb.from("support_threads").update({ status, unread_admin: false }).eq("id", tid);
      if (error) throw error;
      return out({ ok: true });
    }
    if (action === "chat_delete") {
      const tid = String(b.tid || ""); if (!UUID.test(tid)) throw new Error("bad input");
      const { error } = await sb.from("support_threads").delete().eq("id", tid);
      if (error) throw error;
      return out({ ok: true });
    }

    // ===== موظفو الدعم (للأدمن بس) =====
    if (action === "staff_list") {
      const { data, error } = await sb.from("support_staff").select("user_id,email,name,perms,active,created_at").order("created_at", { ascending: true });
      if (error) throw error;
      return out({ staff: data });
    }
    if (action === "staff_add") {
      const email = String(b.email || "").trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error("إيميل غير صحيح");
      const users = await allUsers(sb);
      const u = users.find((x: any) => String(x.email || "").toLowerCase() === email);
      if (!u) throw new Error("مفيش حساب بالإيميل ده. اطلب منه يعمل حساب على المنصة الأول.");
      const permsIn = (Array.isArray(b.perms) ? b.perms : []).filter((x: any) => ["chat", "feedback", "deletions"].includes(x));
      const { error } = await sb.from("support_staff").upsert({ user_id: u.id, email, name: String(b.name || "").trim().slice(0, 60), perms: permsIn, active: true }, { onConflict: "user_id" });
      if (error) throw error;
      return out({ ok: true });
    }
    if (action === "staff_set") {
      const uid = String(b.uid || ""); if (!UUID.test(uid)) throw new Error("bad input");
      const patch: any = {};
      if (Array.isArray(b.perms)) patch.perms = b.perms.filter((x: any) => ["chat", "feedback", "deletions"].includes(x));
      if (typeof b.active === "boolean") patch.active = b.active;
      if (typeof b.name === "string") patch.name = b.name.trim().slice(0, 60);
      const { error } = await sb.from("support_staff").update(patch).eq("user_id", uid);
      if (error) throw error;
      return out({ ok: true });
    }
    if (action === "staff_remove") {
      const uid = String(b.uid || ""); if (!UUID.test(uid)) throw new Error("bad input");
      const { error } = await sb.from("support_staff").delete().eq("user_id", uid);
      if (error) throw error;
      return out({ ok: true });
    }

    // ===== نسخ احتياطي لكل المنصة =====
    if (action === "backup_list") {
      const users = await allUsers(sb);
      const st = await sb.rpc("admin_user_stats");
      const cnt = new Map<string, number>();
      for (const r of ((st.data || []) as any[])) cnt.set(r.user_id, (cnt.get(r.user_id) || 0) + Number(r.n));
      const tm = await sb.from("team_members").select("user_id,owner_id,name,phone,role_id,active,created_at");
      if (tm.error) throw tm.error;
      return out({
        users: users.map((u) => ({ id: u.id, email: u.email || "", phone: u.phone || "", meta: u.user_metadata || {}, created_at: u.created_at, records: cnt.get(u.id) || 0 })),
        team: tm.data,
      });
    }
    if (action === "backup_user") {
      const id = needId();
      const rows: any[] = [];
      for (let from = 0; from < 200000; from += 1000) {
        const { data, error } = await sb.from("records").select("kind,id,data,created_at,updated_at").eq("user_id", id).order("kind").order("id").range(from, from + 999);
        if (error) throw error;
        rows.push(...data);
        if (data.length < 1000) break;
      }
      return out({ records: rows });
    }
    // استرجاع: بيلاقي الحساب بالـ id وبعدين بالإيميل، ولو مش موجود وطلبت إنشاءه بينشئه (والعميل يعمل "نسيت كلمة السر")
    if (action === "restore_records") {
      let target = String(b.target || "");
      if (!target) {
        const users = await allUsers(sb);
        const email = String(b.email || "").toLowerCase();
        const hit = users.find((u) => u.id === String(b.old_id || "")) || (email ? users.find((u) => (u.email || "").toLowerCase() === email) : null);
        if (hit) target = hit.id;
        else if (b.create_missing && email) {
          const pw = crypto.randomUUID() + "Aa1!";
          const { data, error } = await sb.auth.admin.createUser({ email, password: pw, email_confirm: true, user_metadata: b.meta && typeof b.meta === "object" ? b.meta : {} });
          if (error) throw error;
          target = data.user.id;
          return out({ target, created: true, n: await upsertRecs(sb, target, b.records) });
        } else return out({ target: "", skipped: true, n: 0 });
      }
      if (!UUID.test(target)) throw new Error("bad target");
      return out({ target, n: await upsertRecs(sb, target, b.records) });
    }
    if (action === "restore_team") {
      const rows = (Array.isArray(b.rows) ? b.rows : []).filter((r: any) => UUID.test(String(r.user_id)) && UUID.test(String(r.owner_id)));
      let n = 0;
      for (const c of chunk(rows, 200)) {
        const { error } = await sb.from("team_members").upsert(c.map((r: any) => ({ user_id: r.user_id, owner_id: r.owner_id, name: String(r.name || ""), phone: String(r.phone || ""), role_id: String(r.role_id || "staff"), active: r.active !== false })), { onConflict: "user_id" });
        if (error) throw error;
        n += c.length;
      }
      return out({ n });
    }

    return out({ error: "unknown action" }, 400);
  } catch (e) {
    const msg = e && (e as any).message ? (e as any).message : String(e);
    console.error("admin-api:", msg);
    return out({ error: msg }, 500);
  }
});
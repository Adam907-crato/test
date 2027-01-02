import { createClient } from "npm:@supabase/supabase-js@2";
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json" } });

// استقبال أوردرات أي متجر إلكتروني. التعريف بالرابط الخاص بكل حساب (?t=)
Deno.serve(async (req) => {
  try {
    // التوكن: من الرابط ?t= أو من هيدر Authorization: Bearer أو x-webhook-token
    const headerTok = (req.headers.get("x-webhook-token") || (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "")).trim();
    const tok = (new URL(req.url).searchParams.get("t") || headerTok).trim().toLowerCase();
    if (!/^[a-f0-9]{32,64}$/.test(tok)) return new Response("unauthorized", { status: 401 });
    const supaUrl = Deno.env.get("SUPABASE_URL");
    const svcKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supaUrl || !svcKey) return json({ error: "server not configured" }, 500);
    const sb = createClient(supaUrl, svcKey);
    const r0 = await sb.from("webhook_tokens").select("user_id").eq("token", tok).maybeSingle();
    if (r0.error) { console.error("token lookup:", r0.error.message); return json({ error: "lookup failed" }, 500); }
    if (!r0.data) return new Response("unauthorized", { status: 401 });
    const userId = r0.data.user_id as string;
    if (req.method === "GET") return json({ tokenOk: true });
    if (req.method !== "POST") return new Response("ok");
    if (Number(req.headers.get("content-length") || 0) > 500_000) return new Response("too large", { status: 413 });

    const al = await sb.rpc("webhook_allowed", { uid: userId });
    if (al.error) { console.error("allowed:", al.error.message); return json({ error: "check failed" }, 500); }
    if (al.data !== true) return json({ error: "feature not available" }, 403);

    const text = await req.text();
    if (text.length > 500_000) return new Response("too large", { status: 413 });
    let body: any;
    // بعض المنصات بتبعت اختبار مش JSON وقت إضافة الرابط
    try { body = JSON.parse(text); } catch { return new Response("ok"); }
    if (!body || typeof body !== "object") return new Response("ok");
    const order = body.data || body.order || body;
    const isStatus = String(body.event_type || "").includes("status") || (body.order_id != null && body.new_status != null);
    const oid = order.id ?? order.order_id;
    if (!isStatus && oid == null) return new Response("ok");
    const key = isStatus ? `es-${body.order_id}-${Date.now()}` : `eo-${String(oid).slice(0, 80)}`;
    const { error } = await sb.from("records").upsert(
      { user_id: userId, kind: "inbox", id: key, data: { id: key, type: isStatus ? "status" : "order", at: Date.now(), raw: body }, updated_at: new Date().toISOString() },
      { onConflict: "user_id,kind,id" },
    );
    if (error) { console.error("DB error:", error.message); return json({ error: "save failed" }, 500); }
    return new Response("ok");
  } catch (e) {
    console.error("Unhandled:", String(e));
    return json({ error: "error" }, 500);
  }
});

// Store orders webhook. Auth = the per-account secret token in ?t= (table webhook_tokens).
import { createClient } from "npm:@supabase/supabase-js@2";
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json" } });

Deno.serve(async (req) => {
  try {
    // التوكن: من الرابط ?t= أو من هيدر Authorization: Bearer أو x-webhook-token
    const headerTok = (req.headers.get("x-webhook-token") || (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "")).trim();
    const tok = (new URL(req.url).searchParams.get("t") || headerTok).trim().toLowerCase();
    if (!/^[a-f0-9]{32,64}$/.test(tok)) return new Response("unauthorized", { status: 401 });
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const r0 = await sb.from("webhook_tokens").select("user_id").eq("token", tok).maybeSingle();
    if (r0.error) { console.error("token lookup:", r0.error.message); return json({ error: "lookup failed" }, 500); }
    if (!r0.data) return new Response("unauthorized", { status: 401 });
    const userId = r0.data.user_id as string;
    if (req.method === "GET") return json({ tokenOk: true });
    if (req.method !== "POST") return new Response("ok");

    const al = await sb.rpc("webhook_allowed", { uid: userId });
    if (al.error) { console.error("allowed:", al.error.message); return json({ error: "check failed" }, 500); }
    if (al.data !== true) return json({ error: "feature not available" }, 403);

    const text = await req.text();
    if (text.length > 500_000) return new Response("too large", { status: 413 });
    let body: any;
    try { body = JSON.parse(text); } catch { return new Response("bad json", { status: 400 }); }
    if (!body || typeof body !== "object") return new Response("bad json", { status: 400 });
    const isStatus = String(body.event_type || "").includes("status") || (body.order_id != null && body.new_status != null);
    const key = isStatus ? `es-${body.order_id}-${Date.now()}` : `eo-${body.id ?? body.order_id ?? Date.now()}`;
    const { error } = await sb.from("records").upsert(
      { user_id: userId, kind: "inbox", id: key, data: { id: key, type: isStatus ? "status" : "order", at: Date.now(), raw: body }, updated_at: new Date().toISOString() },
      { onConflict: "user_id,kind,id" },
    );
    if (error) { console.error("DB error:", error.message); return json({ error: "save failed" }, 500); }
    return new Response("ok");
  } catch (e) {
    console.error("Unhandled:", String(e));
    return json({ error: "server error" }, 500);
  }
});

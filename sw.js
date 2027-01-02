const C = 'mohaseb-shell-v4';
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(C).then((c) => c.add(new Request('./', { cache: 'reload' }))).catch(() => {})); });
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  const keys = await caches.keys();
  await Promise.all(keys.filter((k) => k !== C).map((k) => caches.delete(k)));
  await self.clients.claim();
})()));
self.addEventListener('fetch', (e) => {
  const r = e.request; if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (/supabase\.co$/.test(u.hostname)) return;
  const cdn = /(cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net|unpkg\.com|cdn\.tailwindcss\.com|fonts\.googleapis\.com|fonts\.gstatic\.com|code\.jquery\.com)$/.test(u.hostname);
  if (r.mode !== 'navigate' && u.origin !== self.location.origin && !cdn) return;
  if (r.mode === 'navigate') {
    e.respondWith(caches.open(C).then(async (c) => {
      try {
        const res = await fetch(r);
        if (res && res.ok) c.put(r, res.clone());
        return res;
      } catch (err) {
        const hit = await c.match(r, { ignoreSearch: true });
        return hit || new Response('أوفلاين ومفيش نسخة محفوظة. افتح الأداة مرة والنت شغال.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
      }
    }));
    return;
  }
  e.respondWith(caches.open(C).then(async (c) => {
    const hit = await c.match(r, { ignoreSearch: r.mode === 'navigate' });
    const net = fetch(r).then((res) => { if (res && (res.ok || res.type === 'opaque')) c.put(r, res.clone()); return res; }).catch(() => null);
    if (hit) { e.waitUntil(net); return hit; }
    return (await net) || new Response('أوفلاين ومفيش نسخة محفوظة. افتح الأداة مرة والنت شغال.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  }));
});

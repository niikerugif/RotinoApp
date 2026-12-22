/* Rotino: service worker simples. Guarda a casca do app para abrir rápido e funcionar sem internet.
   Chamadas ao backend (/api/) nunca passam por aqui. */
const V = "rotino-v5";
const SHARE = "rotino-share"; // arquivos recebidos pelo "Compartilhar", até o app pegar
const CORE = ["/", "/app/", "/entrar/", "/assets/tokens.css", "/assets/site.css", "/assets/auth.css", "/assets/icons/icon-192.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(V).then(c => c.addAll(CORE)).then(() => self.skipWaiting()).catch(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V && k !== SHARE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url);
  /* "Compartilhar > Rotino": guarda os arquivos no aparelho (nada vai para o servidor) e abre o app */
  if (r.method === "POST" && u.origin === location.origin && u.pathname === "/app/share") {
    e.respondWith((async () => {
      const q = new URLSearchParams();
      try {
        const fd = await r.formData(), cache = await caches.open(SHARE);
        const files = fd.getAll("files").filter(f => f && f.size);
        await Promise.all(files.slice(0, 20).map((f, i) => cache.put("/__share/" + Date.now() + "-" + i, new Response(f, { headers: { "Content-Type": f.type || "application/octet-stream", "x-name": encodeURIComponent(f.name || "fatura") } }))));
        if (files.length) q.set("shared", "1");
        else ["title", "text", "url"].forEach(k => { const v = fd.get(k); if (v) q.set(k, v); });
      } catch (err) {}
      return Response.redirect("/app/" + (q.toString() ? "?" + q : ""), 303);
    })());
    return;
  }
  if (r.method !== "GET" || u.origin !== location.origin || u.pathname.startsWith("/api/") || u.pathname === "/assets/config.js") return;
  if (r.mode === "navigate") {
    e.respondWith(fetch(r).then(res => { const cp = res.clone(); caches.open(V).then(c => c.put(r, cp)); return res; }).catch(() => caches.match(r).then(m => m || caches.match("/app/"))));
    return;
  }
  if (u.pathname.endsWith(".js") || u.pathname.endsWith(".css")) {
    e.respondWith(fetch(r).then(res => { if (res.ok) { const cp = res.clone(); caches.open(V).then(c => c.put(r, cp)); } return res; }).catch(() => caches.match(r)));
    return;
  }
  e.respondWith(caches.match(r).then(m => { const net = fetch(r).then(res => { if (res.ok) { const cp = res.clone(); caches.open(V).then(c => c.put(r, cp)); } return res; }).catch(() => m); return m || net; }));
});
/* aviso de conta vencendo: o servidor manda, o aparelho mostra; tocar abre o app */
self.addEventListener("push", e => {
  let m = {}; try { m = e.data.json(); } catch (err) {}
  e.waitUntil(self.registration.showNotification(m.title || "Rotino", { body: m.body || "", tag: m.tag || "rotino", renotify: true, icon: "/assets/icons/icon-192.png", lang: "pt-BR" }));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(l => { const c = l.find(x => new URL(x.url).pathname.startsWith("/app")); return c ? c.focus() : self.clients.openWindow("/app/"); }));
});

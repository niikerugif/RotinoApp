/* Rotino: service worker simples. Guarda a casca do app para abrir rápido e funcionar sem internet.
   Chamadas ao backend (/api/) nunca passam por aqui. */
const V = "rotino-v6";
const SHARE = "rotino-share"; // arquivos recebidos pelo "Compartilhar", até o app pegar
const CORE = ["/", "/app/", "/entrar/", "/assets/tokens.css", "/assets/site.css", "/assets/auth.css", "/assets/icons/icon-192.png",
  "/assets/config.js", "/assets/backend.js", "/assets/cloud.js", "/assets/pwa.js", "/assets/fatura.js", "/assets/auth.js"];
/* rede primeiro; sem rede, com erro no servidor ou sem resposta em 5 s, vale a cópia guardada (se houver) */
let slow = 0; // rede que não responde: por 30 s não espera de novo
const fresh = async (r, alt) => {
  const c = await caches.open(V), hit = async () => (await c.match(r)) || (alt ? await c.match(alt) : undefined);
  let done = false;
  const net = fetch(r).then(res => { done = true; if (res.ok && !res.redirected) c.put(r, res.clone()).catch(() => {}); return res; });
  const late = new Promise(ok => setTimeout(ok, Date.now() < slow ? 300 : 5000)).then(() => { if (!done) slow = Date.now() + 3e4; return hit(); });
  try {
    const res = await Promise.race([net, late.then(m => m || net)]);
    return res.status >= 500 ? (await hit()) || res : res;
  } catch (err) { const m = await hit(); if (m) return m; throw err; }
};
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
  if (r.method !== "GET" || u.origin !== location.origin || u.pathname.startsWith("/api/")) return;
  if (r.mode === "navigate") {
    e.respondWith(fresh(r, u.pathname.startsWith("/app") ? "/app/" : u.pathname.startsWith("/entrar") ? "/entrar/" : "/"));
    return;
  }
  if (u.pathname.endsWith(".js") || u.pathname.endsWith(".css")) {
    e.respondWith(fresh(r));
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

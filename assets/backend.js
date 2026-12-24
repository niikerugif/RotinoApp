/* Rotino: camada de backend. O resto do site só fala com window.RotinoBackend.
   Fala com o servidor em server/ (contrato REST descrito em server/README.md),
   configurado por apiUrl em assets/config.js.
   Sem apiUrl: modo demonstração, dados só no navegador. */
(function () {
  var cfg = window.ROTINO_CONFIG || {};
  var kind = "api";
  var enabled = !!cfg.apiUrl;
  var B = window.RotinoBackend = { kind: kind, enabled: enabled, caps: { google: true, magic: false, reset: false } };
  if (!enabled) return;

  var userOf = function (u, md) { md = md || {}; return { id: u.id, email: u.email || "", name: md.full_name || md.name || u.name || "", picture: u.picture || "" }; };

  /* Servidor próprio com login por e-mail e senha e Google (token de ID). */
  var base = String(cfg.apiUrl).replace(/\/+$/, "");
  var TK = "rotino-token";
  var tok = function () { try { return localStorage.getItem(TK) || ""; } catch (e) { return ""; } };
  var setTok = function (t) { try { t ? localStorage.setItem(TK, t) : localStorage.removeItem(TK); } catch (e) {} };
  B.caps = { google: !!cfg.googleClientId, magic: false, reset: false };
  /* ms: desiste depois desse tempo (rede que conecta mas não responde) */
  var call = function (method, path, body, ms) {
    var h = { "Content-Type": "application/json" }; if (tok()) h.Authorization = "Bearer " + tok();
    var ab = ms && window.AbortController ? new AbortController() : null, tm = ab && setTimeout(function () { ab.abort(); }, ms), end = function () { clearTimeout(tm); };
    var p = fetch(base + path, { method: method, headers: h, body: body ? JSON.stringify(body) : undefined, signal: ab ? ab.signal : undefined }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) { var e = new Error(j.error || "http " + r.status); e.status = r.status; e.body = j; throw e; }
        return j;
      });
    });
    p.then(end, end); return p;
  };
  var take = function (j) { if (j.token) setTok(j.token); return { session: !!j.token }; };
  B.getUser = function () {
    if (!tok()) return Promise.resolve(null);
    return call("GET", "/me", null, 5000).then(function (j) { return j.user ? userOf(j.user) : null; }).catch(function (e) {
      if (e.status === 401) setTok(""); if (e.status === 401 || e.status === 403) return null; throw e;
    });
  };
  B.signIn = function (e, p) { return call("POST", "/auth/login", { email: e, password: p }).then(take); };
  B.signUp = function (e, p) { return call("POST", "/auth/signup", { email: e, password: p }).then(take); };
  B.google = function (host, onDone, onError) {
    var s = document.createElement("script"); s.src = "https://accounts.google.com/gsi/client"; s.async = true;
    s.onload = function () {
      google.accounts.id.initialize({
        client_id: cfg.googleClientId,
        callback: function (r) { call("POST", "/auth/google", { idToken: r.credential }).then(take).then(onDone).catch(onError); }
      });
      /* O botão do Rotino fica à vista. O botão do Google é desenhado por cima, invisível,
         esticado para cobrir o nosso: o clique cai nele e o login funciona igual. */
      var wrap = document.createElement("div"); wrap.className = "gwrap";
      host.parentNode.insertBefore(wrap, host); wrap.appendChild(host);
      var d = document.createElement("div"); d.className = "gsi-host"; wrap.appendChild(d);
      var W = Math.max(200, Math.min(400, wrap.clientWidth || 320));
      google.accounts.id.renderButton(d, { type: "standard", theme: "outline", size: "large", text: "continue_with", shape: "pill", width: W, locale: "pt-BR" });
      d.style.width = W + "px";
      d.style.transform = "scale(" + ((wrap.clientWidth || W) / W) + "," + ((wrap.clientHeight || 48) / 40) + ")";
    };
    s.onerror = function () { onError(new Error("google")); };
    document.head.appendChild(s);
  };
  B.onRecovery = function () {};
  B.updatePassword = function () { return Promise.reject(new Error("unsupported")); };
  B.signOut = function () { setTok(""); return Promise.resolve(); };
  /* exclui a conta e os dados no servidor; email é o que a pessoa digitou para confirmar */
  B.deleteAccount = function (email) { return call("POST", "/me/delete", { email: email }, 15000); };
  /* lê o link de um produto no servidor: {ok, name, image, cash, n, pv} */
  B.preview = function (url) { return call("GET", "/preview?url=" + encodeURIComponent(url)); };
  /* aviso de conta vencendo */
  B.push = {
    key: function () { return call("GET", "/push/key"); },
    on: function (o) { return call("POST", "/push/on", o); },
    off: function (o) { return call("POST", "/push/off", o); }
  };
  /* since: versão que já temos; se não mudou, volta {same:true} sem baixar tudo */
  B.load = function (since, ms) { return call("GET", "/data" + (since ? "?since=" + encodeURIComponent(since) : ""), null, ms).then(function (j) { return j.same ? { same: true } : j.data ? { data: j.data, updated_at: j.updated_at } : null; }); };
  /* base: versão em que as mudanças foram feitas; erro 409 = outro aparelho gravou depois (e.body traz os dados atuais) */
  B.save = function (obj, base) { return call("PUT", "/data", { data: obj, base: base }); };
})();

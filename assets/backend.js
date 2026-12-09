/* Rotino: camada de backend. O resto do site só fala com window.RotinoBackend,
   então trocar de banco ou de serviço de login é trocar o "provider" em config.js.

   provider "supabase" (padrão): Supabase Auth + Postgres, sem servidor próprio.
   provider "api": qualquer servidor seu que siga o contrato REST descrito em server/README.md
                   (o repositório traz um servidor pronto em server/).
   Sem nada preenchido em config.js: modo demonstração, dados só no navegador. */
(function () {
  var cfg = window.ROTINO_CONFIG || {};
  var kind = cfg.provider || (cfg.apiUrl ? "api" : "supabase");
  var enabled = kind === "api" ? !!cfg.apiUrl : !!(cfg.supabaseUrl && cfg.supabaseAnonKey);
  var B = window.RotinoBackend = { kind: kind, enabled: enabled, caps: { google: true, magic: false, reset: false } };
  if (!enabled) return;

  var userOf = function (u, md) { md = md || {}; return { id: u.id, email: u.email || "", name: md.full_name || md.name || u.name || "" }; };

  if (kind === "supabase") {
    B.caps = { google: true, magic: true, reset: true };
    var sbP = null;
    var client = function () {
      return sbP || (sbP = new Promise(function (res, rej) {
        if (window.supabase && window.supabase.createClient) return res(window.supabase);
        var s = document.createElement("script"); s.src = "/assets/vendor/supabase.js"; s.async = true;
        s.onload = function () { res(window.supabase); };
        s.onerror = function () { sbP = null; rej(new Error("failed to fetch supabase library")); };
        document.head.appendChild(s);
      }).then(function (m) {
        return m.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, { auth: { persistSession: true, detectSessionInUrl: true } });
      }));
    };
    var ok = function (r) { if (r.error) throw r.error; return r.data; };
    B.getUser = function () { return client().then(function (sb) { return sb.auth.getSession(); }).then(function (r) { var s = r.data && r.data.session; return s ? userOf(s.user, s.user.user_metadata) : null; }); };
    B.signIn = function (e, p) { return client().then(function (sb) { return sb.auth.signInWithPassword({ email: e, password: p }); }).then(ok).then(function () { return { session: true }; }); };
    B.signUp = function (e, p) { return client().then(function (sb) { return sb.auth.signUp({ email: e, password: p, options: { emailRedirectTo: location.origin + "/app/" } }); }).then(ok).then(function (d) { return { session: !!d.session }; }); };
    B.google = function (host, onDone, onError) {
      host.onclick = function () { client().then(function (sb) { return sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: location.origin + "/app/" } }); }).then(ok).catch(onError); };
    };
    B.magic = function (e) { return client().then(function (sb) { return sb.auth.signInWithOtp({ email: e, options: { emailRedirectTo: location.origin + "/app/" } }); }).then(ok); };
    B.reset = function (e) { return client().then(function (sb) { return sb.auth.resetPasswordForEmail(e, { redirectTo: location.origin + "/entrar/" }); }).then(ok); };
    B.onRecovery = function (cb) { client().then(function (sb) { sb.auth.onAuthStateChange(function (ev) { if (ev === "PASSWORD_RECOVERY") cb(); }); }); };
    B.updatePassword = function (p) { return client().then(function (sb) { return sb.auth.updateUser({ password: p }); }).then(ok); };
    B.signOut = function () { return client().then(function (sb) { return sb.auth.signOut(); }); };
    B.load = function () {
      return B.getUser().then(function (u) { return client().then(function (sb) { return sb.from("rotino_data").select("data,updated_at").eq("user_id", u.id).maybeSingle(); }); }).then(ok);
    };
    B.save = function (obj) {
      return B.getUser().then(function (u) { return client().then(function (sb) { return sb.from("rotino_data").upsert({ user_id: u.id, data: obj, updated_at: new Date().toISOString() }); }); }).then(ok);
    };
    return;
  }

  /* provider "api": servidor próprio com login por e-mail e senha e Google (token de ID). */
  var base = String(cfg.apiUrl).replace(/\/+$/, "");
  var TK = "rotino-token";
  var tok = function () { try { return localStorage.getItem(TK) || ""; } catch (e) { return ""; } };
  var setTok = function (t) { try { t ? localStorage.setItem(TK, t) : localStorage.removeItem(TK); } catch (e) {} };
  B.caps = { google: !!cfg.googleClientId, magic: false, reset: false };
  var call = function (method, path, body) {
    var h = { "Content-Type": "application/json" }; if (tok()) h.Authorization = "Bearer " + tok();
    return fetch(base + path, { method: method, headers: h, body: body ? JSON.stringify(body) : undefined }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) { var e = new Error(j.error || "http " + r.status); e.status = r.status; throw e; }
        return j;
      });
    });
  };
  var take = function (j) { if (j.token) setTok(j.token); return { session: !!j.token }; };
  B.getUser = function () {
    if (!tok()) return Promise.resolve(null);
    return call("GET", "/me").then(function (j) { return j.user ? userOf(j.user) : null; }).catch(function (e) {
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
      var d = document.createElement("div"); d.className = "gsi-host"; host.replaceWith(d);
      google.accounts.id.renderButton(d, { type: "standard", theme: "outline", size: "large", text: "continue_with", shape: "pill", width: Math.min(360, d.parentNode.clientWidth || 320), locale: "pt-BR" });
    };
    s.onerror = function () { onError(new Error("google")); };
    document.head.appendChild(s);
  };
  B.onRecovery = function () {};
  B.updatePassword = function () { return Promise.reject(new Error("unsupported")); };
  B.signOut = function () { setTok(""); return Promise.resolve(); };
  B.load = function () { return call("GET", "/data").then(function (j) { return j.data ? { data: j.data, updated_at: j.updated_at } : null; }); };
  B.save = function (obj) { return call("PUT", "/data", { data: obj }).then(function () {}); };
})();

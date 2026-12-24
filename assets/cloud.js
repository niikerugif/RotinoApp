/* Rotino: ponte entre o app e o backend escolhido em config.js (ver backend.js).
   Sem backend configurado, o app roda só com dados no navegador. */
(function () {
  var B = window.RotinoBackend || { enabled: false };
  var C = window.RotinoCloud = { enabled: !!B.enabled, kind: B.kind, loginUrl: "/entrar/", user: null };
  if (!C.enabled) return;
  /* sem resposta do servidor (sem internet), vale quem entrou por último neste aparelho. Sessão recusada ou sem login: null */
  var LU = "rotino-user";
  var keep = function (u) { try { u ? localStorage.setItem(LU, JSON.stringify(u)) : localStorage.removeItem(LU); } catch (e) {} };
  var last = function () {
    try {
      var id = localStorage.getItem("rotino-data-uid"), u = JSON.parse(localStorage.getItem(LU) || "null");
      if (!id || !localStorage.getItem("rotino-data")) return null;
      return u && u.id === id ? u : { id: id, email: "", name: "", picture: "" };
    } catch (e) { return null; }
  };
  C.offline = false;
  C.ready = B.getUser().then(function (u) { keep(u); C.user = u; return u; }).catch(function () { C.offline = true; C.user = last(); return C.user; });
  C.load = function (since, ms) { return B.load(since, ms); };
  C.docRef = { set: function (obj, base) { return B.save(obj, base); } };
  C.deleteAccount = function (email) { return B.deleteAccount(email); };
  C.signOut = function () { keep(null); return B.signOut(); };
})();

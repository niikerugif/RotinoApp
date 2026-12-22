/* Rotino: ponte entre o app e o backend escolhido em config.js (ver backend.js).
   Sem backend configurado, o app roda só com dados no navegador. */
(function () {
  var B = window.RotinoBackend || { enabled: false };
  var C = window.RotinoCloud = { enabled: !!B.enabled, kind: B.kind, loginUrl: "/entrar/", user: null };
  if (!C.enabled) return;
  C.ready = B.getUser().then(function (u) { C.user = u; return u; }).catch(function () { return null; });
  C.load = function (since) { return B.load(since); };
  C.docRef = { set: function (obj, base) { return B.save(obj, base); } };
  C.signOut = function () { return B.signOut(); };
})();

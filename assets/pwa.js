/* Registra o service worker e oferece instalar o app. */
(function () {
  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    window.addEventListener("load", function () { try { navigator.serviceWorker.register("/sw.js").catch(function () {}); } catch (e) {} });
  }
  window.addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); window.__rotinoInstall = e; document.dispatchEvent(new CustomEvent("rotino-installable")); });
})();

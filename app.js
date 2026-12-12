// Gemeinsamer Teil aller App-Seiten: Offline-Speicher (Service Worker) und Hinweis auf neue Versionen.
(() => {
  if (!("serviceWorker" in navigator)) return;
  const root = new URL(".", document.currentScript.src).href;   // app.js liegt im Hauptordner der App
  const hadController = !!navigator.serviceWorker.controller;
  let reloading = false;

  // Nach "Aktualisieren" übernimmt die neue Version: Seite einmal neu laden
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadController || reloading) return;
    reloading = true;
    location.reload();
  });

  function banner(reg) {
    if (document.getElementById("app-update")) return;
    const b = document.createElement("button");
    b.id = "app-update";
    b.type = "button";
    b.textContent = "Neue Version da · tippen zum Aktualisieren";
    b.style.cssText = "position:fixed;left:50%;transform:translateX(-50%);bottom:calc(16px + env(safe-area-inset-bottom,0px));" +
      "z-index:9999;max-width:calc(100% - 32px);padding:12px 20px;border:0;border-radius:999px;background:#f2c35b;color:#0e1220;" +
      "font:700 16px system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.35);cursor:pointer";
    b.onclick = () => {
      b.textContent = "Wird aktualisiert …";
      if (reg.waiting) reg.waiting.postMessage("skipWaiting");
      else location.reload();
    };
    document.body.appendChild(b);
  }

  window.addEventListener("load", async () => {
    try {
      const reg = await navigator.serviceWorker.register(root + "sw.js", { scope: root });
      if (reg.waiting && hadController) banner(reg);
      reg.addEventListener("updatefound", () => {
        const w = reg.installing;
        if (!w) return;
        w.addEventListener("statechange", () => {
          if (w.state === "installed" && navigator.serviceWorker.controller) banner(reg);
        });
      });
      // Bittet den Browser, die Daten (Lernstand) nicht von selbst zu löschen
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    } catch (e) { /* ohne Service Worker läuft die App trotzdem, nur nicht offline */ }
  });
})();

// Service Worker der Lernzentrale: legt alle Dateien beim Installieren ab, damit die App offline läuft.
// Version und Dateiliste trägt build.js ein. Jede neue Version bekommt einen eigenen Speicher.
const VERSION = "2026-12-16-ffa9c37";
const FILES = [
 "./",
 "app.js",
 "assets/fonts/AtkinsonHyperlegible-400.woff2",
 "assets/fonts/AtkinsonHyperlegible-700.woff2",
 "assets/fonts/AtkinsonHyperlegibleMono-400.woff2",
 "assets/fonts/AtkinsonHyperlegibleMono-600.woff2",
 "assets/fonts/Baloo2-600.woff2",
 "assets/fonts/Baloo2-800.woff2",
 "assets/fonts/GrenzeGotisch-600.woff2",
 "assets/fonts/GrenzeGotisch-800.woff2",
 "assets/fonts/Nunito-400.woff2",
 "assets/fonts/Nunito-600.woff2",
 "assets/fonts/Nunito-800.woff2",
 "assets/fonts/PatrickHand-400.woff2",
 "assets/fonts/fonts.css",
 "assets/icons/icon-180.png",
 "assets/icons/icon-192.png",
 "assets/icons/icon-512.png",
 "index.html",
 "lernkartei/cards.json",
 "lernkartei/",
 "lernkartei/index.html",
 "mana-turm/",
 "mana-turm/index.html",
 "manifest.webmanifest",
 "probe-deutsch-2/",
 "probe-deutsch-2/index.html",
 "probe-deutsch-3/",
 "probe-deutsch-3/index.html",
 "probe-deutsch/",
 "probe-deutsch/index.html",
 "probe-englisch-2/",
 "probe-englisch-2/index.html",
 "probe-englisch/",
 "probe-englisch/index.html",
 "uebung.css",
 "uebung.js",
 "zauberfinger/",
 "zauberfinger/index.html"
];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: "reload" })))));
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Die Seite schickt "skipWaiting", wenn das Kind auf "Aktualisieren" tippt
self.addEventListener("message", e => {
  if (e.data === "skipWaiting") self.skipWaiting();
});

// Erst aus dem Speicher, sonst aus dem Netz
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  if (new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    caches.open(VERSION)
      .then(c => c.match(e.request, { ignoreSearch: true }))
      .then(hit => hit || fetch(e.request))
  );
});

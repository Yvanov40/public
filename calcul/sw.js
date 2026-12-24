// Service de l'appli Calcul (service worker) : garde une copie des fichiers pour que l'appli
// s'ouvre sans connexion, et la rend installable. Les feuilles restent dans l'appareil (localStorage).
// Changer VERSION (calcul-v2, calcul-v3…) à chaque modification : c'est ce qui met à jour les appareils.
const VERSION = "calcul-v63";
const LOCAL = ["./", "./index.html", "./manifest.webmanifest", "./icone-192.png", "./icone-512.png", "./icone-maskable-512.png", "./vendor/jspdf.umd.min.js", "./vendor/exceljs.min.js", "./vendor/mots-fr.txt", "./vendor/outfit.woff2", "./vendor/jost.woff2", "./vendor/fredoka.woff2", "./vendor/exo.woff2", "./vendor/vt323.woff2", "./vendor/shippori.woff2", "./vendor/architecte.woff2", "./vendor/lexend.woff2"];

self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(VERSION);
    await Promise.all(LOCAL.map((u) => c.add(u).catch(() => {})));
    self.skipWaiting();
  })());
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith("calcul-") && k !== VERSION) await caches.delete(k);
    await self.clients.claim();
  })());
});

// D'abord Internet (version la plus récente), sinon la copie gardée.
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  e.respondWith((async () => {
    // Réseau qui ne répond pas (Wi-Fi sans Internet, signal faible) : après 3 s, la copie gardée
    const reseau = fetch(req, { cache: "no-cache" }).then(async (res) => {
      if (res.ok) (await caches.open(VERSION)).put(req, res.clone());
      return res;
    });
    try {
      const garde = await caches.match(req, { ignoreSearch: true });
      if (!garde) return await reseau;
      return await Promise.race([reseau, new Promise((ok) => setTimeout(() => ok(garde), 3000))]);
    } catch (err) {
      return (await caches.match(req, { ignoreSearch: true })) || (req.mode === "navigate" ? await caches.match("./index.html") : null) || Response.error();
    }
  })());
});

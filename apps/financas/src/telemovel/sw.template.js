/* Service worker da app do telemóvel (gerado no build). A app funciona totalmente sem internet. */
const CACHE = "fc-telemovel-__VERSAO__";
const FICHEIROS = __FICHEIROS__;

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FICHEIROS.map((f) => new URL(f, self.location).href))));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("fc-telemovel-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener("message", (e) => { if (e.data === "atualizar") self.skipWaiting(); });

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  const navegar = req.mode === "navigate";
  // ignoreVary: os scripts de módulo levam o cabeçalho Origin e o servidor pode responder com "Vary"
  e.respondWith(
    caches.match(req, { ignoreSearch: navegar, ignoreVary: true }).then((hit) =>
      hit ?? fetch(req).catch((erro) => (navegar ? caches.match(new URL("../telemovel/", self.location).href, { ignoreVary: true }) : Promise.reject(erro)))),
  );
});

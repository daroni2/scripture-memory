// Scripture Memory offline cache.
// Pages: try the network first (so updates show up), fall back to the saved copy offline.
// Fonts: use the saved copy first.
const CACHE = "scripture-memory-v3";
const FILES = ["./", "./index.html", "./manifest.webmanifest", "./icon-180.png", "./icon-192.png", "./icon-512.png"];
// The PDF reader is saved too, but a missing copy must not stop the rest being saved.
const EXTRA = ["./pdfjs/pdf.min.js", "./pdfjs/pdf.worker.min.js"];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return c.addAll(FILES).then(function () {
      return Promise.all(EXTRA.map(function (f) { return c.add(f).catch(function () {}); }));
    });
  }));
  self.skipWaiting();
});

self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }));
  self.clients.claim();
});

function withTimeout(promise, ms) {
  return new Promise(function (resolve, reject) {
    const t = setTimeout(function () { reject(new Error("timeout")); }, ms);
    promise.then(function (r) { clearTimeout(t); resolve(r); }, function (err) { clearTimeout(t); reject(err); });
  });
}

self.addEventListener("fetch", function (e) {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    // A slow connection uses the saved copy after 4 seconds, but if there is no saved
    // copy it keeps waiting for the network. Only page loads fall back to the app page:
    // a script must never be answered with a page.
    const net = fetch(req).then(function (res) {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); }); }
      return res;
    });
    e.respondWith(
      withTimeout(net, 4000).catch(function () {
        return caches.match(req, { ignoreSearch: true }).then(function (r) {
          return r || net.catch(function () {
            return req.mode === "navigate" ? caches.match("./index.html") : Response.error();
          });
        });
      })
    );
  } else if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") {
    e.respondWith(
      caches.match(req).then(function (r) {
        return r || fetch(req).then(function (res) {
          const copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); }); return res;
        });
      })
    );
  }
});

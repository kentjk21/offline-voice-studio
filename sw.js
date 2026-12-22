const C = 'tinig-v3';
self.oninstall = e => { self.skipWaiting(); e.waitUntil(fetch('files.json').then(r => r.json()).then(f => caches.open(C).then(c => c.addAll(f)))); };
self.onactivate = e => e.waitUntil(Promise.all(['tinig-v1', 'tinig-v2'].map(k => caches.delete(k))));
// Use the newest file when online, saved copy if not
self.onfetch = e => e.respondWith(fetch(e.request).catch(() => caches.match(e.request)));

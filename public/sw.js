// Lets the app open without internet. Only this site's own files are cached, never Supabase data.
const CACHE = 'antrenman-v2'
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
self.addEventListener('fetch', (e) => {
  const { request } = e
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return
  const store = (res) => {
    if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(request, copy))) }
    return res
  }
  // Built files have a hash in their name, so a cached copy is never stale.
  e.respondWith(request.url.includes('/assets/')
    ? caches.open(CACHE).then((c) => c.match(request)).then((hit) => hit ?? fetch(request).then(store))
    : fetch(request).then(store).catch(async () => (await (await caches.open(CACHE)).match(request)) ?? Response.error()))
})

const cacheName='brindis-ec-31-59373f97bb9967c',files=["app.js","barra.css","barra.js","carta.css","carta.js","coord.js","core.js","datos.js","estilo.css","icono.svg","ilustraciones/brisa-cero.svg","ilustraciones/brisa.svg","ilustraciones/cuba.svg","ilustraciones/toronja.svg","index.html","network.js","peer.js","qr.js","supplies.css","supplies.js"];
const root=new URL(self.registration.scope);
self.addEventListener('install',event=>event.waitUntil((async()=>{const cache=await caches.open(cacheName);await cache.addAll(files.map(f=>new Request(new URL(f,root),{cache:'reload'})));await self.skipWaiting()})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith('brindis-ec-31-')&&k!==cacheName)await caches.delete(k);await self.clients.claim()})()));
self.addEventListener('fetch',event=>{
 const req=event.request,u=new URL(req.url);
 if(req.method!=='GET'||u.origin!==root.origin||!u.pathname.startsWith(root.pathname))return;
 let path=u.pathname.slice(root.pathname.length)||'index.html';
 if(!files.includes(path))return;
 event.respondWith((async()=>{
  const cache=await caches.open(cacheName),hit=await cache.match(new URL(path,root));
  if(hit)return hit;
  return fetch(req)
 })())
});

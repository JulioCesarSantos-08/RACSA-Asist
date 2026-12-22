const CACHE = "racsa-shell-v2.2.0";
const SHELL = ["./index.html","./panel.html","./perfil.html","./admin.html","./ui.css","./login.css","./panel.css","./perfil.css","./admin.css","./pwa.js","./panel.js","./perfil.js","./admin.js","./excel.js","./nombres.js","./manifest.webmanifest","./imagenes/logo1.png","./imagenes/icono1.png","./imagenes/pwa-192.png","./imagenes/pwa-512.png","./imagenes/pwa-maskable.png","./imagenes/campo-racsa.webp","./offline.html"];
self.addEventListener("install",event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(SHELL)).then(()=>self.skipWaiting())));
self.addEventListener("activate",event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith("racsa-shell-")&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",event=>{
  const req=event.request;
  if(req.method!=="GET" || new URL(req.url).origin!==self.location.origin)return;
  if(req.mode==="navigate"){
    event.respondWith(fetch(req).catch(()=>caches.match("./offline.html")));
    return;
  }
  const url=new URL(req.url);
  const own=SHELL.some(path=>new URL(path,self.registration.scope).pathname===url.pathname);
  if(!own)return;
  event.respondWith(fetch(req).then(res=>{if(res.ok){const copy=res.clone();caches.open(CACHE).then(c=>c.put(req,copy));}return res;}).catch(()=>caches.match(req)));
});

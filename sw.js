/* 圏外でも開けるようにする。画面のファイルだけを扱い、釣行記録(IndexedDB)・天気・潮汐の通信には触らない。
   つながるときは必ず新しい版を取りに行くので、更新はこれまでどおり反映される */
const CACHE="fishing-note-v1";
const PAGES=["./","tide/index.html","sink/index.html","sink/voice.js","sink/gate.js"];
const LIBS=["https://unpkg.com/leaflet@1.9.4/dist/leaflet.css","https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"];
const urls=PAGES.map(p=>new URL(p,registration.scope).href);
const keyOf=u=>{u=new URL(u);u.search="";u.hash="";
  if(u.href===new URL("index.html",registration.scope).href)return urls[0];
  if(/\/(tide|sink)\/$/.test(u.pathname))u.pathname+="index.html";
  return u.href};
// 転送(リダイレクト)を経た応答はそのままだと画面として使えないので、作り直して保存する
const clean=async r=>new Response(await r.blob(),{status:200,headers:{"Content-Type":r.headers.get("Content-Type")||"text/html"}});
async function refresh(key,req){const r=await fetch(req||key,{cache:"no-cache"});
  if(r.ok){const c=await caches.open(CACHE);await c.put(key,await clean(r.clone()))}return r}
self.addEventListener("install",e=>{self.skipWaiting();
  e.waitUntil((async()=>{await Promise.all(urls.map(u=>refresh(u).then(r=>{if(!r.ok)throw new Error(u+" "+r.status)})));
    const c=await caches.open(CACHE);
    await Promise.allSettled(LIBS.map(async u=>c.put(u,await fetch(u,{mode:"no-cors"}))))})())});
self.addEventListener("activate",e=>e.waitUntil((async()=>{
  for(const k of await caches.keys())if(k.startsWith("fishing-note-")&&k!==CACHE)await caches.delete(k);
  await clients.claim()})()));
self.addEventListener("fetch",e=>{
  if(e.request.method!=="GET")return;
  if(LIBS.includes(e.request.url)){
    e.respondWith(caches.match(e.request.url).then(m=>m||fetch(e.request)));return}
  const key=keyOf(e.request.url);if(!urls.includes(key))return;
  const net=refresh(key,e.request.url);
  e.waitUntil(net.catch(()=>{}));
  e.respondWith((async()=>{
    const old=await caches.match(key);
    if(!old)return net.then(r=>r.redirected?clean(r):r);
    // 電波が弱いときは4秒で見切って、保存済みの画面を出す
    return Promise.race([net.then(r=>r.ok?r.redirected?clean(r):r:old,()=>old),new Promise(f=>setTimeout(f,4000,old))]);
  })());
});

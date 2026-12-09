// The cache only contains the public-in-this-session deck artwork and static UI.
const CACHE='terra-atelier-observatory-v2';
const previous='terra-atelier-editorial-v1';
const url=path=>new URL(path,self.registration.scope).href;
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('message',event=>{
  if(event.data!=='prepare'||!event.ports[0])return;
  const port=event.ports[0];
  event.waitUntil((async()=>{
    try{
      const cache=await caches.open(CACHE);
      if(await cache.match(url('.ready'))){port.postMessage(true);return;}
      const paths=['./','index.html','src/table.js','src/reading.js','src/session.js','src/spreads.js','src/table.css','data/deck.json','data/meanings.json','data/copy.js','assets/felt.png','assets/cards/back.png'];
      const response=await fetch(url('data/deck.json'));
      if(!response.ok)throw Error();
      const deck=await response.json();
      if(deck.length!==78)throw Error();
      paths.push(...deck.map(card=>'assets/cards/'+card.id+'.webp'));
      for(let i=0;i<paths.length;i+=6){
        const batch=paths.slice(i,i+6);
        await Promise.all(batch.map(async path=>{
          const res=await fetch(url(path),{cache:'reload'});
          if(!res.ok||res.redirected)throw Error();
          await cache.put(url(path),res);
        }));
      }
      await cache.put(url('.ready'),new Response('ready'));
      for(const key of await caches.keys())if(key.startsWith('terra-atelier-')&&key!==CACHE)await caches.delete(key);
      port.postMessage(true);
    }catch{port.postMessage(false);}
  })());
});
self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET'||!request.url.startsWith(self.registration.scope))return;
  event.respondWith(fetch(request).catch(async()=>{
    // An installed deck stays usable until the new edition is completely saved.
    for(const name of [CACHE,previous]){
      if(!await caches.has(name))continue;
      const cache=await caches.open(name);
      if(await cache.match(url('.ready')))return await cache.match(request)||Response.error();
    }
    return Response.error();
  }));
});

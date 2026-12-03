const VERSION='a3dfbe6c68eee540';
const BASE=new URL('./',self.registration.scope);
const PREFIX='nutrir-shell:'+BASE.pathname+':';
const CACHE=PREFIX+VERSION;
const APP_HASHES={
  'food-search.js':'6b05b36d8bc38d107abaf5c04d0d9c4a007cc4fd2d1575da346b3e710193fc39',
  'app.js':'fd58f79e9db967bc009e9969362f8c7659276673c899143d9471808a4ffdf723',
  'menu-ui.js':'aedb0384cf16cb9c44e17180c7d46d83212d816f437e229c5111a17ae036c9d3',
  'reports.js':'272430bcda962ac40e9badd17238f18afd51e986395c655758dd708b1f64bb32',
  'foods.js':'4349595a50f581724e53c4f33c91fc50883156e294bb87bc97973b6567fae41f',
  'household-measures.js':'11ab559250c04d9a81f779fef81e64a792784cc330027df409eb84c583d3ddee',
  'ibge-measure-data.js':'a7ec12b69a8e165df70d9737a7bedc1c510d53122b55ae7533032c7b6ce13960',
  'nutrition.js':'3e7e1a68ae8b350fc937e1ecd67e847c27c94704ca167b6c4f30fea7e0a92e22',
  'style.css':'25e52cd19862517e28a314c1639f5f9355b3a0631f110d99cb028624c84e1c01',
};
const ASSETS=['./','./index.html','./app.js','./local-vault.js','./validation.js','./domain.js','./foods.js','./household-measures.js','./ibge-measure-data.js','./food-search.js','./nutrition.js','./menu-ui.js','./app-update.js','./reports.js','./style.css','./icon-192.png','./icon-512.png','./manifest.webmanifest','./icon.svg'].map(path=>new URL(path,BASE).href);

function supportsUpdatePrompt(worker){
  return new Promise(resolve=>{
    const channel=new MessageChannel();
    const finish=value=>{clearTimeout(timer);channel.port1.close();resolve(value);};
    const timer=setTimeout(()=>finish(false),1500);
    channel.port1.onmessage=event=>finish(typeof event.data?.version==='string');
    try{worker.postMessage({type:'NUTRIR_VERSION'},[channel.port2]);}
    catch{finish(false);}
  });
}

self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  try{
    await Promise.all(ASSETS.map(async asset=>{
      const url=new URL(asset);
      url.searchParams.set('nutrir-release',VERSION);
      const response=await fetch(url,{cache:'reload'});
      if(!response.ok)throw Error('Falha ao preparar '+url.pathname);
      if(asset===ASSETS[0]||asset===ASSETS[1]){
        const html=await response.clone().text();
        if(!html.includes('data-shell-version="'+VERSION+'"'))throw Error('Versão da página incompatível.');
      }
      const assetName=url.pathname.slice(BASE.pathname.length);
      if(Object.hasOwn(APP_HASHES,assetName)){
        const bytes=await response.clone().arrayBuffer();
        const digest=await crypto.subtle.digest('SHA-256',bytes);
        const hash=Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');
        if(hash!==APP_HASHES[assetName])throw Error('Arquivo da versão incompatível: '+assetName);
      }
      return [asset,response];
    })).then(entries=>Promise.all(entries.map(([asset,response])=>cache.put(asset,response))));
  }catch(error){
    await caches.delete(CACHE);
    throw error;
  }
  const active=self.registration.active;
  // Old releases never listen for an update request. Release them from waiting mode.
  if(active&&!(await supportsUpdatePrompt(active)))await self.skipWaiting();
})()));

self.addEventListener('message',event=>{
  if(event.data?.type==='NUTRIR_VERSION')event.ports[0]?.postMessage({version:VERSION});
  if(event.data?.type==='NUTRIR_ACTIVATE')event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate',event=>event.waitUntil((async()=>{
  const keys=await caches.keys();
  await Promise.all(keys.filter(key=>key.startsWith(PREFIX)&&key!==CACHE).map(key=>caches.delete(key)));
  await self.clients.claim();
})()));

self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);url.search='';url.hash='';
  if(event.request.method!=='GET'||!ASSETS.includes(url.href))return;
  // Only public shell assets are cached. IndexedDB is owned by the app.
  event.respondWith(caches.open(CACHE).then(async cache=>(await cache.match(url.href))||fetch(event.request)));
});


(function(){
'use strict';
const $=id=>document.getElementById(id);
const enc=new TextEncoder(),dec=new TextDecoder(), stringify=JSON.stringify;
const uid=()=>Array.from(crypto.getRandomValues(new Uint8Array(15)),x=>x.toString(16).padStart(2,'0')).join('');
const pack=b=>{let s='',u=new Uint8Array(b);for(let i=0;i<u.length;i+=16000)s+=String.fromCharCode(...u.subarray(i,i+16000));return btoa(s)};
const unpack=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const code=s=>s.toUpperCase().replace(/[\s·-]/g,'');
const cleanDevice=t=>/^[a-z0-9-]{16,72}$/.test(t);
const dkey='fiesta:device:1';
let device;try{device=localStorage.getItem(dkey)||uid();localStorage.setItem(dkey,device)}catch{device=uid()}
async function keyOf(token){
 return crypto.subtle.importKey('raw',await crypto.subtle.digest('SHA-256',enc.encode('eden-caney/1/'+token)),{name:'AES-GCM'},false,['encrypt','decrypt'])
}
async function seal(key,aad,data){
 const iv=crypto.getRandomValues(new Uint8Array(12));
 return {i:pack(iv),d:pack(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(aad)},key,enc.encode(stringify(data))))}
}
async function open(key,aad,packet){
 return JSON.parse(dec.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:unpack(packet.i),additionalData:enc.encode(aad)},key,unpack(packet.d))))
}
const defaults={tequila:true,cuba:true,open:true,disabled:[]};
const channel=room=>'ecfiesta-'+room.toLowerCase()+'-dos';
const roleFor=v=>({pedir:'pedir',eden:'eden',caney:'caney',entregas:'entregas',inventario:'inventario',cristaleria:'inventario',compras:'compras',control:'admin',mesas:'admin',turno:'admin'})[v]||'public';
function publicData(view,drinks,rows){
 const store=new URLSearchParams(location.search).get('prueba')==='1'?'ec-31:lista:ejemplo':'ec-31:lista:v2';
 return {role:'compras',kind:'static',storeKey:store,async call(action,p={}){
   function apply(){
   const config={...defaults};
   const filter=new URLSearchParams(location.search).get('carta')||'';
   if(view==='menu'&&filter.length===drinks.length&&/^[01]+$/.test(filter))config.disabled=drinks.filter((d,i)=>filter[i]==='0').map(d=>d.id);
   if(action==='snapshot')return {mode:'carta',config,tables:[],orders:[]};
   const s=JSON.parse(localStorage.getItem(store)||'null')||Core.initial({config,stock:rows});
   const ret=Core.route(s,drinks,{role:'compras',view,device},action,p);
   if(Core.write(action)){s.rev++;localStorage.setItem(store,stringify(s))}
   return ret
   }
   return navigator.locks&&Core.write(action)?navigator.locks.request(store,apply):apply()
 }};
}
function practice(view,drinks,rows){
 const base='ec-31:prueba:v3';
 function handle(action,p){
  const s=JSON.parse(localStorage.getItem(base)||'null')||Core.initial({stock:rows,tables:[{id:'a',name:'Mesa A',bar:'eden',x:26,y:38},{id:'b',name:'Mesa B',bar:'caney',x:72,y:57}]});
  s.timing='test';
  const ret=Core.route(s,drinks,{role:roleFor(view)==='public'?'admin':roleFor(view),device,view},action,p);
  if(Core.write(action)){s.rev++;localStorage.setItem(base,stringify(s))}
  return ret
 }
 return {kind:'demo',storeKey:base,role:roleFor(view),async call(action,p={}){return navigator.locks? navigator.locks.request(base,()=>handle(action,p)):handle(action,p)},clear(){localStorage.removeItem(base)}};
}
function createPeer(id){
 const opts={debug:0,config:{iceServers:[{urls:'stun:stun.l.google.com:19302'}]}};
 return id?new Peer(id,opts):new Peer(opts)
}
async function host(profile,drinks,report,forceState=null){
 if(!profile||profile.version!==1||!profile.roles?.eden||!profile.roles?.pedir||!profile.stock||!profile.room)throw Error('Carga el archivo privado de coordinación de esta fiesta.');
 const room=profile.room, name=channel(room),storage='ec-central:1:'+room;
 const keys={};for(const [role,k] of Object.entries(profile.roles)){keys[role]=await keyOf(code(k))}
 const localKey=await keyOf(profile.secret), allowed=['pedir','eden','caney','entregas','inventario','compras'];
 const old=localStorage.getItem(storage);
 let s=forceState||(old?await open(localKey,storage,JSON.parse(old)):Core.initial({stock:profile.stock,config:profile.config||{}}));
 let peer,session=0,again,shutdown=false,connected=false,stop=false,chain=Promise.resolve(),connections=new Set(),roster=new Map();
 const signal=(v)=>report(v,{online:connected,links:connections.size});
 async function save(obj){localStorage.setItem(storage,stringify(await seal(localKey,storage,obj)))}
 if(!old||forceState)await save(s);
 function run(actor,action,params={}){
  if(shutdown)return Promise.reject(Error('Coordinación cerrada.'));
  if(stop&&Core.write(action))return Promise.reject(Error('Vuelve al equipo que abrió primero la central.'));
  const response=chain.then(async()=>{
   const write=Core.write(action),copy=write?JSON.parse(stringify(s)):s;
   const ret=Core.route(copy,drinks,actor,action,params);
   if(write){copy.rev++;copy.updated=Date.now();await save(copy);s=copy}
   return ret
  });
  chain=response.catch(()=>null);return response
 }
 function attach(conn){
  if(connections.size>90){conn.close();return}
  const role=conn.metadata?.role, version=conn.metadata?.version;
  if(!allowed.includes(role)||version!==1){try{conn.close()}catch{}return}
  const k=keys[role],resume=uid();let pending=0,busy=0,time=Date.now(),seen=new Set(),logged=false;
  const hello=setTimeout(()=>{if(!logged)conn.close()},14000);
  conn.on('open',()=>conn.send({challenge:resume}));
  conn.on('data',async packet=>{
    if(!packet||!packet.d||typeof packet.d!=='string'||packet.d.length>30000||pending>10)return;
    if(Date.now()-time>60000){time=Date.now();busy=0}
    if(++busy>180){conn.close();return}
    pending++;
    try{
     const req=await open(k,role+':req:'+resume,packet);
     if(!req||!cleanDevice(req.device)||!cleanDevice(req.id)||seen.has(req.id))return;
     seen.add(req.id);if(seen.size>256)seen.delete(seen.values().next().value);
     if(!logged){logged=true;clearTimeout(hello);connections.add(conn);roster.set(conn,{role,at:Date.now()});signal(connected?'ready':'reconnect')}
     const rr=roster.get(conn);if(rr)rr.at=Date.now();
     const actor={role,device:req.device,view:role},answer={id:req.id};
     try{answer.value=await run(actor,req.action,req.params)}catch(e){answer.error=e.message||'No se pudo confirmar.'}
     if(conn.open)conn.send(await seal(k,role+':res:'+resume,answer));
    }catch{if(!logged){try{conn.send({denied:true})}catch{}setTimeout(()=>conn.close(),550)}}finally{pending--}
  });
  function drop(){clearTimeout(hello);connections.delete(conn);roster.delete(conn);signal(connected?'ready':'reconnect')}
  conn.on('close',drop);conn.on('error',drop)
 }
 function retry(){
  if(shutdown||stop)return;
  clearTimeout(again);again=setTimeout(()=>{if(shutdown||stop)return;
    if(!peer||peer.destroyed)startLink();
    else if(peer.disconnected)try{peer.reconnect()}catch{retry()}
  },4000)
 }
 function startLink(){
  if(shutdown)return;
  signal('starting');const curr=++session;
  try{peer=createPeer(name)}catch{signal('failure');return}
  peer.on('open',()=>{if(curr!==session)return;connected=true;signal('ready')});
  peer.on('connection',attach);
  peer.on('disconnected',()=>{if(curr!==session||shutdown)return;connected=false;signal('reconnect');retry()});
  peer.on('error',e=>{
   if(curr!==session||shutdown)return;
   if(e.type==='unavailable-id'){connected=false;stop=true;signal('occupied');return}
   if(['network','socket-error','server-error','socket-closed'].includes(e.type)){connected=false;signal('reconnect');retry()}
  });
  peer.on('close',()=>{if(curr!==session||shutdown||stop)return;connected=false;signal('reconnect');retry()})
 }
 startLink();
 return {role:'admin',kind:'host',profile,call(action,p={}){return run({role:'admin',device,view:'control'},action,p)},view(name){return {role:roleFor(name),kind:'host',call:(a,p={})=>run({role:roleFor(name),view:name,device},a,p)}},status(){return {connected,stop,roster:[...roster.values()]}},async backup(){await chain;return {format:'bares-copia-1',room,cipher:await seal(localKey,storage,s)}},async close(){shutdown=true;clearTimeout(again);peer?.destroy();await chain}}
}
async function remote(view,token,report){
 const role=roleFor(view),normalized=code(token), key=await keyOf(normalized),room=normalized.slice(0,7);
 if(!/^[A-Z2-9]{21}$/.test(normalized))throw Error('Revisa los tres grupos de siete caracteres.');
 let peer, conn,challenge, pending=new Map(),stopped=false,connecting=null,denied=false;
 const gone='No hay conexión con coordinación. Comprueba que su pantalla esté abierta. No se confirmó ningún cambio nuevo.';
 function failed(message=gone){
   for(const [id,p] of pending){p.reject(Error(message));clearTimeout(p.timer)}
   pending.clear()
 }
 async function setup(){
  if(stopped)throw Error('Acceso cerrado.');
  if(denied)throw Error('El código no corresponde a esta función.');
  if(conn?.open&&challenge)return;
  if(connecting)return connecting;
  connecting=new Promise((ok,no)=>{
   report('starting');let done=false;
   const timer=setTimeout(()=>abort(),13000);
   function abort(message=gone){
    if(done)return;done=true;clearTimeout(timer);report('reconnect');no(Error(message));try{peer?.destroy()}catch{}
   }
   try{peer?.destroy();peer=createPeer()}catch{abort('Este navegador no admite la conexión entre tablets. Prueba con Chrome o Safari actualizado.');return}
   const p=peer;p.on('error',e=>{if(p!==peer)return;if(!done)abort();else if(!conn?.open)report('reconnect')});
   p.on('open',()=>{
     if(p!==peer||done)return;
     const c=conn=p.connect(channel(room),{reliable:true,metadata:{role,version:1}});
     c.on('data',async data=>{
       if(c!==conn||stopped)return;
       if(data?.challenge&&!done){clearTimeout(timer);challenge=data.challenge;done=true;ok();return}
       if(data?.denied){denied=true;failed('Código incorrecto para esta pantalla.');report('denied');c.close();return}
       try{
        const msg=await open(key,role+':res:'+challenge,data);const px=pending.get(msg.id);if(!px)return;
        pending.delete(msg.id);clearTimeout(px.timer);report('ready');msg.error?px.reject(Error(msg.error)):px.resolve(msg.value)
       }catch{failed('La respuesta no se pudo comprobar. Vuelve a conectar.');c.close()}
     });
     const close=()=>{if(c!==conn||stopped)return;challenge=null;if(!denied)report('reconnect');failed();abort()};
     c.on('close',close);c.on('error',close);
   })
  }).finally(()=>{connecting=null});
  return connecting
 }
 return {kind:'remote',role,async call(action,params={}){
   await setup();const id=uid(),theConn=conn,packet=await seal(key,role+':req:'+challenge,{id,device,action,params});
   return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{pending.delete(id);try{theConn.close()}catch{}report('reconnect');reject(Error('No se recibió confirmación. Al recuperar la conexión, revisa el pedido o reintenta sin cambiarlo.'))},12500);
    pending.set(id,{resolve,reject,timer});
    try{if(!theConn.open)throw Error(gone);theConn.send(packet)}catch{clearTimeout(timer);pending.delete(id);reject(Error(gone))}
   })
 },close(){stopped=true;failed();peer?.destroy()}}
}
async function restore(profile,saved){
 if(saved.room!==profile.room||saved.format!=='bares-copia-1')throw Error('La copia corresponde a otra sesión.');
 return open(await keyOf(profile.secret),'ec-central:1:'+profile.room,saved.cipher)
}
window.Bridge={roleFor,code,practice,host,remote,publicData,restore,defaults,device,seal,open,keyOf,uid};
})();

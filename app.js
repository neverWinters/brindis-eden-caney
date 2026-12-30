
(function(){
'use strict';
const $=id=>document.getElementById(id),main=$('main'),pop=$('ec-pop'),state=$('ec-state'),band=$('ec-band'),params=new URLSearchParams(location.search),demo=params.get('prueba')==='1',lan=!!window.LAN_MODE;
const {drinks,shop,fixtures}=window.CATALOG;
const labels={
 inicio:['Edén y Caney','Accesos de la fiesta'],
 lista:['Lista de compras','Marca lo que esté listo y copia los pendientes. Se guarda en este navegador.'],
 menu:['Carta de bebidas','Para invitados. Cócteles, vinos, licores y opciones sin alcohol.'],
 recetas:['Recetas y decoración','Medidas, cristalería y acabado de cada bebida.'],
 pedir:['Hacer un pedido','Apodo, mesa o zona y barra de preparación.'],
 eden:['Barra del Edén','Recibir pedidos, preparar y marcar como listos.'],
 caney:['Barra del Caney','Segunda cola de preparación, independiente del Edén.'],
 entregas:['Mesoneros','Recoger pedidos listos y confirmar la entrega.'],
 compras:['Compras del equipo','Comparte el avance y las entregas con el equipo de coordinación.'],
 inventario:['Inventario','Bebidas, reposición, equipos y conteo por zona.'],
 cristaleria:['Cristalería y vasos','Cristalería cubierta. Registrar el reparto por barra y depósito.'],
 control:['Coordinación','Conectar equipos, ver pedidos y administrar la carta.'],
 mesas:['Mesas y zonas','Ubicación, barra asignada y código QR de cada mesa.'],
 turno:['Plan de servicio','Montaje, cena, brindis y relevos hasta el cierre.']
};
const views=Object.keys(labels),requested=params.get('v')||'inicio',view=views.includes(requested)?requested:'inicio',role=Bridge.roleFor(view);
const groups=[['Para compartir',['lista','menu','recetas']],['Durante la fiesta',['pedir','eden','caney','entregas']],['Organización',['compras','inventario','cristaleria','control','mesas','turno']]];
let current,cleanup,wakeLock,toastTime,activeMode='',lastNote='',busStatus='starting';
const esc=s=>String(s??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const url=(n,opts={})=>{const link=new URL('./',location.href);if(n!=='inicio')link.searchParams.set('v',n);if(opts.demo??demo)link.searchParams.set('prueba','1');if(opts.table)link.hash=new URLSearchParams({mesa:opts.table,bar:opts.bar||''}).toString();if(!opts.table&&n==='pedir'&&view==='menu'){for(const k of ['mesa','bar'])if(params.has(k))link.searchParams.set(k,params.get(k))}return link.href};
const copyIcon='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75"><rect x="8" y="8" width="12" height="13" rx="2"/><path d="M15 5v-1a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1h1"/></svg>';
const copier=n=>`<button class="ec-copy" data-copy="${n}" type="button" title="Copiar enlace" aria-label="Copiar enlace de ${labels[n][0]}">${copyIcon}</button>`;
function toast(s){$('ec-toast').textContent=s;$('ec-toast').hidden=false;clearTimeout(toastTime);toastTime=setTimeout(()=>{$('ec-toast').hidden=true},4200)}
async function copy(s){
 try{await navigator.clipboard.writeText(s)}
 catch{const area=document.createElement('textarea');area.value=s;area.style.cssText='position:fixed;top:0;left:-200px;width:80px;height:50px;opacity:.1';(pop.open?pop:document.body).append(area);area.focus();area.select();area.setSelectionRange(0,s.length);const ok=document.execCommand('copy');area.remove();if(!ok)throw Error('Mantén pulsado el enlace para copiarlo.')}
}
const navItem=(n,mini=false)=>`<div class="${mini?'ec-nav':'ec-index'}"><a href="${esc(url(n))}" ${current?.kind==='host'?'target="_blank" rel="noopener"':''}><b>${labels[n][0]}</b><${mini?'small':'span'}>${labels[n][1]}</${mini?'small':'span'}></a>${copier(n)}</div>`;
function dialog(title,body){
 pop.className='ec-dialog';
 pop.innerHTML=`<div class="ec-between"><h2>${esc(title)}</h2><button class="ec-btn ec-outline ec-small" type="button" data-close>Cerrar</button></div><div class="ec-inner">${body}</div>`;
 if(!pop.open)pop.showModal();pop.scrollTop=0;pop.querySelector('[data-close]').onclick=()=>pop.close()
}
function linkModal(){
 dialog('Accesos',`<div class="ec-mini">El icono de copia guarda solo el enlace. Los códigos se entregan por separado.</div>${['inicio',...groups.flatMap(g=>g[1])].map(n=>navItem(n,true)).join('')}<div class="ec-foot"><a href="${url('inicio',{demo:!demo})}" target="_blank" rel="noopener">${demo?'Salir de la demostración':'Probar sin datos reales'}</a></div>`)
}
document.addEventListener('click',async ev=>{
 const b=ev.target.closest('button[data-copy]');if(!b)return;
 try{await copy(url(b.dataset.copy));b.innerHTML='✓';b.setAttribute('title','Copiado');setTimeout(()=>{b.innerHTML=copyIcon;b.setAttribute('title','Copiar enlace')},1600);if(!pop.open)toast('Enlace copiado.')}catch(e){alert(e.message)}
});
pop.addEventListener('click',e=>{if(e.target===pop&&e.clientX<pop.getBoundingClientRect().left)pop.close()});
$('routes').onclick=linkModal;$('routes').setAttribute('aria-label','Accesos de la fiesta');$('portada').href=url('inicio');
document.title=`${labels[view][0]} | ${view==='inicio'?'31 de diciembre':'Edén y Caney'}`;
function ribbon(text,html=false){band.hidden=!text;if(html)band.innerHTML=text;else band.textContent=text}
function label(text,good=false){state.textContent=text;state.dataset.kind=good?'good':''}
function modeLabel(){return activeMode==='servicio'?'Servicio':'Ensayo'}
function report(status,extra={}){
 busStatus=status;
 if(status==='ready'&&current?.kind==='host')ribbon('');
 const text={starting:'Conectando…',failure:'Conexión no disponible',denied:'Código incorrecto',reconnect:'Sin enlace con coordinación',occupied:'Ya hay una central encendida',ready:`${modeLabel()} · ${lan?'Red local':'Conectado'}`};
 if(extra.links!==undefined&&status==='ready')text.ready=`${modeLabel()} · ${extra.links} ${extra.links===1?'equipo':'equipos'}`;
 label(text[status]||status,status==='ready');
 if(status==='occupied')ribbon('Hay otra central en uso. No inicies dos coordinaciones. Vuelve al equipo que abrió el servicio.');
 if(['failure','reconnect'].includes(status)&&current?.kind==='host')ribbon('Se perdió la señal de conexión. Comprueba la red de cada tablet y conserva abierta esta página.')
}
function markMode(v){
 if(v?.mode)activeMode=v.mode;
 if(current?.kind==='demo')label('Demostración local');
 else if(current?.kind==='remote'||current?.kind==='lan')report('ready');
 else if(current?.kind==='host'&&current.status()?.connected)report('ready',{links:current.status().roster.length});
 if(!demo&&current?.kind!=='static'&&['pedir','eden','caney','entregas'].includes(view)){
  if(v.mode==='prueba')ribbon('Ensayo entre equipos. Estos pedidos quedan separados del servicio del 31.');
  else if(v.mode==='servicio')ribbon(v.config?.open?'':'La toma de pedidos está cerrada. Los pedidos existentes siguen visibles.');
 }
}
const demoBanner=()=>ribbon(`Demostración en este navegador. Usa datos ficticios. <a href="${url(view,{demo:false})}">Ir al acceso del evento</a>`,true);
async function awake(){
 if(!('wakeLock'in navigator)||document.visibilityState!=='visible'||wakeLock&&!wakeLock.released)return;
 try{wakeLock=await navigator.wakeLock.request('screen')}catch{}
}
function home(){
 const preview=demo?'Demostración':'31 de diciembre de 2026';
 main.innerHTML=`<div class="ec-page">
 <section class="ec-banner"><div><div class="ec-eyebrow">${preview}</div><h1>Edén y Caney</h1>
 <p>Dos barras para recibir el año.<br>De 10 p. m. a 7 a. m.</p>
 <div class="ec-row"><a class="ec-btn ec-gold" href="${url('menu')}">Ver la carta</a><a class="ec-btn ec-outline" href="${url('pedir')}">Pedir bebidas</a></div></div>
 <div class="ec-scene" aria-hidden="true"><img src="./ilustraciones/brisa.svg" alt=""><img src="./ilustraciones/toronja.svg" alt=""></div></section>
 ${demo?'<div class="ec-info">Envía una bebida de prueba y abre la barra elegida en otra pestaña del mismo navegador. La lista de prueba no afecta a los pedidos del evento.</div>':''}
 ${groups.map(([n,keys])=>`<section class="ec-section"><h2>${n}</h2><div class="ec-grid">${keys.map(v=>navItem(v)).join('')}</div></section>`).join('')}
 <div class="ec-card"><div class="ec-between"><div><h2>${demo?'Terminar la prueba':'Ensaya el servicio'}</h2><p>${demo?'Puedes borrar solo los pedidos y ajustes de este ejemplo.':'Prueba el recorrido con una mesa de ejemplo. Para usar varias tablets, abre primero Coordinación.'}</p></div>
 ${demo?'<button class="ec-btn ec-outline" id="clearDemo">Borrar ejemplo</button>':`<a class="ec-btn" href="${url('pedir',{demo:true})}">Probar en este equipo</a>`}</div></div>
 <div class="ec-foot"><span>Hora de Venezuela · Brindis a las 11:50 p. m.</span><span>${esc(CATALOG.version)}</span></div></div>`;
 if(demo)$('clearDemo').onclick=()=>{if(confirm('¿Borrar el ejemplo de este navegador?')){Bridge.practice(view,drinks,fixtures).clear();toast('Demostración restablecida.')}};
}
function jsonDownload(name,value){
 const link=document.createElement('a');link.href=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}));link.download=name;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),1500)
}
function makeApi(bus,v){
 let snapshot=null,cache=[],config={},prefix=bus.kind+':'+v;
 async function snap(){const value=await bus.call('snapshot');snapshot=value;markMode(value);return value}
 async function refresh(){const value=await bus.call('supplies');cache=value.data;Object.assign(config,value.config);markMode(value);return cache}
 async function save(id,patch,source=null){
  const row=cache.find(r=>r.id===id);const before=Object.fromEntries(Object.keys(patch).map(k=>[k,(source||row)?.[k]??null]));
  const previous=source||row;
  if(Object.hasOwn(patch,'listo'))for(const k of ['target','received','ordered','decision','eden','caney','deposito'])before[k]=previous?.[k]??null;
  else if(Object.keys(patch).some(k=>!['price','currency'].includes(k)))before.listo=previous?.listo??null;
  const updated=await bus.call('stock',{id,patch,before});
  if(row)Object.assign(row,updated);return updated
 }
 return {url,copy,toast,dialog,esc,drinks,scope:prefix,snapshot:snap,refresh,save,config,role:bus.role,kind:bus.kind,bus,get data(){return cache},send:order=>bus.call('order',{order,mode:snapshot?.mode}),update:patch=>bus.call('update',{...patch,mode:snapshot?.mode}),download:jsonDownload,
 showMap:order=>{dialog(`${order.table} · ${order.guest}`,`<p>Entrega del pedido ${order.num} de la barra ${order.bar==='eden'?'del Edén':'del Caney'}.</p>${window.layoutMap(snapshot?.tables||[],order.table,true)}`)}}
}
const cacheKey='ec-key-v1:'+role;
function storeToken(t){try{sessionStorage.setItem(cacheKey,JSON.stringify({t,until:Date.now()+12*3600e3}))}catch{}}
function getToken(){try{const r=JSON.parse(sessionStorage.getItem(cacheKey));return Date.now()<r.until?r.t:null}catch{return null}}
function quit(){
 if(current?.kind==='host'&&!confirm('¿Cerrar la central? Las tablets quedarán sin conexión hasta que la abras de nuevo.'))return;
 sessionStorage.removeItem(cacheKey);
 for(let i=sessionStorage.length-1;i>=0;i--){const k=sessionStorage.key(i);if(k?.startsWith('carta31-v3-'))sessionStorage.removeItem(k)}
 current?.close?.();current=null;location.assign(url('inicio'))
}
function describe(b){
 const isAdmin=role==='admin'&&!lan;
 if(isAdmin)return 'Selecciona la ficha privada en una sola computadora. Déjala enchufada y con esta pestaña abierta. Si ya la abriste, usa Mesas y QR o Plan de servicio dentro de Coordinación.';
 if(lan)return 'Escribe el código de tu función. Este equipo debe estar en la misma red que la central.';
 if(view==='compras')return 'Pide a coordinación el código de compras. Las marcas de esta lista se comparten con los equipos conectados a la misma central.';
 if(view==='pedir')return 'Pide el código de pedidos a tu mesonero. Después elige tus bebidas, indica tu mesa o zona y confirma la barra.';
 return 'Usa el código de esta función. Deja abierta la pantalla de coordinación en el equipo central.'
}
function gate(msg='',saved=''){
 if(demo)return;
 const admin=role==='admin'&&!lan;
 label(admin?'Equipo central':'Acceso del equipo');ribbon('');
 main.innerHTML=`<div class="ec-page"><section class="ec-access ec-card"><div class="ec-eyebrow">31 de diciembre · Edén y Caney</div><h1>${labels[view][0]}</h1>
 <p>${describe()}</p><div class="ec-error" id="gateError" ${msg?'':'hidden'} role="alert">${esc(msg)}</div>
 <form id="enter">${admin?`<label for="profile">Ficha privada de coordinación (.json)</label><input type="file" id="profile" accept=".json,application/json" required>
 <details><summary>Restaurar desde una copia de seguridad</summary><p class="ec-mini">Solo al cambiar de central. Cierra primero el otro equipo. Se sustituirán los datos de este navegador.</p><input type="file" id="restore" accept=".json,application/json"></details>`:`<label for="pass">Código de ${role==='pedir'?'pedidos':role==='inventario'?'inventario':role==='admin'?'coordinación':role==='eden'?'Edén':role==='caney'?'Caney':role}</label><input id="pass" type="password" placeholder="Tres grupos de siete caracteres" minlength="12" maxlength="32" value="${esc(saved)}" required autocomplete="off" spellcheck="false" autocorrect="off" autocapitalize="characters">`}
 <button type="submit" class="ec-btn" id="submitGate">${admin?'Abrir coordinación':'Conectar'}</button>
 </form><p class="ec-mini">${lan?'Usa solo la wifi privada de la celebración.':admin?'La ficha queda en el equipo. PeerJS facilita la conexión entre navegadores. La central guarda los registros en este navegador. Guarda una copia antes de cambiar de equipo.':'La comunicación requiere que la central esté disponible. El código queda en esta pestaña hasta que salgas o caduque.'}</p>
 <div class="ec-row"><a class="ec-btn ec-pale" href="${url(view,{demo:true})}">Ver demostración</a>${view==='compras'?`<a class="ec-btn ec-outline" href="${url('lista')}">Usar mi lista personal</a>`:`<a class="ec-btn ec-outline" href="${url('menu')}">Ver la carta</a>`}</div>
 </section></div>`;
 const form=$('enter');
 form.onsubmit=async ev=>{
  ev.preventDefault();if($('submitGate').disabled)return;
  $('submitGate').disabled=true;$('submitGate').textContent='Conectando…';$('gateError').hidden=true;
  try{
   if(admin){
    const selected=$('profile').files[0],backup=$('restore').files[0];if(!selected||selected.size>2000000)throw Error('Elige la ficha del evento.');
    let userProfile;
    try{userProfile=JSON.parse(await selected.text())}catch{throw Error('El archivo no es la ficha de coordinación.')}
    let restored=null;
    if(backup){if(!confirm('¿Restaurar esta copia y sustituir los datos guardados en este navegador?')){gate();return}
     restored=await Bridge.restore(userProfile,JSON.parse(await backup.text()))}
    current=await Bridge.host(userProfile,drinks,report,restored);
    $('portada').target='_blank';$('portada').rel='noopener';
   }else{await client($('pass').value)}
   await mount();
  }catch(e){current?.close?.();current=null;gate(e.message||'No se pudo conectar.')}
 }
}
async function client(key){
 current=lan?lanClient(key):await Bridge.remote(view,key,report);
 await current.call('snapshot');storeToken(key)
}
function lanClient(token){
 const role=Bridge.roleFor(view);
 return {kind:'lan',role,async call(action,p={}){
   const ac=new AbortController(),timer=setTimeout(()=>ac.abort(),7000);
   try{
    const r=await fetch('./api',{method:'POST',signal:ac.signal,headers:{'Content-Type':'application/json','X-Barra':'1'},body:JSON.stringify({token,device:Bridge.device,role,view,action,params:p}),cache:'no-store'});
    const result=await r.json();if(result.error)throw Error(result.error);return result.value
   }catch(e){if(e.name==='AbortError'||e.name==='TypeError'){report('reconnect');throw Error('No se pudo confirmar el cambio. Comprueba la red de la central.')}throw e}finally{clearTimeout(timer)}
 }}
}
async function mount(){
 cleanup?.();cleanup=null;main.replaceChildren();const api=makeApi(current,view);const interactive=!demo&&!['menu','lista','recetas'].includes(view);
 if(interactive){$('salir').hidden=false;$('salir').onclick=quit;awake();document.addEventListener('visibilitychange',awake)}
 if(['control','mesas','turno'].includes(view))cleanup=await window.mountCoord(main,view,api);
 else if(['lista','compras','cristaleria','inventario'].includes(view)){
   await api.refresh();cleanup=window.mountSupplies(main,view==='lista'?'compras':view,api);

 }else if(['menu','pedir','recetas'].includes(view))cleanup=window.mountCarta(main,view,api);
 else cleanup=window.mountBarra(main,view,api)
}
async function init(){
 if(demo)demoBanner();
 if(view==='inicio'){home();return}
 if(['menu','recetas','lista'].includes(view)){current=Bridge.publicData(view,drinks,shop);await mount();return}
 if(demo){current=Bridge.practice(view,drinks,fixtures);await mount();return}
 const last=getToken();if(last&&(lan||role!=='admin')){
   try{await client(last);await mount();return}catch(e){current?.close?.();current=null;gate(e.message,last);return}
 }
 gate()
}
init().catch(e=>{main.innerHTML=`<div class="ec-page"><div class="ec-error">${esc(e.message)}. Vuelve a abrir el enlace.</div></div>`});
window.addEventListener('pagehide',()=>{if(current?.kind==='host'){current.close();current=null}});
window.addEventListener('pageshow',e=>{if(e.persisted&&!demo&&role!=='public')location.reload()});
window.addEventListener('beforeunload',e=>{if(current?.kind==='host'){e.preventDefault();e.returnValue=''}});
if('serviceWorker' in navigator&&location.protocol==='https:'&&location.hostname!=='localhost'&&!lan)navigator.serviceWorker.register('./sw.js').catch(()=>null);
})();

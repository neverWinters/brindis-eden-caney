(function(){
'use strict';
window.mountSupplies=function(root,view,api){

const round=n=>Math.round(n*1e3)/1e3,valid=n=>Number.isFinite(n)&&n>=0,
num=n=>n.toLocaleString('es-VE',{maximumFractionDigits:3}),
sum=(rs,fn)=>round(rs.reduce((n,r)=>n+fn(r),0)),
esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]),
fold=s=>String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,''),
qty=(r,n)=>num(n)+' '+(n===1?({botellas:'botella',envases:'envase',latas:'lata','manojos grandes':'manojo grande'}[r.unit]||r.unit):r.unit),
areas=['eden','caney','deposito'],places=['Edén','Caney','Depósito'],
isGlass=r=>r.kind==='cristal'||r.category==='Cristalería y vasos',
stock=r=>r.kind==='stock',extra=r=>isGlass(r)||r.kind==='equipo',addition=r=>r.kind==='adicional',option=r=>addition(r)||r.kind==='opcional'&&!r.confirmada;
const formatExtra=(r,n)=>r.id==='mas-espumante'&&n%6===0&&n>0?qty(r,n)+' · '+num(n/6)+(n===6?' caja':' cajas'):qty(r,n)+' · '+num(n*(r.id==='mas-espumante'?0.75:2))+' L';
const tags={buy:'Comprar',check:'Por contar',decide:'Confirmar',transit:'Encargado',done:'Cubierto',skip:'No aplica',off:'Fuera de carta',diff:'Verificar',source:'Declarado',partial:'Parcial',rent:'Conseguir'};
const shop=view==='compras',glass=view==='cristaleria',inv=!shop&&!glass,config=api.config||{},
title=shop?'Lista de compras':glass?'Cristalería y vasos':'Inventario de barras';
let items=[],pending=false,dirty=false,dead=false,scope='all',query='',cat='all',active='',editor=null;
function intake(a){
 if(!Array.isArray(a))throw Error('No se pudo leer el inventario.');
 items=a.filter(r=>!(stock(r)&&(shop||api.role==='compras'))&&(!glass||isGlass(r))).map(r=>({...r}));
 if(inv)items.sort((a,b)=>Number(stock(b))-Number(stock(a)));
}
intake(api.data);
const item=id=>items.find(r=>r.id===id),notify=s=>{if(!dead)api.toast(s)};
function info(r){
 const counts=areas.map(k=>r[k]),n=counts.filter(valid).length,partial=n>0&&n<3,
 actual=n===3?sum(counts,x=>x):null,base=partial?null:actual??r.initial??null,
 allowed=!r.gate||config[r.gate]!==false,decision=option(r)?r.decision??'pendiente':'si',
 received=r.received??0,ordered=r.ordered??0,transit=round(Math.max(0,ordered-received)),
 need=base==null?null:round(Math.max(0,r.target-base-received)),
 left=need==null?null:round(Math.max(0,need-transit));
 let state;
 if(stock(r))state=actual!==null?(actual===r.initial?'done':'diff'):partial?'partial':'source';
 else if(r.confirmada)state='done';
 else if(!allowed)state='off';
 else if(decision==='no')state='skip';
 else if(need===0)state='done';
 else if(addition(r)&&transit>0&&left===0)state='transit';
 else if(decision!=='si')state='decide';
 else if(need===null)state=partial?'partial':'check';
 else if(left>0)state=extra(r)?'rent':'buy';
 else state='transit';
 const buy=['buy','rent'].includes(state),label=stock(r)&&state==='done'?'Conciliado':tags[state];
 let detail;
 if(r.confirmada)detail=actual!==null?'Reparto registrado · '+qty(r,actual):partial?'Confirmado · reparto parcial':'Cristalería confirmada';
 else if(addition(r))detail=state==='decide'?'Cantidad propuesta':state==='skip'?'Sin compra prevista':received?'Recibido · '+qty(r,received):transit?'Adicional en curso':'Adicional al inventario';
 else if(partial)detail=`${n} de 3 zonas contadas`;
 else if(stock(r)){
  const d=actual-r.initial;detail=actual===null?'Conteo físico pendiente':d===0?'Coincide con lo declarado':d<0?`${d===-1?'Falta':'Faltan'} ${qty(r,-d)} en el conteo`:`Hay ${qty(r,d)} de más`;
 }else if(['skip','off'].includes(state))detail='Sin compra prevista';
 else if(state==='decide')detail='Confirmar si se usará';
 else detail=base===null?'Falta contar existencias':`Disponible ${qty(r,round(base+received))}`;
 if(transit)detail+=` · Por recibir ${qty(r,transit)}`;
 return {state,label,buy,detail,actual,base,n,decision,received,ordered,transit,need,left};
}

let needsSync=false;
const local=api.kind==='static',demo=api.kind==='demo'||new URLSearchParams(location.search).get('prueba')==='1',remote=!demo&&!local;
const host=document.createElement('div');host.className='supplies su-'+view;root.replaceChildren(host);
const $=s=>host.querySelector(s),$$=s=>Array.from(host.querySelectorAll(s)),where=local&&!demo?'Guardado en este dispositivo':demo?'Prueba en este navegador':api.kind==='lan'?'Lista compartida por wifi':'Lista compartida con el equipo';
const done=r=>r.listo??['done','skip','off'].includes(info(r).state);
const automatic=r=>['done','skip','off'].includes(info(r).state);
const groupMap=[
 ['pedido','Pedido principal','bag','Comprar solo lo pendiente'],
 ['agua','Agua y hielo','drop','Verifica lo disponible antes de comprar'],
 ['opciones','Opciones de la carta','cocktail','Confirma si se van a servir'],
 ['adornos','Servilletas y decoración','leaf','Revisa los materiales disponibles'],
 ['frio','Frío y montaje','cold','Comprueba que todo funcione'],
 ['barra','Utensilios y servicio','tools','Revisa ambas barras'],
 ['limpieza','Limpieza','clean','Comprueba los dos puestos'],
 ['equipos','Equipos y conexión','tablet','Prueba las pantallas antes de abrir'],
 ['vasos','Cristalería y vasos','cup','Cristalería confirmada']
];
const names={'Agua y hielo':'agua','Opciones de la carta':'opciones','Identificación y decoración':'adornos','Frío y montaje':'frio','Preparación y servicio':'barra','Limpieza y operación':'limpieza','Pedidos y respaldo':'equipos','Cristalería y vasos':'vasos'};
const stockGroups=[...new Set(items.filter(stock).map(r=>r.category))].map((k,i)=>['stock'+i,k,'bottle','Inventario declarado']);
const orderGroups=[...stockGroups,...groupMap];
const category=r=>stock(r)?stockGroups.find(g=>g[1]===r.category)?.[0]||'stock0':names[r.category]||'pedido';
function orderedItems(){
 const result=items.slice().sort((a,b)=>Number(addition(b))-Number(addition(a)));
 return orderGroups.map(g=>({key:g[0],title:g[1],art:g[2],text:g[3],rows:result.filter(r=>category(r)===g[0])})).filter(x=>x.rows.length)
}
const shortNames={'mas-espumante':'Mionetto Prosecco','mas-refresco':'Coca-Cola','marcadores':'Distintivos sin alcohol','rotulos':'Etiquetas resistentes al agua','sin-alcohol':'Vasos sin alcohol de 350 ml','tequila':'Tequila','tajin':'Tajín','sidra':'Sidra de manzana 0,0 %','hielo-frio':'Hielo para enfriar envases','hielo-vasos':'Hielo para bebidas','vasos-exterior':'Vasos para exteriores','jarras-sin':'Jarras sin alcohol de 1 L','jarras-ron':'Jarras con tapa de 2,5 L','hielera-vasos':'Recipientes de hielo con tapa','coordinacion':'Equipo central y cargador'};
const label=r=>shortNames[r.id]||r.name;
const icoPaths={
 search:'<circle cx="10.4" cy="10.4" r="6.75"/><path d="m16 16 5 5"/>',
 more:'<g fill="currentColor" stroke="none"><circle cx="5" cy="12" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="19" cy="12" r="1.9"/></g>',
 close:'<path d="m6 6 12 12M6 18 18 6"/>',
 check:'<path d="m5 12 4.5 4.5L19 7"/>',
 info:'<circle cx="12" cy="12" r="9"/><path d="M12 16.4v-5.6M12 7.2v.3"/>',
 down:'<path d="m6 9 6 6 6-6"/>',
 filter:'<path d="M3 7h4m4 0h10M3 17h10m4 0h4"/><circle cx="9" cy="7" r="2.2"/><circle cx="15" cy="17" r="2.2"/>',
 copy:'<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M15 5V4a1 1 0 0 0-1-1H5a2 2 0 0 0-2 2v9a1 1 0 0 0 1 1h1"/>',
 share:'<rect x="4" y="9" width="16" height="12" rx="3"/><path d="M12 14V3m-4 4 4-4 4 4"/>',
 bag:'<path d="M5 7h14l1 14H4L5 7Z"/><path d="M8.5 10V6a3.5 3.5 0 0 1 7 0v4"/>',
 cup:'<path d="M8 3h8l1.2 7A5.3 5.3 0 0 1 12 16a5.3 5.3 0 0 1-5.2-6ZM12 16v5m-4 0h8M7.4 9h9.2"/>',
 drop:'<path d="M12 2C10 6 5 10 5 14a7 7 0 0 0 14 0c0-4-5-8-7-12ZM8.5 14a3.5 3.5 0 0 0 3.5 3.5"/>',
 cocktail:'<path d="M3 6h18L12 16ZM12 16v5m-4 0h8M7 10h10M18 2l-7 9"/>',
 leaf:'<path d="M3 21l12-12M6 18C1 9 9 5 21 3c-1 11-4 19-15 15Z"/>',
 cold:'<path d="M12 2v20M3 7l18 10M3 17 21 7M9 4l3 3 3-3M9 20l3-3 3 3M4 11l3-2-1-4m12 0-1 4 3 2M4 13l3 2-1 4m12 0-1-4 3-2"/>',
 tools:'<path d="M4 3h10l-1 4H5L4 3Zm1 4 1 14h6l1-14m6-4v13m2 2c0 4-4 4-4 0s4-4 4 0Z"/>',
 clean:'<path d="M9.5 6c0 5 1.5 7 6.5 7-5 0-6.5 2-6.5 8 0-6-2-8-7-8 5 0 7-2 7-7ZM18 2c0 3 1 4 4 4-3 0-4 1-4 4 0-3-1-4-4-4 3 0 4-1 4-4Z"/>',
 tablet:'<rect x="5" y="2" width="14" height="20" rx="3"/><path d="M11 19h2"/>',
 bottle:'<path d="M10 3h4v5c0 3 3 3 3 6v7H7v-7c0-3 3-3 3-6Zm0 3h4m-7 9h10"/>',
 team:'<circle cx="9" cy="8" r="3.5"/><path d="M3 20v-2a6 5 0 0 1 12 0v2m1-15a3 3 0 0 1 0 6m1 3c3 0 4 2 4 4v2"/>',
 refresh:'<path d="M20 10a8 8 0 1 0-2 8M20 4v6h-6"/>',
 print:'<path d="M7 8V3h10v5M7 18H3V8h18v10h-4M7 14h10v7H7Zm10-3h1"/>',
 up:'<path d="M12 20V4m-6 6 6-6 6 6"/>',
 back:'<path d="M5 9h10a5 5 0 0 1 0 10h-3M9 4 4 9l5 5"/>'
};
const icon=(k,size=21)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">${icoPaths[k]||''}</svg>`;
const garland=`<svg class="su-drawing" viewBox="0 0 160 102" fill="none" aria-hidden="true">
 <defs><linearGradient id="su-fizz" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#edb260"/><stop offset=".65" stop-color="#f4d9a3"/><stop offset="1" stop-color="#db9441"/></linearGradient></defs>
 <g stroke="#f4cea1" stroke-width="1.3" stroke-linecap="round">
 <path d="m77 4 1 9m-14-5 6 7M93 8l-6 7m-38 2H36m7-7v14m78 49h17m-8-8v16M96 89h8m-4-4v8m-81-42h11m-5.5-6v12"/><path opacity=".55" d="m40 14 6 6m0-6-6 6m83 48 13 11m0-11-13 11"/>
 </g>
 <g fill="#f7d79a"><circle cx="28" cy="78" r="1.6"/><circle cx="120" cy="13" r="1.8"/><circle cx="130" cy="49" r="1.3"/><circle cx="18" cy="30" r="1.1"/></g>
 <g transform="rotate(19 59 56)">
 <path d="M47 26h25c-1 32-5 38-12.5 38S48 58 47 26Z" fill="#ffffff" fill-opacity=".1" stroke="#ebf6e6" stroke-width="1.7"/>
 <path d="M49.5 38q10-4 20 0c-1 18-5 23-10 23s-9-6-10-23Z" fill="url(#su-fizz)"/>
 <path d="M60 64v22m-10 2q10-4 20 0H50ZM51 30l1 13" stroke="#eff9ef" stroke-width="1.65" stroke-linecap="round"/>
 <g fill="white"><circle cx="56" cy="41" r="1.3"/><circle cx="62" cy="47" r="1.2"/><circle cx="59" cy="54" r="1.2"/></g></g>
 <g transform="rotate(-22 96 54)">
 <path d="M84 25h25c-1 32-5 38-12.5 38S85 57 84 25Z" fill="#ffffff" fill-opacity=".1" stroke="#f5ffef" stroke-width="1.7"/>
 <path d="M86.6 37q11 5 19.8 0c-1.3 18-5 23-10 23s-8.6-6-9.8-23Z" fill="url(#su-fizz)"/>
 <path d="M96 63v22m-10 2q10-4 20 0H86ZM88 29l1 13" stroke="#eff9ef" stroke-width="1.65" stroke-linecap="round"/>
 <g fill="white"><circle cx="99" cy="43" r="1.1"/><circle cx="94" cy="48" r="1.45"/><circle cx="97" cy="54" r="1.2"/></g></g>
</svg>`;
let folded=new Set(),filter='all',sending=new Set(),syncing=false,stamp=0,pollTimer=null,timer=null,undo=null,sheetType='',lastOpener=null;
const countDone=rows=>rows.reduce((n,r)=>n+Number(done(r)),0);
const inProgress=()=>pending||sending.size;
const overview=()=>({total:items.length,ready:countDone(items),left:items.filter(r=>!done(r)).length});
const closeButton=`<button type="button" class="su-round" data-act="close" aria-label="Cerrar">${icon('close')}</button>`;
const modeLine=demo?`${icon('tablet',16)} Demostración en este navegador`:local?`${icon('tablet',16)} <span>Se guarda en este navegador</span><a href="${esc(api.url('compras'))}" aria-label="Abrir la lista compartida del equipo">${icon('team',17)} En equipo</a>`:`${icon('team',17)} <span>${where}</span>`;
const filtersList={all:'Todos los estados',buy:'Por comprar',check:'Por verificar',transit:'Por recibir',...(inv?{stock:'Bebidas en inventario',diff:'Diferencias de conteo',glass:'Cristalería'}:{})};
host.innerHTML=`
 <div class="su-wrap">
 <aside class="su-rail">
  <div class="su-top">
   <h1>${title}</h1>
   <div class="su-tools"><button type="button" class="su-round" data-act="search" aria-label="Buscar producto" aria-expanded="false">${icon('search')}</button><button type="button" class="su-round" data-act="more" aria-label="Más opciones">${icon('more',23)}</button></div>
  </div>
  <div class="su-sync">${modeLine}</div>
  <div class="su-progress" data-tally>
    ${garland}
    <p class="su-date">31 DIC · ${shop?'PREPARATIVOS':glass?'CRISTALERÍA':'INVENTARIO'}</p>
    <div class="su-total" aria-live="polite" aria-atomic="true"></div>
    <div class="su-track" role="progressbar" aria-label="Avance de la lista" aria-valuemin="0" aria-valuemax="${items.length}"><span></span></div>
    <div class="su-total-foot"></div>
  </div>
  <div class="su-data-brief"></div>
  <div class="su-helpline">Toca la fila para marcarla o ${icon('info',16)} para ver detalles.</div>
  <div class="su-footer">
   <button type="button" data-act="copy" class="su-primary">${icon('copy',19)}<span>${shop?'Copiar pendientes':'Copiar resumen'}</span></button>
   <button type="button" data-act="filter" aria-label="Filtrar la lista" class="su-secondary">${icon('filter',19)} <span>Filtrar</span></button>
  </div>
  <div class="su-side-links">
   <button type="button" data-act="advance">${icon('share',18)} Copiar avance</button>
   ${shop?`<button type="button" data-act="decor">${icon('leaf',18)} Decoración de los tragos</button>`:''}
   <button type="button" data-act="print">${icon('print',18)} Imprimir lista</button>
  </div>
 </aside>
 <div class="su-work">
  <div class="su-bar">
    <div class="su-find" hidden><label class="su-findfield">${icon('search')}<input type="search" autocomplete="off" placeholder="Buscar un producto" aria-label="Buscar producto"></label><button type="button" data-act="search" aria-label="Cerrar búsqueda" class="su-round">${icon('close')}</button></div>
    <nav class="su-tabs" aria-label="Ver por avance" data-tabs>${[['all','Todo'],['pending','Pendientes'],['done','Listos']].map(([v,t])=>`<button type="button" data-scope="${v}" aria-pressed="${v===scope}">${t} <span></span></button>`).join('')}</nav>
    <div class="su-active-filters" hidden></div>
    <div class="su-alert" data-status role="status" hidden></div>
  </div>
  <div data-list></div>
  <div class="su-end"><button type="button" class="su-link" data-act="top">${icon('up',17)} Volver al inicio</button></div>
 </div>
 </div>
 <div class="su-feedback" role="status" aria-live="polite" hidden></div>
 <dialog class="su-sheet" aria-labelledby="su-heading"></dialog>`;
const list=$('[data-list]'),status=$('[data-status]'),search=$('.su-find input'),sheet=$('.su-sheet'),feedback=$('.su-feedback');
const queryKey=r=>fold([r.name,r.category,r.unit,label(r),r.id==='mas-espumante'?'espumante prosecco cajas':'',r.id==='mas-refresco'?'refresco gaseosa coca cola':'',r.id==='yerbabuena'?'hierbabuena':''].join(' '));
const extraSummary=(r,n)=>r.id==='mas-espumante'&&n%6===0&&n>0?`${num(n/6)} ${n===6?'caja':'cajas'}`:qty(r,n);
function hint(r,c){
 if(stock(r))return c.detail;
 if(c.transit)return `Por recibir · ${qty(r,c.transit)}`;
 if(c.state==='skip'||c.state==='off')return c.label;
 if(c.received>0)return `Recibido · ${qty(r,c.received)}`+(c.buy?' · falta completar':'');
 if(r.confirmada)return c.actual!==null||c.n>0?c.detail:r.listo===false?'Revisar el reparto':'Confirmada';
 if(c.state==='partial')return c.detail;
 if(c.state==='done')return 'Cantidad cubierta';
 if(c.state==='rent')return 'Conseguir o alquilar';
 const special={
 'mas-espumante':r.target%6===0?'6 botellas de 750 ml por caja':'Botellas de 750 ml',
 'mas-refresco':`2 L cada una · ${num(2*r.target)} L en total`,
 'agua':'Meta · incluye agua para los tragos','hielo-vasos':'11 bolsas de 5 kg','hielo-frio':'Solo si las neveras no alcanzan',
 'tequila':'750 ml · si se sirve la Toronja','tajin':'60 g · para el borde del vaso','sidra':'750 ml · opcional para el brindis',
 'marcadores':'Para identificar los vasos sin alcohol','rotulos':'Incluir dos marcadores','tablet':'Con cargador, una por barra'
 };
 if(special[r.id])return special[r.id];
 return c.state==='buy'&&r.kind!=='pedido'?'Falta por comprar':c.state==='check'&&r.kind!=='equipo'?'Verificar existencias':''
}
function markup(r){
 const input=(key,name)=>`<label>${esc(name)}<input type="text" inputmode="${r.decimal||key==='price'?'decimal':'numeric'}" name="${key}" autocomplete="off" placeholder="Sin dato" maxlength="12" value="${valid(r[key])?esc(String(r[key]).replace('.',',')):''}"></label>`;
 const pick=(key,name,opts,d)=>`<label>${name}<select name="${key}">${Object.entries(opts).map(([v,label])=>`<option value="${v}" ${(r[key]||d)===v?'selected':''}>${label}</option>`).join('')}</select></label>`;
 const c=info(r);
 return `<form class="su-editor" novalidate><fieldset><legend>${stock(r)?'Inventario inicial':addition(r)?'Refuerzo adicional':r.kind==='pedido'?'Cantidad prevista':'Meta orientativa'} · ${esc(qty(r,r.target))}</legend>
 <p>${esc(r.note)}</p>
 ${addition(r)?input('target','Botellas adicionales') :''}
 ${option(r)&&c.state!=='off'?pick('decision',addition(r)?'¿Se confirma la cantidad? ':'¿Se necesita? ',{pendiente:'Por decidir',si:'Sí, incluir',no:'No hace falta'},'pendiente'):''}
 ${!addition(r)?`<div class="su-sub">Conteo inicial por zona · ${esc(r.unit)}</div>
 <p class="su-help">Registra lo que había antes de estas compras. Escribe 0 donde no hay existencias. Deja sin dato lo que no has contado.</p>
 <div class="su-fields">${areas.map((k,i)=>input(k,places[i])).join('')}</div>
 <button type="button" class="su-secondary" data-act="none">No hay en ninguna zona</button>`:''}
 ${!stock(r)&&!r.confirmada?`<div class="su-sub">Seguimiento · ${esc(r.unit)}</div>
 <p class="su-help">Anota las cantidades acumuladas. Estos botones solo actualizan el registro. Cuenta las entregas nuevas por separado del inventario inicial.</p>
 <div class="su-fields su-two">${input('ordered','Encargado')}${input('received','Recibido')}</div>
 <div class="su-quick"><button type="button" class="su-secondary" data-act="order">Marcar como encargado</button><button type="button" class="su-secondary" data-act="receive">Marcar recibido</button></div>
 <div class="su-fields su-two">${input('price','Precio unitario (opcional)')}${pick('currency','Moneda',{USD:'USD',Bs:'Bs'},'USD')}</div>`:''}
 <p class="su-review" role="status"></p>
 <div class="su-actions"><button class="su-primary" type="submit">Guardar</button><button type="button" data-act="cancel">Cancelar</button></div></fieldset></form>`;
}
function read(){
 const r=item(active),patch={};
 for(const [key,value] of new FormData(editor).entries()){
  const raw=value.trim().replace(',','.');
  let val=raw;
  if(!['currency','decision'].includes(key)){
   if(!raw)val=null;
   else{
    const decimal=key==='price'||r.decimal;
    if(!(decimal?/^\d+(\.\d{1,3})?$/:/^\d+$/).test(raw)||Number(raw)>1000000)throw Error(decimal?'Usa cantidades positivas o cero y hasta tres decimales.':'Introduce cantidades enteras positivas o cero.');
    val=Number(raw);
   }
  }
  const original=r[key]??(key==='currency'?'USD':key==='decision'?'pendiente':null);
  if(val!==original)patch[key]=val;
 }
 const next={...r,...patch};
 if(addition(r)&&!(next.target>=1&&next.target<=10000))throw Error('Indica una cantidad de botellas mayor que cero, hasta 10.000.');
 return {patch,next,c:info(next)}
}
function review(){
 const el=editor.querySelector('.su-review');
 try{
  const {patch,next:r,c}=read();dirty=Object.keys(patch).length>0;
  el.textContent=c.label+' · '+c.detail+(c.buy?' · Falta '+qty(r,c.left):'')+(c.buy&&valid(r.price)?` · ${r.currency||'USD'} ${num(round(r.price*c.left))}`:'');
  el.classList.remove('su-invalid');const order=editor.querySelector('[data-act=order]');
  if(order){order.disabled=!c.buy;editor.querySelector('[data-act=receive]').disabled=!c.transit;}
 }catch(e){dirty=true;el.classList.add('su-invalid');el.textContent=e.message}
}

const stages=r=>{
 const c=info(r);
 return {all:true,buy:!done(r)&&c.buy,check:!done(r)&&!c.buy&&!c.transit,transit:!done(r)&&c.transit>0,stock:stock(r),diff:c.state==='diff',glass:isGlass(r)}
};
const hasFilter=()=>cat!=='all'||filter!=='all'||!!query;
const match=(r,ignoreScope=false)=>(cat==='all'||category(r)===cat)&&stages(r)[filter]&&(!query||queryKey(r).includes(fold(query)))&&(ignoreScope||scope==='all'||done(r)===(scope==='done'));
const finishes=()=>items.flatMap(r=>r.finishes||[]).filter(f=>!f.gate||config[f.gate]!==false);
const plan=r=>r.plan&&!shop?`<div class="su-proposal"><b>Reparto sugerido</b> ${places.map((name,i)=>name+' '+num(r.plan[i])).join(' · ')}${r.brindis?' · '+num(r.brindis)+' para el brindis en depósito':''}</div>`:'';
function numberText(r,c){
 const n=c.buy?c.left:r.target;
 if(r.id==='yerbabuena')return num(n)+(n===1?' manojo':' manojos');
 return addition(r)?extraSummary(r,n):qty(r,n);
}
function receiptTotals(r){
 if(!inv||!addition(r))return '';
 const base=item(r.baseId),c=info(r);
 if(!base||!stock(base)||!valid(base.initial)||c.state==='skip'&&!c.received)return '';
 return num(base.initial)+' iniciales + '+num(c.received)+' recibidas = '+qty(r,round(base.initial+c.received));
}
function card(r){
 const c=info(r),on=done(r),busy=sending.has(r.id),id=esc(r.id),name=esc(label(r));
 const small=busy?'Guardando…':r.listo===true?'Listo':r.listo===false&&automatic(r)?'Volver a revisar':c.state==='transit'?'Encargado · '+qty(r,c.transit)+' por recibir':r.id==='yerbabuena'&&!c.received&&!c.transit?'Manojos grandes':hint(r,c);
 const amount=numberText(r,c),breakdown=receiptTotals(r);
 const caption=c.buy&&c.left!==r.target?'Por comprar':stock(r)?'Declarado':r.confirmada?'Meta':(!on&&c.buy&&category(r)!=='pedido')?'Comprar':'';
 return `<div class="su-row${on?' su-isdone':''}" data-row="${id}" data-state="${c.state}" ${busy?'aria-busy="true"':''}>
  <label class="su-check"><input type="checkbox" data-mark="${id}" aria-label="${name} · ${esc(amount)}" ${on?'checked':''} ${busy?'disabled':''}>
   <span class="su-tick">${icon('check',19)}</span>
   <span class="su-name"><strong>${name}</strong>${small?`<small>${esc(small)}</small>`:''}${breakdown?`<small class="su-received">${esc(breakdown)}</small>`:''}</span>
   <span class="su-amount"><b>${esc(amount)}</b>${caption?`<small>${caption}</small>`:''}</span>
  </label>
  <button type="button" class="su-round su-detail" data-edit="${id}" aria-label="Detalles de ${name}" aria-haspopup="dialog">${icon('info',21)}</button>
 </div>`
}
function totals(){
 const {ready,left,total}=overview(),pct=total?Math.round(100*ready/total):0;
 const progress=$('.su-track');
 progress.setAttribute('aria-valuenow',ready);progress.setAttribute('aria-valuetext',ready+' de '+total+' listos');
 progress.firstElementChild.style.width=pct+'%';
 const totalLine=`<b>${ready}</b> de ${total} listos`;
 if($('.su-total').innerHTML!==totalLine)$('.su-total').innerHTML=totalLine;
 const buying=items.filter(r=>stages(r).buy),checking=items.filter(r=>stages(r).check),receiving=items.filter(r=>stages(r).transit);
 const foot=left===0?'Todo listo':shop?`${buying.length} por comprar${receiving.length?' · '+receiving.length+' por recibir':''} · ${checking.length} por verificar`:`${left} ${left===1?'pendiente':'pendientes'}`;
 $('.su-total-foot').innerHTML=`<span>${foot}</span><b>${pct} %</b>`;
 const brief=$('.su-data-brief');
 const rs=items.filter(stock),sumQ=fn=>num(sum(rs,fn));
 const priced=buying.filter(r=>valid(r.price));
 const money=['USD','Bs'].flatMap(u=>{
   const lines=priced.filter(r=>(r.currency||'USD')===u);
   return lines.length?[u+' '+sum(lines,r=>r.price*info(r).left).toLocaleString('es-VE',{minimumFractionDigits:2,maximumFractionDigits:2})]:[];
 });
 brief.innerHTML=inv&&rs.length?`<strong>${sumQ(r=>r.initial)} envases declarados</strong><p>${rs.filter(r=>info(r).actual!==null).length} de ${rs.length} referencias contadas.</p>${rs.every(r=>r.plan)?`<p>Reparto sugerido</p><div class="su-plans">${['Edén','Caney','Brindis','Reserva'].map((n,i)=>`<span>${n} <b>${sumQ(r=>i<2?r.plan[i]:i===2?r.brindis||0:r.plan[2]-(r.brindis||0))}</b></span>`).join('')}</div>`:''}`:glass?`<strong>Cristalería confirmada</strong><p>Reparto registrado para ${items.filter(r=>info(r).actual!==null).length} de ${items.length} referencias. Las metas son orientativas.</p>`:priced.length?`<strong>${money.join(' + ')}</strong><p>${priced.length} de ${buying.length} pendientes de compra con precio.</p>`:'';
 brief.hidden=!brief.innerHTML;
 const filtered=items.filter(r=>match(r,true)),count=countDone(filtered);
 const tabs={all:filtered.length,pending:filtered.length-count,done:count};
 for(const b of $$('[data-scope]')){
  b.setAttribute('aria-pressed',b.dataset.scope===scope);
  b.querySelector('span').textContent=tabs[b.dataset.scope]
 }
 const bar=$('.su-active-filters'),sel=orderGroups.find(g=>g[0]===cat);
 bar.hidden=filter==='all'&&!sel;
 if(!bar.hidden)bar.innerHTML=`<span>${esc([filter!=='all'?filtersList[filter]:'',sel?.[1]].filter(Boolean).join(' · '))}</span><button type="button" data-act="clearfilter" aria-label="Quitar filtros">Quitar ${icon('close',16)}</button>`;
 $('[data-act=filter]').classList.toggle('su-hasfilter',!bar.hidden);
}
function draw(){
 if(dead)return;
 const before=document.activeElement,focused=before?.dataset?.mark||before?.dataset?.edit,fold=before?.dataset?.fold;
 const position=focused?Array.from(list.querySelectorAll('[data-mark]')).indexOf(before):-1;
 totals();
 const groups=orderedItems().map(g=>({...g,visible:g.rows.filter(r=>match(r))})).filter(g=>g.visible.length);
 list.innerHTML=groups.map(g=>{
  const complete=countDone(g.rows),closed=folded.has(g.key),all=complete===g.rows.length;
  return `<section class="su-section" data-group="${g.key}">
    <h2><button type="button" data-fold="${g.key}" aria-expanded="${!closed}" aria-controls="su-panel-${g.key}">
     <span class="su-symbol">${icon(g.art,21)}</span><span class="su-label">${esc(g.title)}${g.key==='pedido'||scope==='done'?'':`<small>${esc(g.text)}</small>`}</span>
     <span class="su-count${all?' complete':''}" aria-label="${complete} de ${g.rows.length} listos">${complete}/${g.rows.length}</span>${icon('down',18)}
    </button></h2>
    <div class="su-rows" id="su-panel-${g.key}" ${closed?'hidden':''}>${g.visible.map(card).join('')}</div>
   </section>`
 }).join('');
 if(shop&&groups.length&&scope!=='done'&&!hasFilter()&&groups[0].key==='pedido'&&items.some(r=>stages(r).buy)){
  list.querySelector('[data-group="pedido"] .su-rows').insertAdjacentHTML('beforeend',`<button type="button" data-act="buyonly" class="su-copybuy">${icon('copy',17)}Copiar solo las compras</button>`)
 }
 if(!groups.length){
  const message=hasFilter()?'No hay coincidencias':scope==='done'?'Aún no hay productos listos':'¡Todo listo!';
  list.innerHTML=`<div class="su-empty">${icon(hasFilter()?'search':'check',28)}<h2>${message}</h2><button type="button" class="su-secondary" data-act="reset">Ver toda la lista</button></div>`;
 }
 if(focused||fold){
  let next=fold?$$('[data-fold]').find(el=>el.dataset.fold===fold):$$(before.dataset.mark?'[data-mark]':'[data-edit]').find(b=>(b.dataset.mark||b.dataset.edit)===focused);
  if(!next&&position!==-1){const rows=$$('.su-rows:not([hidden]) [data-mark]');next=rows[Math.min(position,rows.length-1)]}
  if(next&&!next.disabled)next.focus({preventScroll:true})
 }
}
function summary(mode){
 const rs=shop?items.filter(r=>!done(r)):items.filter(r=>match(r)),lines=[(shop?(mode==='buyonly'?'COMPRAS PENDIENTES':'PENDIENTES DE BARRAS'):title.toUpperCase())+' · 31 DIC'];
 const block=(title,rows,fn)=>{if(rows.length)lines.push('',title,...rows.map(r=>'• '+fn(r,info(r))))};
 if(mode==='advance'){
  const {ready,total,left}=overview();
  return ['AVANCE · '+title.toUpperCase()+' · 31 DIC',ready+' de '+total+' listos · '+left+' pendientes','',...orderedItems().map(g=>'• '+g.title+' — '+countDone(g.rows)+' de '+g.rows.length+' listos')].join('\n')
 }
 if(shop){
  const buys=rs.filter(r=>info(r).buy);
  block('AGREGAR AL PEDIDO',buys.filter(addition),(r,c)=>r.name+' — '+formatExtra(r,c.left));
  block('COMPRAR',buys.filter(r=>!extra(r)&&!addition(r)),(r,c)=>r.name+' — '+qty(r,c.left));
  block('CONSEGUIR O ALQUILAR',buys.filter(extra),(r,c)=>r.name+' — '+qty(r,c.left));
  if(!buys.length)lines.push('',rs.length?'Sin compras pendientes confirmadas.':'Todo listo.');
  if(mode!=='buyonly'){
   block('POR RECIBIR · ya encargado',rs.filter(r=>info(r).transit>0),(r,c)=>r.name+' — '+qty(r,c.transit));
   block('CONFIRMAR ANTES DE COMPRAR',rs.filter(r=>info(r).state==='decide'),r=>r.name+' — '+qty(r,r.target)+'. '+r.note);
   const checks=rs.filter(r=>stages(r).check&&info(r).state!=='decide');
   block('VERIFICAR EXISTENCIAS · comprar solo la diferencia',checks.filter(r=>!extra(r)),r=>r.name+' — '+(r.id==='agua'?r.note:'meta de '+qty(r,r.target)+'. '+r.note));
   block('REVISAR EQUIPOS Y MATERIAL · metas',checks.filter(extra),r=>r.name+' — '+qty(r,r.target));
  }
 }else{
  for(const g of orderedItems())block(g.title.toUpperCase(),g.rows.filter(r=>rs.includes(r)),(r,c)=>`${done(r)?'✓ ':''}${r.name} — ${stock(r)?'declarado':addition(r)?'adicional':'meta'} ${qty(r,r.target)}. ${c.detail}${receiptTotals(r)?'. '+receiptTotals(r):''}${c.buy&&!done(r)?'. Falta '+qty(r,c.left):''}${c.n?'. '+places.map((name,i)=>name+' '+(valid(r[areas[i]])?num(r[areas[i]]):'—')).join(', '):''}`)
 }
 return lines.join('\n').replace(/unid\.\./g,'unid.');
}

function dismiss(){clearTimeout(timer);feedback.hidden=true;undo=null}
function say(msg,prev=null){
 if(dead)return;
 dismiss();undo=prev;
 feedback.innerHTML=`${icon('check',18)}<span>${esc(msg)}</span>${prev?'<button type="button" data-act="undo">Deshacer</button>':''}`;
 feedback.hidden=false;timer=setTimeout(dismiss,prev?6500:3600);
}
function problem(e){
 if(dead)return;
 dismiss();
 const msg=e?.message||'No se pudo guardar. Revisa la conexión e inténtalo otra vez.';
 if(editor){
  const area=editor.querySelector('.su-review');area.textContent=msg;area.classList.add('su-invalid');
  area.scrollIntoView({block:'nearest'})
 }else{
  status.hidden=false;
  status.innerHTML=`<span>${esc(msg)}</span><button type="button" data-act="refresh">Actualizar</button>`;
 }
}
function openSheet(name,title,content,opener){
 if(!sheet.open)lastOpener=opener;
 sheetType=name;dismiss();
 sheet.innerHTML=`<div class="su-sheet-top"><h2 id="su-heading">${esc(title)}</h2>${closeButton}</div><div class="su-sheet-inner">${content}</div>`;
 if(!sheet.open)sheet.showModal();
 sheet.scrollTop=0;
}
function closeSheet(force=false){
 if(!sheet.open)return;
 if(!force&&(pending||dirty&&!confirm('¿Descartar los cambios sin guardar?')))return;
 const back=lastOpener;
 editor=null;active='';dirty=false;sheetType='';lastOpener=null;
 sheet.close();sheet.replaceChildren();
 if(back?.isConnected)back.focus({preventScroll:true});
 if(needsSync&&!inProgress())refresh()
}
function detail(r,b){
 const desc=stock(r)?'Compara el conteo físico con el inventario declarado.':r.confirmada?'La cantidad es orientativa. Puedes registrar el reparto por zona.':'La casilla indica que está listo. Las cantidades se registran aquí.';
 const note=typeof r.listo==='boolean'?`<div class="su-message">${r.listo?'Marcado como listo':'Marcado como pendiente'}. Al cambiar cantidades se recalcula la marca.</div>`:'';
 const warning=r.reminder?`<p class="su-message">${esc(r.reminder)}</p>`:'';
 openSheet('edit',r.name,`<p class="su-description">${desc}</p>${note}${plan(r)}${receiptTotals(r)?`<p class="su-proposal">${esc(receiptTotals(r))}</p>`:''}${warning}${markup(r)}`,b);
 active=r.id;editor=sheet.querySelector('form');review();
}
function filters(b){
 const options=(obj,value)=>Object.entries(obj).map(([id,name])=>`<option value="${esc(id)}" ${id===value?'selected':''}>${esc(name)}</option>`).join('');
 openSheet('filters','Filtrar la lista',`<form class="su-filterform"><label>Estado<select name="filter">${options(filtersList,filter)}</select></label><label>Grupo<select name="cat">${options({all:'Todos los grupos',...Object.fromEntries(orderedItems().map(g=>[g.key,g.title]))},cat)}</select></label><div class="su-actions"><button type="submit" class="su-primary">Aplicar</button><button type="button" class="su-secondary" data-act="reset">Ver todo</button></div></form>`,b)
}
function more(b){
 const choices=[...(shop?[['buyonly','bag','Copiar solo las compras']]:[]),['advance','share','Copiar avance'],...(shop?[['decor','leaf','Decoración de los tragos']]:[]),['foldall','down',folded.size?'Desplegar grupos':'Plegar grupos'],['refresh','refresh','Actualizar lista'],['print','print','Imprimir lista']];
 openSheet('more','Más opciones',`<div class="su-choices">${choices.map(([k,i,t])=>`<button type="button" data-act="${k}">${icon(i,20)}${t}</button>`).join('')}</div>
 <p class="su-message">${local&&!demo?'Las marcas se guardan en este navegador. Si varias personas van a marcar, usen desde el inicio la lista en equipo con su código y la central abierta. Cada lista guarda su propio avance.':demo?'Los cambios de prueba se guardan aparte en este navegador.':'Los cambios se guardan en la central. Mantén el equipo conectado.'}</p>
 <p class="su-description">Puedes tocar una fila para marcar o desmarcar. Abre el botón de información para registrar las cantidades.${shop?' La copia de pendientes incluye todos los grupos, aunque hayas filtrado la pantalla.':''}</p>`,b)
}
function garnish(){
 return `<dl class="su-garnish">${finishes().map(f=>`<div><dt>${esc(f.name)}</dt><dd>${esc(f.detail)}</dd></div>`).join('')}</dl>`;
}
function printAll(){
 const prev={cat,filter,scope,query,folded};
 cat=scope=filter='all';query='';folded=new Set();draw();
 const print=document.createElement('div');print.className='su-extra-print';if(shop)print.innerHTML='<h2>Decoración de los tragos</h2>'+garnish();list.append(print);
 try{window.print()}finally{({cat,filter,scope,query,folded}=prev);draw()}
}
function startTop(){
 if(host.getBoundingClientRect().top<-10)host.scrollIntoView({block:'start',behavior:'instant'});
}
function clearFilters(){filter=cat='all';scope='all';folded.clear()}
async function refresh(manual=false,keepError=false){
 if(dead||inProgress()||syncing||sheet.open||document.hidden&&!manual)return;
 const version=stamp,before=JSON.stringify([items,config]);
 syncing=true;needsSync=false;
 try{
  const result=await api.refresh();
  if(dead||version!==stamp||inProgress()||sheet.open)return;
  intake(result);
  if(manual||before!==JSON.stringify([items,config]))draw();
  if(!keepError&&(manual||status.dataset.network==='1')){status.hidden=true;delete status.dataset.network}
  if(manual)say('Lista actualizada')
 }catch(e){if(!dead&&version===stamp){status.dataset.network='1';problem(e)}}finally{syncing=false;if(needsSync&&!inProgress()&&!sheet.open&&!dead)refresh()}
}
async function mark(r,next,restore=false){
 if(!r||sending.has(r.id)||pending)return;
 const previous=r.listo??null,after=restore?next:next===automatic(r)?null:next;
 const control=$$('[data-mark]').find(b=>b.dataset.mark===r.id);
 const row=control?.closest('[data-row]');
 const withFocus=control===document.activeElement;
 sending.add(r.id);stamp++;status.hidden=true;dismiss();
 if(control){control.checked=after??automatic(r);control.disabled=true;row.setAttribute('aria-busy','true');row.querySelector('.su-name small')?.remove();row.querySelector('.su-name').insertAdjacentHTML('beforeend','<small>Guardando…</small>')}
 let failed=false;
 try{
   const response=await api.save(r.id,{listo:after},r);
   if(dead)return;
   Object.assign(r,response);
   say(restore?'Cambio deshecho':(done(r)?'Listo · ':'Pendiente · ')+label(r),restore?null:{id:r.id,previous,after});
 }catch(e){failed=true;problem(e)}
 finally{
   sending.delete(r.id);stamp++;
   if(!dead){
    if(control?.isConnected&&withFocus&&document.activeElement===document.body){control.disabled=false;control.focus({preventScroll:true})}
    draw();
    if(!inProgress()&&(failed||remote||needsSync))refresh(false,failed)
   }
 }
}
async function save(e){
 e.preventDefault();
 if(e.target.matches('.su-filterform')){
  const values=new FormData(e.target);
  filter=values.get('filter');cat=values.get('cat');scope='all';folded.clear();closeSheet();draw();startTop();return
 }
 if(e.target!==editor||pending)return;
 try{
  const {patch}=read();
  if(!Object.keys(patch).length){closeSheet(true);return}
  const r=item(active);pending=true;stamp++;editor.querySelector('fieldset').disabled=true;
  const updated=await api.save(active,patch,r);if(dead)return;
  Object.assign(r,updated);status.hidden=true;closeSheet(true);draw();say('Guardado · '+label(r))
 }catch(e){problem(e)}
 finally{pending=false;stamp++;if(editor)editor.querySelector('fieldset').disabled=false;else if(needsSync||remote)refresh()}
}
async function copyList(mode,b){
 const content=summary(mode);
 try{
  await api.copy(content);
  say(mode==='advance'?'Avance copiado':mode==='buyonly'?'Compras copiadas para WhatsApp':shop?'Pendientes copiados para WhatsApp':'Resumen copiado')
 }catch{
  openSheet('text','Copiar el texto',`<p>Selecciona el texto y elige Copiar.</p><textarea aria-label="Texto para copiar" readonly rows="13">${esc(content)}</textarea>`,b);
  const area=sheet.querySelector('textarea');area.focus();area.select()
 }
}
async function click(e){
 const b=e.target.closest('button');
 if(!b||b.disabled)return;
 const {act,scope:tab,fold,edit}=b.dataset;
 try{
  if(act==='cancel'||act==='close'){closeSheet(act==='cancel');return}
  if(act==='undo'&&undo){
   const {id,previous,after}=undo,r=item(id);
   if((r?.listo??null)!==after){dismiss();problem(Error('La marca ya cambió. Revisa la fila antes de continuar.'));return}
   return await mark(r,previous,true)
  }
  if(['none','order','receive'].includes(act)&&editor){
   if(act==='none')areas.forEach(k=>editor.elements[k].value='0');
   else{const {c}=read();if(act==='order'&&c.buy)editor.elements.ordered.value=String(round(c.ordered+c.left));else if(act==='receive'&&c.transit)editor.elements.received.value=String(c.ordered)}
   review();return
  }
  if(edit){if(inProgress()){notify('Terminando de guardar.');return}detail(item(edit),b);return}
  if(tab){scope=tab;if(tab==='done'&&['buy','check','transit'].includes(filter))filter='all';folded.clear();draw();startTop();return}
  if(fold){
   if(folded.has(fold))folded.delete(fold);else folded.add(fold);
   b.setAttribute('aria-expanded',!folded.has(fold));b.closest('section').querySelector('.su-rows').hidden=folded.has(fold);return
  }
  if(act==='search'){
    const bar=$('.su-find'),show=bar.hidden;
    bar.hidden=!show;$('.su-top [data-act=search]').setAttribute('aria-expanded',show);
    if(show){startTop();search.focus({preventScroll:true})}else{query=search.value='';draw();$('.su-top [data-act=search]').focus({preventScroll:true})}return
  }
  if(act==='more')return more(b);
  if(act==='filter')return filters(b);
  if(act==='decor')return openSheet('decor','Decoración de los tragos',garnish()+`<p class="su-message">Apartar dos botellas de ron blanco del inventario, una por barra.</p>`,b);
  if(act==='reset'||act==='clearfilter'){clearFilters();if(act==='reset'){query=search.value=''}closeSheet();draw();startTop();return}
  if(act==='top'){window.scrollTo({top:0,behavior:'instant'});return}
  if(sheetType==='more')closeSheet();
  if(act==='foldall'){folded=folded.size?new Set():new Set(orderedItems().map(g=>g.key));draw();startTop();return}
  if(inProgress()){notify('Terminando de guardar.');return}
  if(['copy','advance','buyonly'].includes(act))return await copyList(act,b);
  if(act==='refresh')return await refresh(true);
  if(act==='print')printAll()
 }catch(e){problem(e)}
}
function change(e){
 const b=e.target;
 if(b.dataset.mark){
  if(e.type==='change')mark(item(b.dataset.mark),b.checked);
  return
 }
 if(editor&&editor.contains(b)){review();return}
 if(b===search){query=search.value.trim();folded.clear();draw();startTop()}
}
function leave(e){if(dirty||inProgress()){e.preventDefault();e.returnValue=''}}
const syncStorage=e=>{if(e.key===api.bus?.storeKey||e.key===null){needsSync=true;refresh()}};
const resume=()=>{if(!document.hidden)refresh()};
sheet.addEventListener('cancel',e=>{e.preventDefault();closeSheet()});
sheet.addEventListener('click',e=>{if(e.target===sheet&&e.target.getBoundingClientRect){const box=sheet.getBoundingClientRect();if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)closeSheet()}});
host.addEventListener('click',click);host.addEventListener('submit',save);host.addEventListener('input',change);host.addEventListener('change',change);
window.addEventListener('beforeunload',leave);window.addEventListener('storage',syncStorage);
document.addEventListener('visibilitychange',resume);window.addEventListener('pageshow',resume);
draw();
if(remote)pollTimer=setInterval(()=>refresh(),4000);
return function(){
 dead=true;clearInterval(pollTimer);dismiss();
 window.removeEventListener('beforeunload',leave);window.removeEventListener('storage',syncStorage);
 document.removeEventListener('visibilitychange',resume);window.removeEventListener('pageshow',resume);
 if(sheet.open)sheet.close();if(root.contains(host))host.remove()
};
};
})();

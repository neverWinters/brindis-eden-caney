(function(){
'use strict';
const escape = s => String(s??'').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const badge = d => d.alcohol ? '<span class="ca-kind">Con alcohol</span>' : '<span class="ca-kind ca-zero">Sin alcohol</span>';
const barName = b=>b==='eden'?'Edén':b==='caney'?'Caney':'Por confirmar';
const number = o=>String(o.num??'').padStart(3,'0');
const status = {nuevo:'Recibido',preparando:'En preparación',listo:'Listo en barra',camino:'En camino',entregado:'Entregado',cancelado:'Cancelado'};
const help = {nuevo:'La barra ya tiene el pedido.',preparando:'Están preparando tus bebidas.',listo:'Las bebidas están listas para el retiro.',camino:'El mesonero salió con las bebidas.',entregado:'¡Salud! Ya puedes hacer otro pedido.',cancelado:'Consulta con el mesonero antes de volver a pedir.'};
const artIDs = ['brisa','toronja','cuba','brisa-cero'];
const norm = s=>String(s??'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim();
const total = cart=>Object.values(cart).reduce((a,b)=>a+b,0);
const svg = path=>`<svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`;
const icons={
 search:svg('<circle cx="10" cy="10" r="7"/><path d="M15 15l6 6"/>'),
 print:svg('<path d="M6 8V3h12v5M6 17H3V8h18v9h-3M6 14h12v7H6zM17 11h1"/>'),
 list:svg('<path d="M6 5h12v16l-3-2-3 2-3-2-3 2zM9 9h6M9 13h5"/>'),
 plus:svg('<path d="M12 5v14M5 12h14"/>'),minus:svg('<path d="M5 12h14"/>'),
 check:svg('<path d="m4 12 5 5L20 6"/>'),close:svg('<path d="M5 5l14 14M19 5 5 19"/>'),
 toast:svg('<path d="M5 3h14l-1 8a6 6 0 0 1-12 0L5 3zM6 9h12M12 17v4M8 21h8"/>'),
 star:svg('<path fill="currentColor" stroke="none" d="M12 0c0 8 3 12 11 12-8 0-11 3-11 12 0-9-3-12-11-12C9 12 12 8 12 0Z"/>')
};
function uuid(){
 if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
 const a = crypto.getRandomValues(new Uint8Array(16));a[6]=a[6]&15|64;a[8]=a[8]&63|128;
 return Array.from(a,(v,i)=>([4,6,8,10].includes(i)?'-':'')+v.toString(16).padStart(2,'0')).join('');
}
function validOrder(o){return o&&o.id&&Number.isFinite(+o.num)&&o.num!=null&&Object.prototype.hasOwnProperty.call(status,o.status)}
const byConfig = (d,c)=> (d.id!=='toronja'||!!c.tequila)&&(d.id!=='cuba'||!!c.cuba)&&!(c.disabled||[]).includes(d.id);
function art(d) {
 return artIDs.includes(d.id)?`<div class="ca-art ca-art-${d.id}"><img src="./ilustraciones/${d.id}.svg" alt="" width="190" height="212" decoding="async"></div>`:'';
}
const fire = `<svg class="ca-burst" aria-hidden="true" viewBox="0 0 130 70"><g fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round">${Array.from({length:24},(_,i)=>`<path d="M65 20V${i%2?12:6}" transform="rotate(${15*i} 65 35)"/>`).join('')}</g><g fill="currentColor"><path d="M65 24l2 9 8 2-8 2-2 9-2-9-8-2 8-2zM20 25l1 8 7 1-7 2-1 8-1-8-7-2 7-1zM110 25l1 8 7 1-7 2-1 8-1-8-7-2 7-1z"/></g></svg>`;
window.mountCarta = function mountCarta(root,view,api){
 const taking=view==='pedir', manual=view==='recetas', menu=view==='menu';
 const all=Array.isArray(api.drinks)?api.drinks:[], byId=new Map(all.map(d=>[d.id,d]));
 const safeUrl=key=>escape(api.url(key));
 const host=document.createElement('section');host.className='carta ca-'+view;
 root.replaceChildren(host);
 const q=s=>host.querySelector(s),qa=s=>Array.from(host.querySelectorAll(s));
 const txt=(sel,s)=>{const el=q(sel);if(el)el.textContent=s};
 const off=(sel,b)=>{const el=q(sel);if(el)el.hidden=b};
 const paths=new URLSearchParams(location.search),fragment=new URLSearchParams((location.hash||'').split('?').pop().replace(/^#/,''));
 const tableHint=(paths.get('mesa')||fragment.get('mesa')||'').slice(0,44);
 const barHint=paths.get('bar')||fragment.get('bar')||'';
 const defaults=()=>({cart:{},guest:'',bar:['eden','caney'].includes(barHint)?barHint:'',table:tableHint,note:'',adult:false,ref:'',pending:null});
 let draft=defaults(), mode='', key='', selected='', current=null, qtext='', category='all';
 let disposed=false, loading=false, online=false, loaded=false, sending=false, lastConfig='', lastTables='', lastOrders='', timer=null, opener=null;
 let config={open:false,disabled:[]}, tables=[], orders=[],savedOrder=null;
 let notice='',warn='';
 const queries=[['all','Todas'],['house','Cócteles'],['zero','Sin alcohol'],['wine','Vinos'],['bar','Barra']];
 const labels={menu:'Carta de bebidas',pedir:'Pedir bebidas',recetas:'Recetas y decoración'};
 const cleanRows=cart=>Object.entries(cart||{}).filter(([id,qty])=>byId.has(id)&&Number.isInteger(qty)&&qty>0&&qty<=12);
 const active=()=>all.filter(d=>byConfig(d,config));
 const toast=s=>{if(typeof api.toast==='function')api.toast(s)};
 const escapedId=s=>escape(String(s));
 const save=()=>{
  if(!taking||!key)return;
  try{sessionStorage.setItem(key,JSON.stringify({draft,selected}))}catch{}
 };
 function read(){
  if(!taking)return;
  key='carta31-v3-'+location.pathname+'-'+mode+'-'+(api.scope||'');
  let cache;
  try{cache=JSON.parse(sessionStorage.getItem(key)||'null')}catch{}
  draft=defaults();selected='';current=null;savedOrder=null;
  if(cache?.draft&&typeof cache.draft==='object'){
   const c=cache.draft;
   let rows=Object.fromEntries(cleanRows(c.cart));
   if(total(rows)>24)rows={};
   draft={...draft,cart:rows,guest:String(c.guest||'').slice(0,32),table:String(c.table||'').slice(0,44),ref:String(c.ref||''),bar:['eden','caney'].includes(c.bar)?c.bar:'',adult:c.adult===true,note:String(c.note||'').slice(0,140),pending:c.pending?.id?c.pending:null};
   selected=String(cache.selected||'');
  }
  if(tableHint&&!draft.pending&&draft.table!==tableHint){draft.ref='';draft.table=tableHint;draft.bar=defaults().bar}
 }
 const heading = menu?`<div class="ca-banner">${fire}<p class="ca-date">31 de diciembre de 2026</p><h1>Edén y Caney</h1><p class="ca-sub">Carta de bebidas</p></div>`:
 `<div class="ca-top"><div><p class="ca-kicker">Edén y Caney</p><h1>${labels[view]}</h1></div>${manual?`<button type="button" class="ca-plain ca-print" data-act="print">${icons.print}Imprimir</button>`:'<button type="button" class="ca-plain ca-history-button" data-act="history" hidden>Mis pedidos</button>'}</div>`;
 const filters=`<div class="ca-filters"><label class="ca-search">${icons.search}<input type="search" class="ca-query" placeholder="Buscar bebida o ingrediente" aria-label="Buscar bebida o ingrediente" autocomplete="off"></label><div class="ca-chips" aria-label="Secciones">${queries.map(([k,s])=>`<button type="button" data-act="filter" data-id="${k}" aria-pressed="${category===k}">${s}</button>`).join('')}</div></div>`;
 const checkout=`<div class="ca-checkout">
   <div class="ca-review-head"><h2>Tu pedido</h2><button type="button" aria-label="Volver a las bebidas" data-act="back" class="ca-minimal ca-back">${icons.close}</button></div>
   <div class="ca-alert ca-sticky-alert" role="status" hidden></div>
   <div class="ca-lines"></div>
   <form class="ca-form" autocomplete="off" hidden>
    <fieldset class="ca-fields">
     <label class="ca-field"><span>Nombre corto o apodo</span><input name="guest" maxlength="32" required placeholder="Para reconocer el pedido" autocapitalize="words" spellcheck="false" autocomplete="off"></label>
     <label class="ca-field ca-location" hidden><span>¿Dónde lo entregamos?</span><select name="location" aria-label="Mesa o zona registrada"></select></label>
     <label class="ca-field ca-manual"><span>Mesa o zona</span><input name="table" maxlength="44" required placeholder="Ej. Mesa 4 o lounge" autocomplete="off"></label>
     <fieldset class="ca-bars"><legend>Barra que lo prepara</legend>
      <div class="ca-switch">${['eden','caney'].map(b=>`<label class="ca-bar"><input type="radio" name="bar" value="${b}" required><span>${barName(b)}</span></label>`).join('')}</div>
     </fieldset>
     <label class="ca-field"><span>Nota para la barra <small>Opcional</small></span><textarea name="note" rows="2" maxlength="140" placeholder="Ej. Cuba libre sin hielo"></textarea></label>
     <label class="ca-adult" hidden><input type="checkbox" name="adult"><span>Confirmo que las bebidas con alcohol son solo para adultos.</span></label>
    </fieldset>
    <p class="ca-warning" role="alert" hidden></p>
    <button type="submit" class="ca-primary ca-send">Enviar pedido</button>
    <button type="button" class="ca-plain ca-back ca-add-more" data-act="back">Seguir eligiendo</button>
   </form>
  </div>`;
 host.innerHTML=heading+`<div class="ca-notice" role="status" hidden></div>`+
 (menu?`<div class="ca-menu-tools"><button type="button" class="ca-plain ca-print" data-act="print">${icons.print}Imprimir</button><a class="ca-primary ca-start" href="${safeUrl('pedir')}">${icons.list}Hacer un pedido</a></div>${api.kind==='static'?(paths.has('carta')?'<p class="ca-availability">Al pedir verás la disponibilidad del momento.</p>':'<p class="ca-availability">Carta propuesta · Toronja del Caney sujeta a confirmación. Al pedir verás las bebidas disponibles.</p>'):''}`:'')+
 (manual?`<div class="ca-manual-help"><b>Antes de servir</b><p>Arma primero las bebidas sin alcohol con utensilios y bandejas separados. Identifica cada vaso de 0,0 %. Usa vasos aptos para exterior y confirma que cada bebida con alcohol sea para un adulto.</p><p>Para el almíbar simple, disuelve partes iguales de azúcar y agua por peso. Deja enfriar antes de mezclar.</p></div>`:'')+
 `<div class="ca-layout"><div class="ca-main">${menu?'':filters}<div class="ca-catalogue" aria-live="polite"><p class="ca-empty">Cargando la carta…</p></div></div>`+
 (taking?`<aside class="ca-review">${checkout}</aside>`:'')+`</div>`+
 (taking?`<div class="ca-dock" hidden><button type="button" data-act="review" class="ca-primary"><span class="ca-count"></span><span class="ca-review-label">Revisar pedido</span></button></div>
 <dialog class="ca-dialog ca-sheet" aria-label="Revisar pedido"></dialog>
 <dialog class="ca-dialog ca-receipt" aria-label="Estado de los pedidos"></dialog>`:'')+
 (menu?`<div class="ca-end">${icons.star}<span>¡Feliz 2027!</span>${icons.star}</div>`:'');
 const getForm=()=>q('.ca-form')?.elements;
 const ui=taking?q('.ca-checkout'):null;
 const review=taking?q('.ca-sheet'):null,receipt=taking?q('.ca-receipt'):null;
 const mobile=()=>taking&&getComputedStyle(q('.ca-review')).display==='none';
 function showDialog(dialog){
  if(!dialog||dialog.open)return;
  if(!q('dialog[open]'))opener=document.activeElement;
  if(dialog.showModal)dialog.showModal();else dialog.setAttribute('open','');
  dialog.scrollTop=0;
 }
 function hideDialog(dialog){
  if(!dialog?.open)return;
  if(dialog.close)dialog.close();else dialog.removeAttribute('open');
  if(dialog===review)q('.ca-review').append(ui);
  if(!q('dialog[open]')&&opener?.isConnected)opener.focus?.({preventScroll:true});
 }
 function showReview(){
  if(!mobile()){q('.ca-review').scrollIntoView({block:'nearest'});return}
  review.append(ui);showDialog(review);
 }
 function syncDialog(){
  if(taking&&review?.open&&!mobile())hideDialog(review);
 }
 if(taking)review.addEventListener('close',()=>{if(!review.open)q('.ca-review').append(ui)});
 function counter(d,inline=false){
  if(!taking)return '';
  const n=draft.cart[d.id]||0,k=escapedId(d.id),label=escape(d.name);
  return `<div class="ca-step ${inline?'ca-inline':''}" data-step="${k}">
  <button type="button" class="ca-minus" data-act="minus" data-id="${k}" aria-label="Quitar ${label}" ${n?'':'hidden'} ${sending?'disabled':''}>${icons.minus}</button>
  <span aria-live="polite" ${n?'':'hidden'}>${n}</span>
  <button type="button" class="ca-plus" data-act="plus" data-id="${k}" aria-label="Añadir ${label}" ${sending||n>=12||total(draft.cart)>=24?'disabled':''}>${icons.plus}${inline?'':'<span class="ca-add-label" '+(n?'hidden':'')+'>Agregar</span>'}</button>
  </div>`;
 }
 function selectedCategory(d){
  if(!norm([d.name,d.category,d.ingredients,d.garnish,d.id==='brisa-cero'?'brisa del eden 0,0 %':''].join(' ')).includes(qtext))return false;
  if(category==='house')return artIDs.includes(d.id);
  if(category==='zero')return !d.alcohol;
  if(category==='wine')return d.category==='Vinos y espumante';
  if(category==='bar')return d.category==='Cerveza y licores';
  return true
 }
 function drawCatalogue(){
  if(!loaded)return;
  const allowed=active().filter(selectedCategory);
  const featured=allowed.filter(d=>artIDs.includes(d.id));
  let groups=[...new Set(allowed.filter(d=>!artIDs.includes(d.id)).map(d=>d.category))];
  const heading=(text)=>`<h2 class="ca-section">${escape(text)}</h2>`;
  const details=(d)=>`<div class="ca-recipe-info"><p><b>Cristalería</b> ${escape(d.glass)}</p><p><b>Preparación</b> ${escape(d.recipe)}</p><p><b>Decoración</b> ${escape(d.garnish).replace('0,0 %','0,0 %')}</p></div>`;
  const features=featured.length?heading(manual?'Tragos de la casa':category==='zero'?'Cóctel sin alcohol':'De la casa')+`<div class="ca-features ca-f${featured.length}">${featured.map(d=>`<article class="ca-card" data-drink="${escapedId(d.id)}">${art(d)}<div class="ca-card-body">${badge(d)}<h3>${escape(d.name)}</h3>
   ${manual?details(d):`<p class="ca-ingredients">${escape(d.ingredients)}</p>${menu?`<p class="ca-garnish">${escape(d.garnish).replace('0,0 %','0,0 %')}</p>`:''}`}
   ${counter(d)}</div></article>`).join('')}</div>`:'';
  let lists=groups.map(g=>`<section class="ca-list">${heading(g)}${allowed.filter(d=>d.category===g&&!artIDs.includes(d.id)).map(d=>`<article class="ca-row" data-drink="${escapedId(d.id)}">
   <div><h3>${escape(d.name)}</h3>${manual?details(d):`<p>${escape(d.ingredients)}</p>`}</div>${counter(d,true)}</article>`).join('')}</section>`).join('');
  q('.ca-catalogue').innerHTML=features+`<div class="ca-lists">${lists}</div>`+(!allowed.length?`<div class="ca-empty"><p>${qtext||category!=='all'?'Ninguna bebida coincide con tu búsqueda.':'No hay bebidas disponibles en este momento.'}</p>${qtext||category!=='all'?'<button type="button" class="ca-plain" data-act="reset">Ver todas</button>':''}</div>`:'');
 }
 function updateCounter(){
  const cap=total(draft.cart)>=24;
  qa('.ca-catalogue [data-step]').forEach(el=>{
   const n=draft.cart[el.dataset.step]||0;
   el.children[0].hidden=!n;
   el.children[0].disabled=sending;
   el.children[1].hidden=!n;el.children[1].textContent=String(n);
   el.children[2].disabled=sending||cap||n>=12;
   if(el.children[2].children[1])el.children[2].children[1].hidden=!!n;
  });
 }
 const withAlcohol=()=>Object.keys(draft.cart).some(id=>byId.get(id)?.alcohol);
 const gone=()=>Object.keys(draft.cart).some(id=>!byConfig(byId.get(id),config));
 function noticeBar(){
  let message=notice;
  if(!message&&loaded&&!config.open&&!manual)message='La carta está disponible. Los pedidos están en pausa.';
  const el=q('.ca-notice');
  el.hidden=!message;
  el.innerHTML=escape(message)+(notice?' <button type="button" class="ca-plain" data-act="retry">Volver a conectar</button>':'');
  if(menu)off('.ca-start',!loaded||!config.open||!online);
 }
 function drawWarning(){
  if(!taking)return;
  let message=warn;
  if(gone())message='Una bebida dejó de estar disponible. Quítala para continuar.';
  else if(!online)message='No hay conexión. Conservamos tu selección en esta pantalla.';
  else if(!config.open)message='Los pedidos están en pausa. Conservamos tu selección.';
  else if(draft.pending&&!sending&&!message)message='Falta confirmar el envío. Reintenta sin modificar el pedido.';
  txt('.ca-warning',message);off('.ca-warning',!message);
  const el=q('.ca-sticky-alert');
  el.hidden=!message||!total(draft.cart)||(!review?.open&&!draft.pending);
  el.textContent=el.hidden?'':message;
  off('.ca-warning',!message||!el.hidden);
  const send=q('.ca-send');
  send.disabled=sending||gone()||!total(draft.cart)||!online||!config.open;
  send.textContent=sending?'Esperando confirmación…':draft.pending?'Reintentar envío':draft.bar?'Enviar a '+barName(draft.bar):'Enviar pedido';
  q('.ca-fields').disabled=sending;
  txt('.ca-review-label',draft.pending?'Comprobar envío':'Revisar pedido');
 }
 function drawCart(){
  if(!taking)return;
  const n=total(draft.cart);
  const rows=cleanRows(draft.cart);
  q('.ca-lines').innerHTML=rows.length?rows.map(([id])=>{
   const d=byId.get(id), available=byConfig(d,config);
   return `<div class="ca-line"><div><b>${escape(d.name)}</b>${d.alcohol?'':'<small>Sin alcohol</small>'}${available?'':'<small class="ca-unavailable">Agotada</small>'}</div>${counter(d,true)}</div>`;
  }).join('')+`<div class="ca-total"><span>Total</span><strong>${n} ${n===1?'bebida':'bebidas'}</strong></div>`:`<p class="ca-empty">Agrega una bebida a tu pedido.</p>`;
  off('.ca-form',!n);off('.ca-dock',!n);txt('.ca-count',String(n));
  const fields=getForm();
  const adult=withAlcohol();
  if(!adult)draft.adult=false;
  fields.adult.required=adult;fields.adult.checked=!!draft.adult;
  off('.ca-adult',!adult);updateCounter();drawWarning();
  if(!n&&review?.open)hideDialog(review);
 }
 function drawTables(){
  const els=getForm();
  let table=tables.find(t=>String(t.id)===draft.ref);
  if(!table&&draft.table)table=tables.find(t=>norm(t.name)===norm(draft.table)||String(t.id)===draft.table);
  if(table){draft.ref=String(table.id);draft.table=table.name;draft.bar=table.bar}
  else draft.ref='';
  els.location.innerHTML='<option value="">Escribir otra ubicación</option>'+tables.map(t=>`<option value="${escape(t.id)}">${escape(t.name)} · ${barName(t.bar)}</option>`).join('');
  els.location.value=draft.ref;
  off('.ca-location',!tables.length);off('.ca-manual',!!draft.ref);
  els.table.value=draft.table;
  els.table.disabled=!!draft.ref;
  qa('.ca-bar input').forEach(el=>el.checked=el.value===draft.bar);
  drawWarning();save();
 }
 function syncFields(){
  const fields=getForm();
  fields.guest.value=draft.guest;fields.note.value=draft.note;fields.adult.checked=!!draft.adult;
  drawTables();
 }
 function showHistory(){
  let items=[...orders].filter(validOrder).sort((a,b)=>b.created-a.created);
  const last=items.find(o=>o.id===selected)||savedOrder;
  if(last&&!items.some(o=>o.id===last.id))items.unshift(last);
  current=last||items[0];
  if(!current)return;
  selected=current.id;
  const state=current.status;
  const message=state==='cancelado'&&current.reason?current.reason:state==='camino'&&current.runner?'Entrega a cargo de '+current.runner+'.':help[state];
  const record=(current.items||[]).map(({id,qty})=>`<li><b>${escape(qty)} ×</b> ${escape(byId.get(id)?.name||'Bebida')}</li>`).join('');
  receipt.innerHTML=`<div class="ca-receipt-body">
  <button type="button" data-act="dismiss" class="ca-minimal ca-x" aria-label="Cerrar pedido">${icons.close}</button>
  <p class="ca-kicker">${mode==='prueba'?'Prueba de barra':'Barra'} ${barName(current.bar)}</p>
  <h2>Pedido ${escape(number(current))}</h2>
  <div class="ca-progress ${state==='cancelado'?'ca-cancel':''}" role="status"><b>${escape(status[state])}</b>
  <p>${online?escape(message):'Último estado confirmado. Intentando reconectar…'}</p></div>
  <p class="ca-destination">${escape(current.table)}</p>
  <ul>${record}</ul>
  ${items.length>1?`<label class="ca-field">Pedidos en esta tablet<select name="track">${items.map(o=>`<option value="${escape(o.id)}" ${o.id===selected?'selected':''}>${escape(number(o))} · ${barName(o.bar)} · ${escape(status[o.status])}</option>`).join('')}</select></label>`:''}
  <button type="button" class="ca-primary" data-act="dismiss">${total(draft.cart)?'Volver a mi pedido':'Elegir más bebidas'}</button>
  </div>`;
 }
 function historyAction(){
  const list=orders.filter(validOrder);
  const latest=list.reduce((result,order)=>!result||result.created<order.created?order:result,savedOrder);
  off('.ca-history-button',!latest);
  if(latest){
   const picked=list.find(o=>o.id===selected)||savedOrder||latest;
   txt('.ca-history-button',`Pedido ${number(picked)} · ${status[picked.status]}`);
  }
 }
 function confirmSend(order){
  if(!validOrder(order)||order.id!==draft.pending?.id||disposed)return false;
  if(!orders.find(o=>o.id===order.id))orders.push(order);
  savedOrder=order;selected=order.id;sending=false;warn='';
  draft=defaults();draft.pending=null;
  save();online=true;notice='';noticeBar();syncFields();drawCart();historyAction();
  hideDialog(review);showHistory();showDialog(receipt);
  return true;
 }
 function changeDraft(){
  if(draft.pending&&!sending)draft.pending=null;
  warn='';save();drawWarning();
 }
 function choose(id,delta){
  if(!taking||sending||!byId.has(id))return;
  if(delta>0&&!byConfig(byId.get(id),config))return;
  const n=(draft.cart[id]||0)+delta;
  if(delta>0&&(n>12||total(draft.cart)>=24))return;
  if(n>0)draft.cart[id]=n;else delete draft.cart[id];
  if(delta>0&&byId.get(id).alcohol)draft.adult=false;
  changeDraft();drawCart();save();
  if(total(draft.cart)===24)toast('Máximo de 24 bebidas por pedido.');
  else if(n===12)toast('Máximo de 12 unidades por bebida.');
 }
 async function place(e){
  e.preventDefault();
  if(sending||!taking||!online||!config.open||gone()||!total(draft.cart)||!loaded)return;
  const fields=getForm();
  draft.guest=fields.guest.value.trim();
  draft.table=fields.table.value.trim();
  draft.note=fields.note.value.trim();
  draft.bar=fields.bar.value;
  draft.adult=withAlcohol()&&fields.adult.checked;
  const bad=(!draft.guest?'guest':!draft.table?'table':!draft.bar?'bar':withAlcohol()&&!draft.adult?'adult':'');
  if(bad){warn='Completa los datos de entrega antes de enviar.';drawWarning();fields[bad]?.focus?.();return}
  const payload=draft.pending||{id:uuid(),guest:draft.guest,table:draft.table,bar:draft.bar,note:draft.note,adult:draft.adult,items:cleanRows(draft.cart).map(([id,qty])=>({id,qty}))};
  const ticketMode=mode;
  draft.pending=payload;sending=true;warn='';save();drawCart();
  try{
   const order=await api.send(payload);
   if(disposed||mode!==ticketMode||draft.pending?.id!==payload.id)return;
   if(!confirmSend(order))throw Error('No llegó el número del pedido.');
  }catch(error){
   if(disposed||mode!==ticketMode||draft.pending?.id!==payload.id)return;
   sending=false;
   const desc=String(error?.message||'').slice(0,140);
   warn='Envío sin confirmar. '+(!desc||/fetch|network|load failed/i.test(desc)?'Verifica la conexión.':desc)+' Reintenta el mismo pedido.';
   drawCart();save();
  }
  refresh();
 }
 async function refresh(){
  if(disposed||loading)return;
  loading=true;
  try{
   const next=await api.snapshot();
   if(disposed)return;
   if(!next?.config)throw Error('Datos de servicio ausentes');
   let modeChanged=mode!==String(next.mode||'servicio');
   if(modeChanged){
    mode=String(next.mode||'servicio');read();
    if(taking){hideDialog(receipt);hideDialog(review)}
    lastConfig=lastOrders=lastTables='';warn='';sending=false;
   }
   const restore=!online;
   config=next.config;tables=Array.isArray(next.tables)?next.tables.filter(t=>t?.name&&t.id!=null&&['eden','caney'].includes(t.bar)):[];
   orders=Array.isArray(next.orders)?next.orders.filter(validOrder):[];
   loaded=true;online=true;notice='';noticeBar();
   const cv=JSON.stringify([config.cuba,config.tequila,config.disabled,config.open]);
   const tv=JSON.stringify(tables),ov=JSON.stringify(orders.map(o=>[o.id,o.status,o.bar,o.table,o.reason,o.runner]));
   if(cv!==lastConfig)drawCatalogue();
   if(taking){
    if(modeChanged)syncFields();
    else if(tv!==lastTables&&!sending&&!draft.pending)drawTables();
    if(cv!==lastConfig||modeChanged)drawCart();else drawWarning();
    if(draft.pending&&orders.some(o=>o.id===draft.pending.id))confirmSend(orders.find(o=>o.id===draft.pending.id));
    historyAction();
    if(receipt.open&&(ov!==lastOrders||restore))showHistory();
   }
   lastConfig=cv;lastTables=tv;lastOrders=ov;
  }catch(err){
   if(disposed)return;
   online=false;notice=loaded?'Conexión interrumpida. La carta puede haber cambiado.':'No pudimos cargar la carta.';
   if(!loaded)q('.ca-catalogue').innerHTML='';
   noticeBar();drawWarning();if(receipt?.open)showHistory();
  }finally{
   loading=false;
   if(!disposed){clearTimeout(timer);timer=setTimeout(refresh,document.hidden?35000:taking?4000:18000)}
  }
 }
 function onClick(e){
  const el=e.target.closest('[data-act]');if(!el||!host.contains(el))return;
  const a=el.dataset.act,id=el.dataset.id;
  if(a==='plus'||a==='minus')choose(id,a==='plus'?1:-1);
  if(a==='retry')refresh();
  if(a==='filter'||a==='reset'){
   category=id||'all';qtext='';q('.ca-query').value='';
   qa('.ca-chips button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.id===category)));
   drawCatalogue();
  }
  if(a==='print'){
   if(!loaded)return toast('Espera a que cargue la carta.');
   const prev=[category,qtext];category='all';qtext='';drawCatalogue();window.print();[category,qtext]=prev;drawCatalogue();
  }
  if(a==='review')showReview();
  if(a==='back')hideDialog(review);
  if(a==='history'){showHistory();showDialog(receipt);refresh()}
  if(a==='dismiss')hideDialog(receipt);
 }
 function onInput(e){
  const el=e.target;
  if(el.classList.contains('ca-query')){qtext=norm(el.value);drawCatalogue();return}
  if(!taking||sending)return;
  if(['guest','table','note'].includes(el.name)){draft[el.name]=el.value;changeDraft()}
 }
 function onChange(e){
  if(!taking||sending)return;
  const el=e.target;
  if(el.name==='track'){selected=el.value;save();showHistory();historyAction();return}
  if(el.name==='location'){
   draft.ref=el.value;draft.table='';draft.bar='';
   drawTables();
  }else if(el.name==='bar')draft.bar=el.value;
  else if(el.name==='adult')draft.adult=el.checked;
  else return;
  changeDraft();
 }
 const onResume=()=>{if(!document.hidden)refresh()};
 const onOffline=()=>{online=false;notice='Sin conexión. Revisa la red antes de pedir.';noticeBar();drawWarning()};
 host.addEventListener('click',onClick);
 host.addEventListener('input',onInput);
 host.addEventListener('change',onChange);
 if(taking)q('.ca-form').addEventListener('submit',place);
 window.addEventListener('online',onResume);
 window.addEventListener('offline',onOffline);
 window.addEventListener('resize',syncDialog);
 document.addEventListener('visibilitychange',onResume);
 if(taking)drawCart();
 noticeBar();refresh();
 return ()=>{
  disposed=true;clearTimeout(timer);
  window.removeEventListener('online',onResume);
  window.removeEventListener('offline',onOffline);
  window.removeEventListener('resize',syncDialog);
  document.removeEventListener('visibilitychange',onResume);
  hideDialog(review);hideDialog(receipt);
  host.remove();
 };
};
})();

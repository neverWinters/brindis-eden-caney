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
const host=document.createElement('div');host.className='supplies';root.replaceChildren(host);
const $=s=>host.querySelector(s);
const reminder='Cristalería confirmada. Del ron blanco disponible, apartar una botella por barra.',
finishes=items.flatMap(r=>r.finishes||[]).filter(f=>!f.gate||config[f.gate]!==false);
function totals(){
 if(inv){
  const rs=items.filter(stock),sumQ=fn=>num(sum(rs,fn));
  if(rs.length)return `<div class="su-tally"><strong>${sumQ(r=>r.initial)} envases declarados</strong><span>${rs.filter(r=>info(r).actual!=null).length} de ${rs.length} referencias contadas</span></div>`+(rs.every(r=>r.plan)?`<div class="su-plans">Apertura sugerida ${['Edén','Caney','Brindis','Reserva'].map((n,i)=>`<span><b>${sumQ(r=>i<2?r.plan[i]:i===2?r.brindis||0:r.plan[2]-(r.brindis||0))}</b> ${n}</span>`).join('')}</div>`:'');
 }
 const buy=items.filter(r=>info(r).buy),verify=items.filter(r=>['check','partial','decide'].includes(info(r).state)),priced=buy.filter(r=>valid(r.price));
 const nums=['USD','Bs'].map(u=>{
  const rs=priced.filter(r=>(r.currency||'USD')===u);
  return rs.length?`${u} ${sum(rs,r=>r.price*info(r).left).toLocaleString('es-VE',{minimumFractionDigits:2,maximumFractionDigits:2})}`:'';
 }).filter(Boolean);
 return `<div class="su-tally">${glass?`<strong>${items.filter(r=>info(r).actual!==null).length} de ${items.length} referencias contadas</strong><span>${buy.length} por conseguir</span>`:`<strong>${buy.length} ${buy.length===1?'renglón pendiente':'renglones pendientes'}</strong><span>${verify.length} por verificar</span>`}</div>${priced.length?`<p class="su-budget">${priced.length===buy.length?'Por comprar':'Presupuesto parcial'} <b>${nums.join(' + ')}</b> · ${priced.length} de ${buy.length} renglones con precio</p>`:''}`;
}
const intro=inv?'Cuenta las existencias iniciales antes de sumar entregas nuevas. En depósito incluye lo separado para el brindis. El reparto es una propuesta.':glass?'Cristalería confirmada. Puedes registrar aquí el reparto por barra y depósito. Las metas son orientativas.':'El pedido incluye espumante y refresco adicionales. Registra lo que encargues y lo que recibas para evitar duplicados.';
host.innerHTML=`<div class="su-intro"><h1>${title}</h1><p>${intro}</p>${shop&&reminder?`<p class="su-aside">${esc(reminder)}</p>`:''}</div><div data-tally></div>
<div class="su-actions"><button type="button" class="su-primary" data-act="copy">${shop?'Copiar pendientes':'Copiar resumen'}</button><button type="button" data-act="refresh">Actualizar</button><button type="button" data-act="print">Imprimir</button></div>
${shop&&finishes.length?`<details class="su-garnish"><summary>Decoración de los tragos</summary><dl>${finishes.map(f=>`<div><dt>${esc(f.name)}</dt><dd>${esc(f.detail)}</dd></div>`).join('')}</dl></details>`:''}
<div class="su-search"><label>Buscar<input type="search" placeholder="Producto"></label><label>Grupo<select aria-label="Filtrar el grupo"></select></label></div>
<div data-tabs class="su-filters" aria-label="Estado"></div><div data-status role="status" aria-live="polite"></div><div data-list></div>`;
const list=$('[data-list]'),status=$('[data-status]'),search=$('input[type=search]'),sel=$('.su-search select');
function group(r){
 const c=info(r);if(!shop)return r.category;
 if(addition(r)&&c.buy)return 'Bebidas adicionales';
 if(addition(r)&&c.state==='decide')return 'Refuerzo · confirmar cantidades';
 if(c.buy)return c.state==='rent'?'Completar o alquilar':'Comprar ahora';
 if(c.transit)return 'Verificar entregas';
 if(c.state==='decide')return 'Confirmar antes de comprar';
 if(['skip','off'].includes(c.state))return 'No comprar';
 if(c.state==='done')return 'Ya cubierto';
 return r.category;
}
function match(r){
 if(cat!=='all'&&cat!==r.category||query&&!fold([r.name,r.category,r.unit].join(' ')).includes(fold(query)))return false;
 const c=info(r);return {buy:c.buy,check:['check','partial','decide','source'].includes(c.state),stock:stock(r),glass:isGlass(r),diff:c.state==='diff',transit:c.transit>0,done:c.state==='done',all:true}[scope];
}
function card(r){
 const c=info(r),edit=active===r.id,meta=r.plan&&!shop;
 return `<article class="su-row ${edit?'su-current':''}" data-row="${esc(r.id)}">
 <button type="button" class="su-line" data-edit="${esc(r.id)}" aria-expanded="${edit}">
 <span class="su-name"><strong>${esc(r.name)}</strong><small>${esc(c.detail)}</small></span>
 <span class="su-amount"><b>${esc((addition(r)?formatExtra:qty)(r,c.buy?c.left:r.target))}</b><small>${c.buy?(addition(r)?'Por encargar':'Faltante'):addition(r)?'Adicional':stock(r)?'Declarado':r.kind==='pedido'?'Pedido':'Meta'}</small></span>
 <span class="su-tag su-${c.state}">${esc(c.label)}</span><span class="su-icon" aria-hidden="true">${edit?'−':'+'}</span></button>
 ${meta?`<div class="su-proposal"><em>Propuesta</em> ${places.map((name,i)=>`${name} ${num(r.plan[i])}`).join(' · ')}${r.brindis?` · ${num(r.brindis)} para brindis en depósito`:''}</div>`:''}
 ${!edit&&shop&&!r.confirmada&&['pedido','opcional','revision'].includes(r.kind)?`<p class="su-short">${esc(r.note)}</p>`:''}
 ${!edit&&c.n?`<div class="su-proposal"><em>Conteo inicial</em> ${places.map((name,i)=>`${name} ${valid(r[areas[i]])?num(r[areas[i]]):'—'}`).join(' · ')}</div>`:''}
 ${!edit&&inv&&addition(r)&&item(r.baseId)&&c.state!=='skip'?('<p class="su-short">Declarado inicialmente · '+esc(qty(r,item(r.baseId).initial))+' · Recibido adicional · '+esc(qty(r,c.received))+' · Total con recepciones · '+esc(qty(r,item(r.baseId).initial+c.received))+'</p>'):''}
 ${edit?markup(r):''}</article>`;
}
function render(){
 const cats=Array.from(new Set(items.map(r=>r.category)));
 if(!cats.includes(cat))cat='all';
 sel.innerHTML='<option value="all">Todos los grupos</option>'+cats.map(x=>`<option value="${esc(x)}">${esc(x)}</option>`).join('');
 sel.value=cat;$('[data-tally]').innerHTML=totals();
 const tabs={all:'Todo',...(inv?{stock:'Bebidas',glass:'Cristalería',diff:'Diferencias'}:{}),buy:shop?'Por comprar':'Faltantes',check:'Por verificar',transit:'Por recibir',done:'Cubierto'};
 $('[data-tabs]').innerHTML=Object.entries(tabs).map(([k,t])=>`<button type="button" data-scope="${k}" aria-pressed="${scope===k}">${t}</button>`).join('');
 draw();
}
function draw(){
 const groups=new Map(),priority=['Bebidas adicionales','Refuerzo · confirmar cantidades','Comprar ahora','Completar o alquilar','Verificar entregas','Confirmar antes de comprar'];
 for(const r of items.filter(match)){const name=group(r);if(!groups.has(name))groups.set(name,[]);groups.get(name).push(r)}
 const rank=n=>priority.includes(n)?priority.indexOf(n):n==='Ya cubierto'?10:n==='No comprar'?11:5;
 const seq=[...groups];if(shop)seq.sort((a,b)=>rank(a[0])-rank(b[0]));
 list.innerHTML=seq.map(([name,rows])=>`<section class="su-section"><h2>${esc(name)} <span>${rows.length}</span></h2>${rows.map(card).join('')}</section>`).join('')||'<p class="su-empty">No hay productos con estos filtros.</p>';
 editor=$('.su-editor'); if(editor)review();
}


function markup(r){
 const input=(key,name)=>`<label>${esc(name)}<input type="text" inputmode="${r.decimal||key==='price'?'decimal':'numeric'}" name="${key}" autocomplete="off" placeholder="Sin dato" maxlength="12" value="${valid(r[key])?esc(String(r[key]).replace('.',',')):''}"></label>`;
 const pick=(key,name,opts,d)=>`<label>${name}<select name="${key}">${Object.entries(opts).map(([v,label])=>`<option value="${v}" ${(r[key]||d)===v?'selected':''}>${label}</option>`).join('')}</select></label>`;
 const c=info(r);
 return `<form class="su-editor" novalidate><fieldset><legend>${stock(r)?'Inventario inicial':addition(r)?'Refuerzo adicional':r.kind==='pedido'?'Cantidad pedida':'Meta propuesta'} · ${esc(qty(r,r.target))}</legend>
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
function summary(){
 const lines=[title.toUpperCase()],rs=shop?items:items.filter(match);
 if(shop&&reminder)lines.push(reminder);
 const block=(name,rows,fn)=>{
  if(rows.length)lines.push('',name,...rows.map(r=>'• '+fn(r,info(r))));
 };
 if(shop){
  const buys=rs.filter(r=>info(r).buy);
  const proposed=rs.filter(r=>addition(r)&&info(r).state==='decide'&&info(r).left>0);
  block('AGREGAR AL PEDIDO · confirmar cantidades',proposed,(r,c)=>r.name+' — '+formatExtra(r,c.left));
  block('AGREGAR AL PEDIDO',buys.filter(addition),(r,c)=>r.name+' — '+formatExtra(r,c.left));
  block('COMPRAR · solo el saldo pendiente',buys.filter(r=>!extra(r)&&!addition(r)),(r,c)=>`${r.name} — ${qty(r,c.left)}`);
  block('CONSEGUIR O ALQUILAR',buys.filter(extra),(r,c)=>`${r.name} — ${qty(r,c.left)}`);
  if(!buys.length&&!proposed.length)lines.push('No hay faltantes confirmados por comprar.');
  block('YA ENCARGADO · no duplicar',rs.filter(r=>info(r).transit>0),(r,c)=>`${r.name} — falta recibir ${qty(r,c.transit)}`);
  block('CONFIRMAR ANTES DE COMPRAR',rs.filter(r=>!addition(r)&&info(r).state==='decide'),r=>`${r.name} — propuesta de ${qty(r,r.target)}. ${r.note}`);
  const check=rs.filter(r=>['check','partial'].includes(info(r).state));
  block('VERIFICAR EXISTENCIAS · comprar solo la diferencia',check.filter(r=>!extra(r)),r=>`${r.name} — ${qty(r,r.target)}. ${r.note}`);
  const equipment=check.filter(extra).length;
  if(equipment)lines.push('',`Quedan ${equipment} referencias de equipo por verificar antes de completar o alquilar.`);
 }else{
  lines.push(intro);
  for(const group of new Set(rs.map(r=>r.category))){
   block(group.toUpperCase(),rs.filter(r=>r.category===group),(r,c)=>`${r.name} — ${stock(r)?'declarado':addition(r)?'adicional':'meta'} ${qty(r,r.target)}. ${c.detail}${c.buy?(c.left===1?'. Falta ':'. Faltan ')+qty(r,c.left):''}${c.n?'. '+places.map((name,i)=>`${name} ${valid(r[areas[i]])?num(r[areas[i]]):'—'}`).join(', '):''}`);
  }
 }
 return lines.join('\n').replace(/unid\.\./g,'unid.');
}
const blockChange=()=>{if(pending||dirty){notify(pending?'Esperando confirmación.':'Guarda o cancela la edición antes de continuar.');return true}return false};
function editing(id=''){
 const old=active;active=id;dirty=false;
 if(id)status.textContent='';
 draw();
 const chosen=Array.from(list.querySelectorAll('[data-edit]')).find(b=>b.dataset.edit===(id||old));
 if(chosen&&id)chosen.scrollIntoView({block:'nearest'});
}
function lock(b){
 pending=b;if(editor)editor.querySelector('fieldset').disabled=b;
 host.setAttribute('aria-busy',String(b));
}
function error(e){
 const msg=e?.message||'No se pudo guardar. Comprueba la conexión e inténtalo de nuevo.';
 status.textContent=msg;
 if(editor){const area=editor.querySelector('.su-review');area.textContent=msg;area.classList.add('su-invalid')}
 notify(msg);
}
async function save(e){
 if(!e.target.matches('.su-editor'))return;
 e.preventDefault();if(pending)return;
 try{
  const {patch,next}=read();
  if(!Object.keys(patch).length){editing();return}
  const before=item(active);lock(true);
  const result=await api.save(active,patch);
  if(dead)return;
  if(!result||result.id!==active)throw Error('Sin confirmación del servidor. Revisa la conexión.');
  items[items.indexOf(before)]={...next,...result};active='';dirty=false;
  const msg=`${next.name} guardado.`;
  render();status.textContent=msg;notify(msg);
 }catch(e){if(!dead)error(e)}finally{if(!dead)lock(false)}
}
async function click(e){
 const btn=e.target.closest('button');
 if(!btn||btn.type==='submit'||pending)return;
 const {act,edit,scope:nextScope}=btn.dataset;
 try{
  if(act==='cancel'){editing();return}
  if(['none','order','receive'].includes(act)&&editor){
   if(act==='none')areas.forEach(k=>editor.elements[k].value='0');
   else{const {c}=read();if(act==='order'&&c.buy)editor.elements.ordered.value=String(round(c.ordered+c.left));else if(act==='receive'&&c.transit)editor.elements.received.value=String(c.ordered)}
   review();return;
  }
  if(blockChange())return;
  if(edit)return editing(edit===active?'':edit);
  if(nextScope){scope=nextScope;active='';render();return}
  if(act==='copy'){await api.copy(summary());notify(shop?'Lista de pendientes copiada.':'Resumen copiado.')}
  if(act==='print'){
   if(active)editing();
   const d=$('.su-garnish'),state=d?.open;
   if(d)d.open=true;
   host.classList.add('su-printing');
   try{window.print()}finally{host.classList.remove('su-printing');if(d)d.open=state}
  }
  if(act==='refresh'){
   lock(true);const result=await api.refresh();if(dead)return;
   active='';intake(result);render();status.textContent='Lista actualizada.';notify(status.textContent);
  }
 }catch(e){if(!dead)error(e)}finally{if(!dead&&act==='refresh')lock(false)}
}
function change(e){
 if(editor&&editor.contains(e.target)){review();return}
 if(e.target===sel||e.target===search){
  if(blockChange()){sel.value=cat;search.value=query;return}
  active='';cat=sel.value;query=search.value;draw();
 }
}
function leave(e){if(dirty||pending){e.preventDefault();e.returnValue=''}}
host.addEventListener('click',click);
host.addEventListener('submit',save);
host.addEventListener('input',change);
host.addEventListener('change',change);
window.addEventListener('beforeunload',leave);
render();
return function(){
 dead=true;window.removeEventListener('beforeunload',leave);
 host.removeEventListener('click',click);host.removeEventListener('submit',save);host.removeEventListener('input',change);host.removeEventListener('change',change);
 if(root.contains(host))host.remove();
};

};
})();

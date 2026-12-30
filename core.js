
(function(scope){
'use strict';
const zones=['eden','caney'], closed=['entregado','cancelado'];
const start=Date.parse('2027-01-01T02:00:00Z'), end=Date.parse('2027-01-01T11:00:00Z');
function fail(condition,message){if(!condition)throw new Error(message)}
function clean(s,n,optional=false){fail(typeof s==='string'||optional,'Comprueba los campos del pedido.');const a=String(s||'').replace(/[\x00-\x1F]/g,' ').trim().replace(/\s+/g,' ');fail((optional||a.length)&&a.length<=n,`Completa el texto con un máximo de ${n} caracteres.`);return a}
function revisarPedido(rows){
 const water=rows.find(r=>r.id==='agua');
 if(!water||!rows.some(r=>r.id==='flautas'))return rows;
 water.target=100;water.note="Meta de 100 L de agua natural. Reservar 90 L para invitados, 2 L para las Brisas y el almíbar y 8 L para whisky y otras mezclas. Añadir el agua del personal. Comprar solo la diferencia.";
 if(water.plan)water.plan=[34,34,32];
 for(const item of rows)if(item.category==='Cristalería y vasos')item.confirmada=true;
 const additions=[{"id":"mas-espumante","kind":"adicional","name":"Mionetto Prosecco de 750 ml","target":12,"unit":"botellas","category":"Refuerzo de bebidas","initial":0,"baseId":"mionetto","decision":"si","note":"Cada caja trae 6 botellas. La reserva del brindis sale del inventario previo."},{"id":"mas-refresco","kind":"adicional","name":"Coca-Cola de 2 L","target":12,"unit":"botellas","category":"Refuerzo de bebidas","initial":0,"baseId":"coca-cola","decision":"si","note":"Cantidad adicional para las dos barras. Cada botella contiene 2 L."}];
 for(const z of additions){
   const prev=rows.find(r=>r.id===z.id);
   if(!prev)rows.push(z);
 }
 return rows
}
function initial({stock=[],config={},tables=[]}={}){
 return {version:1,rev:0,updated:Date.now(),config:{tequila:true,cuba:true,open:true,disabled:[],...config},tables:tables.slice(),orders:[],next:1,liveNext:1,live:[],stock:revisarPedido(stock.map(o=>({...o}))),mode:'prueba',timing:'auto',check:[],audit:[]}
}
function current(s,now=Date.now()){
 const ongoing=now>=start&&now<end;
 const service=(s.timing==='auto'?now>=start:s.timing==='live');
 const mode=service?'servicio':'prueba';
 return {orders:service?s.live:s.orders,mode,open:s.config.open && !(service && now>=end),ongoing}
}
function route(s,drinks,actor,action,args={},now=Date.now()){
 const {role,device}=actor;
 const admin=role==='admin',buyer=role==='compras',count=role==='inventario',bar=zones.includes(role),runner=role==='entregas',guest=role==='pedir';
 const active=current(s,now),{orders,mode,open}=active,conf={...s.config,open};
 const allow=(test)=>fail(test,'Este acceso no permite esa operación.');
 const checkMode=()=>fail(args.mode===mode,'Cambió el turno. Actualiza la pantalla y revisa el pedido antes de continuar.');
 const log=(msg)=>{s.audit=[{ts:now,role,msg,mode},...s.audit].slice(0,75)};
 const safeOrder=ord=>{const {device:dev,...safe}=ord;return safe};
 const supplyRows=()=>s.stock.filter(v=>!buyer||v.kind!=='stock').map(v=>{if(!buyer)return {...v};const {plan,brindis,...safe}=v;return safe});
 if(action==='snapshot'){
    const only=actor.view==='menu'||actor.view==='recetas';
    const visible=only?[]:orders.filter(o=>admin||runner||(bar&&o.bar===role)||(guest&&o.device===device));
    const out={rev:s.rev,config:conf,mode,now,tables:!only&&(admin||bar||runner||guest)?s.tables:[],orders:visible.filter(o=>!closed.includes(o.status)||now-o.updated<120*60000).map(safeOrder)};
    if(admin)Object.assign(out,{timing:s.timing,audit:s.audit,check:s.check,manualOpen:s.config.open,totals:{all:orders.length,served:orders.filter(q=>q.status==='entregado').length,cancelled:orders.filter(q=>q.status==='cancelado').length},start,end});
    return out;
 }
 if(action==='supplies'){allow(admin||buyer||count);revisarPedido(s.stock);return {data:supplyRows(),config:conf,rev:s.rev,mode}}
 if(action==='order'){
   allow(guest||admin);
   const item=args.order;
   fail(item&&/^[a-zA-Z0-9_-]{10,80}$/.test(item.id),'El pedido necesita una referencia válida.');
   const existing=orders.find(o=>o.id===item.id);
   if(existing){allow(existing.device===device);return safeOrder(existing)}
   checkMode();fail(open,'La toma de pedidos está pausada. Consulta al mesonero.');
   fail(zones.includes(item.bar),'Selecciona Edén o Caney.');
   const table=clean(item.table,44),alias=clean(item.guest,32),note=clean(item.note,140,true);
   fail(Array.isArray(item.items)&&item.items.length>0&&item.items.length<=24,'Añade al menos una bebida al pedido.');
   let count=0;const items=[],seen=new Set();let hasAlcohol=false;
   for(const entry of item.items){
     const drink=drinks.find(d=>d.id===entry.id);
     fail(drink&&!seen.has(drink.id),'Revisa la selección de bebidas.');
     fail(!conf.disabled.includes(drink.id)&&(drink.id!=='toronja'||conf.tequila)&&(drink.id!=='cuba'||conf.cuba),`${drink.name} ya no está disponible. Retírala del pedido.`);
     fail(Number.isInteger(entry.qty)&&entry.qty>=1&&entry.qty<=12,'Admite de 1 a 12 vasos por bebida.');
     count+=entry.qty;hasAlcohol||=drink.alcohol;items.push({id:drink.id,qty:entry.qty});seen.add(drink.id);
   }
   fail(count<=24,'El máximo es 24 bebidas por pedido.');
   fail(!hasAlcohol||item.adult===true,'Solo se sirve alcohol a adultos. Confirma el destinatario.');
   fail(orders.filter(o=>o.device===device&&now-o.created<60000).length<24,'Hay muchos pedidos seguidos. Espera un momento y revisa la lista.');
   const num=mode==='servicio'?s.liveNext++:s.next++;
   const record={id:item.id,bar:item.bar,num,table,guest:alias,note,items,adult:item.adult===true,hasAlcohol,status:'nuevo',created:now,updated:now,runner:'',device,mode};
   orders.push(record);log(`Pedido ${num} registrado en ${item.bar==='eden'?'Edén':'Caney'}`);
   return safeOrder(record)
 }
 if(action==='update'){
   checkMode();
   const order=orders.find(o=>o.id===args.id);fail(order,'No se encontró el pedido en este turno.');
   allow(admin||runner||(bar&&role===order.bar));
   fail(args.from===order.status,'Este pedido ya cambió en otra pantalla. Actualiza para ver su estado.');
   let choices=({'nuevo':['preparando','cancelado'],'preparando':['listo','cancelado'],'listo':['camino','entregado'],'camino':['entregado']})[order.status]||[];
   allow(!runner||['listo','camino'].includes(order.status));
   fail(choices.includes(args.status),'El cambio solicitado no corresponde al estado del pedido.');
   if(args.status==='cancelado')order.reason=clean(args.reason,140);
   if(args.status==='camino')order.runner=clean(args.runner,40);
   if(args.status==='entregado'){
     fail(!order.hasAlcohol||args.adultChecked===true,'Confirma que la bebida se entrega a un adulto.');
     order.adultChecked=!!args.adultChecked;if(args.runner)order.runner=clean(args.runner,40)
   }
   order.status=args.status;order.updated=now;order[args.status+'At']=now;
   log(`Pedido ${order.num} de ${order.bar==='eden'?'Edén':'Caney'} · ${order.status}`);return safeOrder(order)
 }
 if(action==='stock'){
   allow(admin||count||buyer);revisarPedido(s.stock);
   const row=s.stock.find(o=>o.id===args.id);fail(row,'No existe ese insumo.');allow(!(buyer&&row.kind==='stock'));
   const patch=args.patch;fail(patch&&typeof patch==='object'&&!Array.isArray(patch),'Revisa las cantidades.');
   const allowed=row.kind==='adicional'?['target','ordered','received','price','currency','decision']:row.kind==='stock'?['eden','caney','deposito']:['eden','caney','deposito','ordered','received','price','currency','decision'];
   for (const [k,v] of Object.entries(patch)){
     allow(allowed.includes(k)||k==='listo');
     if(k==='listo')fail(v===null||typeof v==='boolean','Revisa la marca de este producto.');
     else if(row.kind==='adicional'&&['target','ordered','received'].includes(k))fail((k!=='target'&&v===null)||(Number.isInteger(v)&&v>=(k==='target'?1:0)&&v<=10000),'Indica una cantidad entera de botellas.');
     else if(k==='decision')fail(['pendiente','si','no'].includes(v),'Revisa la decisión.');
     else if(k==='currency')fail(['USD','Bs'].includes(v),'Revisa la moneda.');
     else fail(v===null||(typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1e6&&Math.abs(v*1000-Math.round(v*1000))<0.00001),'Cantidad no válida. Usa hasta tres decimales.');
     if(args.before&&Object.hasOwn(args.before,k))fail((args.before[k]??null)===(row[k]??null)||v===row[k],k==='listo'?'Otra persona cambió esta marca. Revisa la lista actualizada.':'Otra persona modificó esa cantidad. Actualiza el inventario antes de guardarla.');
   }
   const marker=Object.hasOwn(patch,'listo');
   if(marker)fail(Object.keys(patch).length===1,'Guarda primero las cantidades.');
   const cross=marker?['target','received','ordered','decision','eden','caney','deposito']:['listo'];
   for(const k of cross)if(args.before&&Object.hasOwn(args.before,k))fail((args.before[k]??null)===(row[k]??null),'La fila cambió mientras editabas. Actualiza la lista y comprueba los datos.');
   if(!marker&&Object.keys(patch).some(k=>!['price','currency'].includes(k)))row.listo=null;
   Object.assign(row,patch,{modified:now});
   log((marker?(patch.listo===true?'Listo · ':patch.listo===false?'Pendiente · ':'Marca restablecida · '):'Actualización de ')+row.name);return supplyRows().find(v=>v.id===args.id)
 }
 if(action==='tables'){
   allow(admin);fail(Array.isArray(args.tables)&&args.tables.length<=85,'Usa hasta 85 zonas.');
   fail(args.base===JSON.stringify(s.tables),'El plano cambió. Actualiza antes de mover las mesas.');
   const ids=new Set(),names=new Set();
   const list=args.tables.map(o=>{
    fail(typeof o.id==='string'&&/^[\w-]{1,80}$/.test(o.id)&&!ids.has(o.id),'Identificador de mesa repetido.');
    const name=clean(o.name,40);fail(!names.has(name.toLowerCase()),'Ya hay una mesa con ese nombre.');
    fail(zones.includes(o.bar)&&[o.x,o.y].every(v=>Number.isFinite(v)&&v>=0&&v<=100),'Revisa la ubicación y la barra.');
    ids.add(o.id);names.add(name.toLowerCase());return {id:o.id,name,bar:o.bar,x:o.x,y:o.y}
   });s.tables=list;log('Mesas actualizadas');return s.tables
 }
 if(action==='settings'){
   allow(admin);const {changes}=args;
   for(const [k,v] of Object.entries(changes||{})){
    if(['tequila','cuba','open'].includes(k)){fail(typeof v==='boolean','Ajuste no válido.');s.config[k]=v}
    else if(k==='disabled'){fail(Array.isArray(v)&&v.every(id=>drinks.some(d=>id===d.id)),'Bebida no registrada.');s.config.disabled=[...new Set(v)]}
    else if(k==='timing'){fail(['auto','test','live'].includes(v),'Elige el turno.');s.timing=v}
    else allow(false);
   }
   log('Se actualizaron los ajustes de servicio.');return true
 }
 if(action==='check'){
   allow(admin);fail(Number.isInteger(args.key)&&args.key>=0&&args.key<100,'Tarea no válida.');s.check=s.check.filter(i=>i!==args.key);if(args.done)s.check.push(args.key);return s.check
 }
 if(action==='export'){allow(admin);return s}
 throw Error('Acción desconocida.')
}
const api={revisarPedido,initial,route,current,start,end,closed,write:(a)=>!['snapshot','supplies','export'].includes(a)};
if(typeof module==='object'&&module.exports)module.exports=api;else scope.Core=api
})(globalThis);

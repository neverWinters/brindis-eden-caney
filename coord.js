
(function(){
 'use strict';
 const escaped=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const barName=bar=>bar==='eden'?'Edén':'Caney',roles={pedir:'Tomar pedidos',eden:'Barra del Edén',caney:'Barra del Caney',entregas:'Mesoneros',compras:'Compras del equipo',inventario:'Inventario y cristalería'};
 const pages={control:'Coordinación',accesos:'Conectar equipos',mesas:'Mesas y QR',turno:'Plan de servicio',oferta:'Disponibilidad',inventario:'Inventario',cristaleria:'Cristalería',compras:'Compras'};
 const states={nuevo:'Nuevo',preparando:'En preparación',listo:'Listo',camino:'En camino',entregado:'Entregado',cancelado:'Cancelado'};
 const stamp=ts=>new Date(ts).toLocaleTimeString('es-VE',{timeZone:'America/Caracas',hour:'2-digit',minute:'2-digit',hour12:true});
 const tasks=[
 ['Antes del 31','Compras y equipo','Revisar faltantes, bebida de manzana 0,0 %, agua y frío. Confirmar las bebidas de la carta y la cantidad de vasos disponibles.'],
 ['31 dic. · 4 p. m.','Probar el frío','Enfriar las bebidas. Separar el hielo de consumo del que se utiliza para enfriar envases. Comprobar agua, lavado, iluminación, wifi y corriente.'],
 ['6 p. m.','Montar Edén y Caney','Abastecer ambas barras con su reserva de agua y bebidas sin alcohol. Destinar un punto aparte para retirar pedidos y evitar colas.'],
 ['7 p. m.','Preparar la coctelería','Lavar y cortar la fruta. Hacer primero las bases sin alcohol. Marcar jarras y utensilios. Evitar mezclar las preparaciones.'],
 ['8 p. m.','Organizar al equipo','Asignar un bartender por barra, un responsable de reposición y mesoneros para cena, mesas cocteleras y lounge. Acordar descansos y hora de la cena.'],
 ['9 p. m.','Ensayar el recorrido','Conectar todos los equipos a la corriente. Enviar un pedido por barra, pasar a listo, recoger y entregar. Comprobar los avisos y guardar una copia.'],
 ['9:30 p. m.','Preparar el brindis','Confirmar cuántos brindis serán sin alcohol. Reservar copas, vasos diferenciados y bandejas separadas. Revisar lo apartado en depósito.'],
 ['9:50 p. m.','Dejar el turno en automático','Revisar el reloj del equipo y comprobar que la toma de pedidos esté habilitada. Confirmar las bebidas disponibles.'],
 ['10 p. m.','Abrir las dos barras','Recibir a los invitados. Ofrecer agua desde el inicio y controlar que los pedidos entren en la barra prevista.'],
 ['Durante la cena','Atender las mesas','Coordinar con cocina. Mantener agua y bebidas disponibles, reponer vinos a petición, recoger vasos usados y recorrer el lounge.'],
 ['11:30 p. m.','Contar y ordenar las bandejas','Verificar el número final de adultos y niños. Marcar las bebidas sin alcohol y asignar los recorridos de cada mesonero.'],
 ['11:40 p. m.','Servir el brindis','Preparar primero los vasos sin alcohol con utensilios separados. Servir el espumante frío a razón de 100 ml por copa solicitada.'],
 ['11:50 p. m.','Brindis listo','Verificar todas las zonas y entregar las bandejas. Confirmar que nadie se quede sin su bebida a medianoche.'],
 ['1 ene. · 12:15 a. m.','Reponer después del brindis','Recoger las copas y revisar agua, hielo, bebidas, limpieza y pedidos pendientes en ambas barras.'],
 ['Cada 45 minutos','Revisar el servicio','Rotar al personal, comprobar reservas y anotar reposiciones. Ofrecer agua y alternativas sin alcohol. Suspender el servicio de alcohol si corresponde.'],
 ['6:30 a. m.','Preparar el cierre','Revisar las últimas entregas, mantener agua y dejar las estaciones limpias y abastecidas hasta el cierre.'],
 ['7 a. m.','Cerrar y conciliar','Completar las entregas pendientes. Contar sobrantes y roturas. Guardar la copia de cierre antes de salir de coordinación.']
 ];
 const pos=(coord,min,max)=>Math.max(min,Math.min(max,Number(coord)||0));
 const locate=(tables,name)=>tables.find(t=>t.id===name||t.name.trim().toLowerCase()===String(name).trim().toLowerCase());
 window.layoutMap=function(tables,targetName,readOnly=false){
   const match=locate(tables,targetName);
   if(readOnly&&!match)return `<div class="ec-info">Entrega en <b>${escaped(targetName)}</b>. Esta zona todavía no está ubicada en el croquis. Confirma el lugar con quien tomó el pedido.</div>`;
   return `<div class="ec-zone ${readOnly?'ec-zone-read':''}" aria-label="Plano de mesas">${tables.map((t,i)=>`<${readOnly?'div':'button type="button"'} class="ec-marker ${match===t?'chosen':''}" data-bar="${t.bar==='eden'?'eden':'caney'}" data-index="${i}" style="left:${pos(t.x,13,87)}%;top:${pos(t.y,11,89)}%" title="${escaped(t.name)}"><strong>${escaped(t.name.length>14?t.name.substring(0,12)+'…':t.name)}</strong>${barName(t.bar)}</${readOnly?'div':'button'}>`).join('')}${tables.length?'':'<div class="ec-empty-map"><b>Sin mesas colocadas</b><span>Hasta recibir el croquis, se puede escribir la mesa o la zona al pedir.</span></div>'}</div>
    <div class="ec-row ec-mini"><span class="ec-dot"></span> Edén <span class="ec-dot other"></span> Caney ${match?` · <b>${escaped(match.name)}</b>`:''}</div>`
 };
 window.mountCoord=async function(main,initial,api){
  const {bus,esc,drinks,toast,copy,dialog,url}=api;
  const local=bus.kind==='demo',central=bus.kind==='host',lan=bus.kind==='lan';
  let now=await api.snapshot(),screen=initial,renderNum=0,dispose=null,dead=false,running=false;
  const el=s=>main.querySelector(s),all=s=>Array.from(main.querySelectorAll(s));
  const on=(sel,fn)=>{const n=el(sel);if(n)n.onclick=evt=>guard(()=>fn(evt))};
  async function guard(fn){try{await fn()}catch(e){toast(e.message||'No se confirmó la acción. Vuelve a intentarlo.')}}
  const tell=async(v,msg='Enlace copiado.')=>{await copy(v);toast(msg)};
  const makeQR=(link,width=430)=>QRCode.toDataURL(link,{errorCorrectionLevel:'M',margin:3,width,color:{dark:'#103d36',light:'#ffffff'}});
  const inventoryViews=['inventario','compras','cristaleria'];
  const access=[...Object.keys(roles),'cristaleria'];
  function nav(){
   return `<div class="ec-links ec-noprint" aria-label="Secciones de coordinación">${Object.entries(pages).map(([key,title])=>`<button type="button" data-sub="${key}" ${key===screen?'class="selected" aria-current="page"':''}>${title}</button>`).join('')}</div>`
  }
  function clock(){
    const fmt=stamp(now.now),time=Date.parse('2027-01-01T03:50:00Z')-now.now;
    const mins=Math.max(0,Math.ceil(time/60000)),left=mins?`Faltan ${Math.floor(mins/60)} h ${mins%60} min para tener listo el brindis.`:'La hora prevista para el brindis ya pasó.';
    return `<b>${fmt} en Venezuela</b> · ${left}`
  }
  function roster(){
    if(local)return '<p>La demostración comparte los pedidos entre pestañas de este navegador. Para ensayar con distintas tablets, abre la central con la ficha privada.</p>';
    if(lan)return '<p>Central de red local. Mantén el programa abierto en la computadora y todos los equipos en la misma wifi privada.</p>';
    const s=bus.status(),r=s.roster;
    if(s.stop)return '<div class="ec-error">Ya hay otra central activa. Regresa a ese equipo antes de modificar el servicio.</div>';
    return `<div class="${s.connected?'ec-mini':'ec-error'}">${s.connected?'Central conectada. Mantén esta pestaña visible y el equipo enchufado.':'Esperando el enlace. Comprueba el acceso a internet en esta computadora.'}</div>
    <div class="ec-presence">${Object.entries(roles).map(([key,title])=>{const n=r.filter(e=>e.role===key&&Date.now()-e.at<90000).length;return `<span class="ec-chip ${n?'':'warn'}">${title} · ${n}</span>`}).join('')}</div>`
  }
  function refreshControl(){
    if(screen!=='control'||!el('#ec-sum'))return;
    const a=now.orders.filter(o=>!Core.closed.includes(o.status));
    const values=[[a.filter(o=>o.bar==='eden').length,'Pendientes del Edén'],[a.filter(o=>o.bar==='caney').length,'Pendientes del Caney'],[a.filter(o=>o.status==='listo').length,'Para retirar'],[now.totals.served,'Entregados']];
    el('#ec-sum').innerHTML=values.map(([q,n])=>`<div><strong>${q}</strong><span>${n}</span></div>`).join('');
    el('#ec-mode').textContent=(now.mode==='servicio'?'Servicio':'Ensayo')+' · '+(now.config.open?'Pedidos abiertos':'Pedidos cerrados');
    el('#ec-clock').innerHTML=clock();
    el('#ec-status').innerHTML=roster();
    el('#ec-row-orders').innerHTML=a.length?a.map(o=>`<div class="ec-record"><div><b>#${o.num} · ${barName(o.bar)} · ${esc(o.table)}</b><div>${esc(o.guest)} · ${stamp(o.created)}</div><div class="ec-mini">${o.items.map(d=>`${d.qty} × ${esc(drinks.find(k=>k.id===d.id)?.name)}`).join(' · ')}</div></div><span class="ec-chip">${states[o.status]}</span></div>`).join(''):'<p>Sin pedidos pendientes en este turno.</p>';
    el('#ec-audit').innerHTML=now.audit.length?now.audit.slice(0,20).map(o=>`<div class="ec-record"><span>${esc(o.msg)}</span><small>${o.mode==='servicio'?'Servicio':'Ensayo'} · ${stamp(o.ts)}</small></div>`).join(''):'<p>Aún no hay movimientos.</p>';
    el('#toggle-open').textContent=now.manualOpen?'Pausar pedidos':'Reanudar pedidos';
    el('#toggle-open').disabled=now.now>=now.end&&now.mode==='servicio';
    el('#ec-tip').textContent=now.now>=now.end&&now.mode==='servicio'?'Servicio cerrado. Las entregas pendientes todavía se pueden completar.':now.mode==='prueba'?'Los pedidos de ensayo no pasan al servicio. Los cambios de inventario, carta y mesas sí se conservan.':'Los pedidos de servicio ya llegan a las barras.'
  }
  async function change(changes,redraw=true){await bus.call('settings',{changes});now=await api.snapshot();if(redraw)await open(screen);else refreshControl()}
  function control(panel){
    panel.innerHTML=`<div class="ec-between"><h1>Coordinación</h1><span class="ec-chip" id="ec-mode"></span></div><p id="ec-clock"></p>
    <div id="ec-sum" class="ec-dashboard"></div><section class="ec-card"><div class="ec-between"><h2>Equipos</h2><button class="ec-btn ec-small" id="toAccess">Conectar una tablet</button></div><div id="ec-status"></div></section>
    <div class="ec-col2"><section class="ec-card"><h2>Horario y pedidos</h2>
    <p>Del 31 dic. a las 10 p. m. al 1 ene. a las 7 a. m. · Hora de Venezuela</p>
    ${local?'':`<label class="ec-field">Turno<select id="timing"><option value="auto">Automático según la hora</option><option value="test">Mantener en ensayo</option><option value="live">Pasar a servicio ahora</option></select></label>`}
    <p id="ec-tip" class="ec-mini"></p><div class="ec-row"><button class="ec-btn ec-outline" id="toggle-open"></button><button class="ec-btn ec-pale" id="toOffer">Ver carta activa</button></div></section>
    <section class="ec-card"><h2>Control de la noche</h2><p>${now.check.length} de ${tasks.length} tareas marcadas. ${now.tables.length?`${now.tables.length} zonas en el plano.`:'Se admite escribir la mesa o zona al pedir.'}</p>
    <div class="ec-row"><button id="toShift" class="ec-btn ec-outline">Plan de servicio</button><button class="ec-btn ec-outline" id="toMap">Mesas y QR</button></div>
    ${central?'<p class="ec-mini">Guarda una copia antes de abrir, después del brindis y al cerrar. Para recuperarla necesitas la ficha privada.</p><button id="backup" class="ec-btn ec-pale">Guardar copia cifrada</button>':lan?'<p>El programa guarda cada cambio en la computadora de coordinación.</p>':'<p>Los cambios de demostración se guardan solo en este navegador.</p>'}</section></div>
    <section class="ec-card"><h2>Pedidos en curso</h2><div id="ec-row-orders" class="ec-table"></div></section>
    <section class="ec-card"><details><summary>Movimientos recientes</summary><div id="ec-audit" class="ec-table"></div></details></section>`;
    on('#toAccess',()=>open('accesos'));on('#toMap',()=>open('mesas'));on('#toShift',()=>open('turno'));on('#toOffer',()=>open('oferta'));
    on('#backup',async()=>api.download(`Copia-barras-${new Date().toISOString().slice(0,16).replace(/:/g,'-')}.json`,await bus.backup()));
    on('#toggle-open',async()=>{if(now.manualOpen&&!confirm('¿Pausar los pedidos nuevos en ambas barras?'))return;await change({open:!now.manualOpen},false)});
    if(!local){
     const t=el('#timing');t.value=now.timing;
     t.onchange=()=>guard(async()=>{const next=t.value;if(!confirm('¿Cambiar el turno en todas las pantallas? Cada turno mantiene su propia cola de pedidos.')){t.value=now.timing;return}await change({timing:next},false)})
    }
    refreshControl()
  }
  function rolePanel(panel){
    const tip=central?'En cada equipo abre su enlace y pega solo el código que le corresponde. Los dos accesos de inventario usan el mismo código. La ficha completa se queda aquí.':lan?'Escanea el QR desde un equipo conectado a la misma red privada y escribe el código de su función.':'Abre un acceso en otra pestaña de este mismo navegador para simular la atención.';
    panel.innerHTML=`<h1>Conectar equipos</h1><p>${tip}</p><section class="ec-card"><div id="ec-status">${roster()}</div></section>
    <section class="ec-card"><h2>Enlaces por función</h2>${access.map(v=>`<div class="ec-record"><div><b>${esc(roles[v]||'Solo cristalería')}</b><div class="ec-mini">${v==='pedir'?'Para quien toma el pedido':v==='inventario'?'Incluye las bebidas declaradas':v==='cristaleria'?'Con el código de inventario':v==='compras'?'Sin el inventario privado de licores':'Solo para el equipo asignado'}</div></div><div class="ec-row"><button type="button" class="ec-btn ec-outline ec-small" data-addr="${v}">Copiar enlace</button><button class="ec-btn ec-small" data-detail="${v}">${central?'QR y código':'Ver QR'}</button></div></div>`).join('')}</section>`;
    all('[data-addr]').forEach(b=>b.onclick=()=>guard(()=>tell(url(b.dataset.addr))));
    all('[data-detail]').forEach(b=>b.onclick=()=>guard(async()=>{
     const name=b.dataset.detail,key=Bridge.roleFor(name),raw=central?bus.profile.roles[key]:'',link=url(name),image=await makeQR(link);
     dialog(roles[name]||'Cristalería',`<img class="ec-qr" src="${image}" alt="QR del enlace de acceso"><a href="${esc(link)}" target="_blank" rel="noopener">Abrir pantalla en otra pestaña</a>
     ${raw?`<p>El QR contiene solo el enlace. Entrega el código únicamente a esta función.</p><div class="ec-codeline">${esc(raw.match(/.{1,7}/g).join(' · '))}</div><div class="ec-row" style="margin-top:12px"><button class="ec-btn" id="copyKey">Copiar código</button><button class="ec-btn ec-outline" id="copyAddr">Copiar enlace</button></div>`:''}`);
     function attach(id,text){const b=document.getElementById(id);if(b)b.onclick=async()=>{try{await copy(text);b.textContent='Copiado'}catch{b.textContent='Selecciona el texto'}}}
     attach('copyKey',raw);attach('copyAddr',link)
    }))
  }
  function offer(panel){
    const active=d=>!now.config.disabled.includes(d.id)&&(d.id!=='toronja'||now.config.tequila)&&(d.id!=='cuba'||now.config.cuba);
    panel.innerHTML=`<h1>Disponibilidad</h1><p>Marca las bebidas que se pueden pedir en las dos barras. Habilita la Toronja del Caney cuando tengas el tequila y el agua de toronja. Puedes desactivar una bebida agotada sin perder pedidos previos.</p>
    <section class="ec-card"><div class="ec-between"><h2>Carta del servicio</h2><span id="ec-active" class="ec-chip"></span></div>
    <div class="ec-toggle-list">${drinks.map(d=>`<label class="ec-check"><input data-drink="${esc(d.id)}" type="checkbox" ${active(d)?'checked':''}><span>${esc(d.name)}</span></label>`).join('')}</div>
    <p class="ec-mini">La carta pública general muestra las propuestas. Puedes copiar una versión solo con las bebidas activas después de guardar.</p><div class="ec-row"><button id="saveOffer" class="ec-btn">Guardar disponibilidad</button><button id="cartalink" class="ec-btn ec-outline">Copiar carta activa</button></div></section>`;
    function calc(){el('#ec-active').textContent=`${all('[data-drink]:checked').length} de ${drinks.length} activas`}
    all('[data-drink]').forEach(b=>b.onchange=()=>{calc();el('#cartalink').disabled=true});
    calc();
    on('#saveOffer',async()=>{const disabled=all('[data-drink]:not(:checked)').map(b=>b.dataset.drink);await change({disabled,cuba:!disabled.includes('cuba'),tequila:!disabled.includes('toronja')});toast('Carta actualizada en la central. Los equipos la recibirán al sincronizarse.')});
    on('#cartalink',()=>{const link=new URL(url('menu'));link.searchParams.set('carta',drinks.map(d=>active(d)?'1':'0').join(''));return tell(link.href,'Enlace de la carta activa copiado.')})
  }

  function shift(panel){
    let activeTab='all',undo=null,timer=null,rev=0;
    const done=()=>tasks.filter((_,i)=>now.check.includes(i)).length;
    const pending=new Set();
    panel.innerHTML=`<div class="ec-between"><h1>Plan de servicio</h1><button class="ec-btn ec-outline ec-noprint" id="printTasks">Imprimir</button></div>
     <p class="ec-mini">Horario propuesto en Venezuela. Toca cada tarea al terminarla.</p>
     ${central||lan?'<div class="ec-info" id="ec-toastplan">Consulta la reserva de brindis en Inventario.</div>':''}
     <div class="ec-shiftbar">
      <div class="ec-shiftmeter"><strong id="ec-completed" role="status"></strong><progress max="${tasks.length}" value="${done()}" aria-label="Avance del servicio"></progress></div>
      <nav class="ec-shifttabs ec-noprint" aria-label="Ver tareas">${[['all','Todas'],['pending','Pendientes'],['done','Listas']].map(([key,label])=>`<button data-shift="${key}" type="button">${label} <span></span></button>`).join('')}</nav>
     </div>
     <section class="ec-card ec-tasklist">${tasks.map(([time,title,description],i)=>`<label class="ec-check ec-task"><input type="checkbox" data-key="${i}" ${now.check.includes(i)?'checked':''}><span><small>${time}</small><strong>${title}</strong><span class="ec-mini">${description}</span></span></label>`).join('')}
     <div hidden id="ec-taskempty" class="ec-noprint"></div></section>
     <div id="ec-taskundo" class="ec-noprint" hidden><span role="status"></span><button type="button">Deshacer</button></div>`;
    const inputs=Array.from(panel.querySelectorAll('[data-key]')),tabs=Array.from(panel.querySelectorAll('[data-shift]'));
    const feedback=el('#ec-taskundo'),meter=el('.ec-shiftbar');
    function render(){
      const count=done(),totals={all:tasks.length,pending:tasks.length-count,done:count};
      meter.querySelector('progress').value=count;
      meter.querySelector('strong').textContent=`${count} de ${tasks.length} tareas listas`;
      for(const b of tabs){
       b.setAttribute('aria-pressed',activeTab===b.dataset.shift);
       b.querySelector('span').textContent=totals[b.dataset.shift]
      }
      for(const b of inputs){
       const id=Number(b.dataset.key),checked=now.check.includes(id);
       if(!pending.has(id))b.checked=checked;
       b.closest('label').hidden=activeTab!=='all'&&checked!==(activeTab==='done')
      }
      const empty=panel.querySelector('#ec-taskempty');empty.hidden=totals[activeTab]>0;
      empty.textContent=activeTab==='pending'?'¡Todas las tareas están listas!':'Todavía no hay tareas marcadas.'
    }
    function dismiss(){undo=null;feedback.hidden=true;clearTimeout(timer)}
    async function saveTask(b,target,reverse=false){
      const id=Number(b.dataset.key);
      if(pending.has(id))return;
      const operation=++rev;pending.add(id);b.disabled=true;dismiss();
      try{
       const result=await bus.call('check',{key:id,done:target});
       if(!panel.isConnected)return;
       if(operation===rev)now.check=result;
       else{now.check=now.check.filter(k=>k!==id);if(target)now.check.push(id)}
       if(!reverse&&operation===rev){
        undo={b,target};feedback.hidden=false;
        feedback.querySelector('span').textContent=(target?'Listo · ':'Pendiente · ')+tasks[id][1];
        timer=setTimeout(dismiss,6000)
       }
      }finally{pending.delete(id);b.disabled=false;if(panel.isConnected)render()}
    }
    for(const b of tabs)b.onclick=()=>{activeTab=b.dataset.shift;render();if(meter.getBoundingClientRect().top<0)meter.scrollIntoView({block:'start'})};
    for(const b of inputs)b.onchange=()=>guard(()=>saveTask(b,b.checked));
    feedback.querySelector('button').onclick=()=>{if(undo)guard(()=>saveTask(undo.b,!undo.target,true))};
    if(central||lan)guard(async()=>{const a=await api.refresh(),p=panel.querySelector('#ec-toastplan');if(!p||!panel.isConnected)return;const prosecco=a.find(x=>x.id==='mionetto'),zero=a.find(x=>x.id==='minalba');if(prosecco&&zero)p.textContent='Brindis a las 11:50 p. m. · Mionetto. '+prosecco.note+' Sin alcohol. '+zero.note});
    on('#printTasks',()=>{const previous=activeTab;activeTab='all';render();try{window.print()}finally{activeTab=previous;render()}});
    render();
    return ()=>clearTimeout(timer)
  }
  function mapEditor(panel){
    let tables=now.tables.map(t=>({...t})),selected=-1,changed=false,base=JSON.stringify(now.tables),moving=false;
    const tableUrl=t=>url('pedir',{table:t.name,bar:t.bar});
    panel.innerHTML=`<h1>Mesas y zonas</h1><p>Nombra cada mesa o zona y elige la barra más cercana. Arrastra los marcadores para seguir el croquis. Guarda el plano antes de imprimir los QR.</p>
     <section class="ec-card"><form id="ec-add" class="ec-add"><label class="ec-field">Mesa o zona<input id="tableName" maxlength="40" placeholder="Ej. Mesa 4 o lounge" autocomplete="off" required></label><label class="ec-field">Barra<select id="tableBar"><option value="eden">Edén</option><option value="caney">Caney</option></select></label><button type="submit" class="ec-btn" id="addBtn">Agregar mesa</button><button type="button" class="ec-btn ec-outline" id="stopEdit" hidden>Cancelar</button></form>
     <div id="ec-plan"></div><div class="ec-row" style="margin-top:18px"><button class="ec-btn" id="saveMap" disabled>Guardar plano</button><button class="ec-btn ec-outline" id="printQr">Imprimir QR</button><span class="ec-mini" id="ec-map-total"></span></div></section>
     <section class="ec-card" id="ec-table-list"></section>`;
    const field=el('#tableName'),bar=el('#tableBar'),save=el('#saveMap'),printer=el('#printQr');
    const changeStatus=()=>{changed=base!==JSON.stringify(tables);save.disabled=!changed;printer.disabled=changed||!tables.length;el('#ec-map-total').textContent=`${tables.length} zonas · ${changed?'Cambios sin guardar':'Plano guardado'}`;all('[data-qr],[data-url]').forEach(b=>b.disabled=changed)};
    function edit(i){selected=i;field.value=tables[i]?.name||'';bar.value=tables[i]?.bar||'eden';el('#addBtn').textContent=i===-1?'Agregar mesa':'Aplicar cambio';el('#stopEdit').hidden=i===-1;if(i!==-1)field.focus()}
    function draw(){
     el('#ec-plan').innerHTML=window.layoutMap(tables,'',false);
     el('#ec-table-list').innerHTML=tables.length?`<h2>Códigos por ubicación</h2><p>El QR abre el pedido con la mesa y barra sugeridas. El código de pedidos se comparte aparte.</p>${tables.map((t,i)=>`<div class="ec-record"><div><b>${esc(t.name)}</b><div>${barName(t.bar)}</div></div><div class="ec-row"><button class="ec-btn ec-outline ec-small" data-edit="${i}">Editar</button><button class="ec-btn ec-pale ec-small" data-url="${i}">Copiar enlace</button><button class="ec-btn ec-small" data-qr="${i}">QR</button><button class="ec-btn ec-danger ec-small" data-remove="${i}">Quitar</button></div></div>`).join('')}`:'<p>Al guardar la primera mesa podrás compartir su enlace o imprimir el código QR.</p>';
     changeStatus();
     all('[data-qr]').forEach(b=>b.onclick=()=>guard(async()=>{const t=tables[b.dataset.qr];dialog(t.name,`<p>Barra del ${barName(t.bar)}</p><img src="${await makeQR(tableUrl(t))}" alt="QR de la mesa" class="ec-qr"><a href="${esc(tableUrl(t))}" target="_blank" rel="noopener">Abrir pedido</a>`) }));
     all('[data-url]').forEach(b=>b.onclick=()=>guard(()=>tell(tableUrl(tables[b.dataset.url]))));
     all('[data-edit]').forEach(b=>b.onclick=()=>edit(Number(b.dataset.edit)));
     all('[data-remove]').forEach(b=>b.onclick=()=>{if(confirm('¿Quitar esta mesa del plano? Si había códigos impresos, retíralos.')){tables.splice(Number(b.dataset.remove),1);edit(-1);draw()}});
     all('[data-index]').forEach(marker=>{
      const i=Number(marker.dataset.index),pt=tables[i],area=el('.ec-zone');
      function move(x,y){pt.x=pos(Math.round(x*10)/10,13,87);pt.y=pos(Math.round(y*10)/10,11,89);marker.style.left=pt.x+'%';marker.style.top=pt.y+'%';changeStatus()}
      marker.onpointerdown=e=>{e.preventDefault();marker.setPointerCapture(e.pointerId);moving=i;marker.classList.add('chosen')};
      marker.onpointermove=e=>{if(moving!==i||!marker.hasPointerCapture(e.pointerId))return;const r=area.getBoundingClientRect();move(100*(e.clientX-r.left)/r.width,100*(e.clientY-r.top)/r.height)};
      marker.onpointerup=marker.onlostpointercapture=()=>{moving=null;marker.classList.remove('chosen')};
      marker.onkeydown=e=>{const dirs={ArrowLeft:[-2,0],ArrowRight:[2,0],ArrowUp:[0,-2],ArrowDown:[0,2]},d=dirs[e.key];if(d){e.preventDefault();move(pt.x+d[0],pt.y+d[1])}}
     })
    }
    el('#ec-add').onsubmit=e=>{
     e.preventDefault();const name=field.value.trim().replace(/\s+/g,' ');if(!name||tables.some((t,i)=>i!==selected&&t.name.toLowerCase()===name.toLowerCase()))return toast('Elige un nombre de mesa diferente.');
     if(selected>=0)Object.assign(tables[selected],{name,bar:bar.value});else{const n=tables.length;tables.push({name,bar:bar.value,x:14+24*(n%4),y:14+24*(Math.floor(n/4)%4),id:Bridge.uid()})}
     edit(-1);draw()
    };
    on('#stopEdit',()=>edit(-1));
    on('#saveMap',async()=>{save.disabled=true;try{now.tables=await bus.call('tables',{tables,base});tables=now.tables.map(t=>({...t}));base=JSON.stringify(tables);edit(-1);draw();toast('Plano guardado. Las ubicaciones ya están disponibles en pedidos.')}finally{changeStatus()}});
    on('#printQr',async()=>{
     const sheet=document.createElement('section');sheet.id='qr-print';sheet.className='ec-page';const cards=await Promise.all(tables.map(async t=>`<section><h3>${esc(t.name)} · ${barName(t.bar)}</h3><img class="ec-qr" alt="QR de la mesa" src="${await makeQR(tableUrl(t))}"><div>Escanea para pedir. Solicita el código al mesonero.</div></section>`));
     sheet.innerHTML=`<h2>Edén y Caney · ${local?'Demostración':'31 de diciembre'}</h2><div class="ec-locations">${cards.join('')}</div>`;main.append(sheet);document.body.classList.add('ec-print-qr');
     await Promise.all(Array.from(sheet.querySelectorAll('img')).map(img=>img.decode().catch(()=>null)));const finish=()=>{sheet.remove();document.body.classList.remove('ec-print-qr')};window.addEventListener('afterprint',finish,{once:true});window.print()
    });
    draw();return ()=>!changed||confirm('¿Salir del plano sin guardar los cambios?')
  }
  let mayLeave=null;
  async function open(name){
   if(mayLeave&&!mayLeave())return;mayLeave=null;
   const num=++renderNum;dispose?.();dispose=null;
   now=await api.snapshot();if(dead||num!==renderNum)return;screen=name;
   main.innerHTML=`<div class="ec-page ${inventoryViews.includes(name)?'ec-admin-stock':''}">${nav()}<div id="ec-panel"></div></div>`;
   const panel=el('#ec-panel');
   all('[data-sub]').forEach(b=>b.onclick=()=>guard(()=>open(b.dataset.sub)));
   if(screen==='control')control(panel);
   if(screen==='accesos')rolePanel(panel);
   if(screen==='oferta')offer(panel);
   if(screen==='turno')dispose=shift(panel);
   if(screen==='mesas')mayLeave=mapEditor(panel);
   if(inventoryViews.includes(name)){
     await api.refresh();if(dead||num!==renderNum)return;
     dispose=window.mountSupplies(panel,screen,api)
   }
  }
  await open(initial);
  async function tick(){
    if(dead||running||!['control','accesos'].includes(screen)||document.visibilityState==='hidden')return;
    running=true;try{now=await api.snapshot();if(screen==='control')refreshControl();else if(el('#ec-status'))el('#ec-status').innerHTML=roster()}catch(e){if(el('#ec-status'))el('#ec-status').textContent=e.message}finally{running=false}
  }
  const timer=setInterval(tick,3000);document.addEventListener('visibilitychange',tick);
  return ()=>{dead=true;clearInterval(timer);dispose?.();document.removeEventListener('visibilitychange',tick)}
 }
})();

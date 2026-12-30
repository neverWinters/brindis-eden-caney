(function () {
  'use strict';
  const titles = { eden: 'Bar del Edén', caney: 'Bar del Caney', entregas: 'Entregas' };
  const areas = { eden: 'Edén', caney: 'Caney' };
  const statusNames = { nuevo: 'Nuevo', preparando: 'En preparación', listo: 'Listo', camino: 'En camino', entregado: 'Entregado', cancelado: 'Cancelado' };
  const paths = {
    sonido: 'M3 10h4l5-5v14l-5-5H3z M16 8a6 6 0 0 1 0 8 M19 5a10 10 0 0 1 0 14',
    silencio: 'M3 10h4l5-5v14l-5-5H3z M16 9l6 6 M16 15l6-6',
    pantalla: 'M9 4H4v5 M15 4h5v5 M9 20H4v-5 M15 20h5v-5',
    salir: 'M4 9h5V4 M15 4v5h5 M9 20v-5H4 M15 20v-5h5',
    refrescar: 'M20 10a8.3 8.3 0 1 0-1.2 7 M20 4v6h-6',
    receta: 'M4 4a12 12 0 0 1 8 2 12 12 0 0 1 8-2v15a12 12 0 0 0-8 2 12 12 0 0 0-8-2z M12 6v15',
    mapa: 'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0z M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0z',
    cerrar: 'M5 5l14 14M19 5L5 19',
    buscar: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0z M15 15l6 6'
  };
  let nextId = 0;
  function node(tag, cls, text) {
    const el = document.createElement(tag);
    if (cls) el.className = cls.split(' ').map(s => 'ba-' + s).join(' ');
    if (text != null) el.textContent = String(text);
    return el;
  }
  function icon(key) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('class', 'ba-icon');
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', paths[key]);
    svg.append(path);
    return svg;
  }
  function btn(text, cls, click, sym, iconOnly) {
    const el = node('button', 'btn ' + cls);
    el.type = 'button';
    if (sym) el.append(icon(sym));
    if (iconOnly) {
      el.setAttribute('aria-label', text);
      el.title = text;
    } else el.append(document.createTextNode(text));
    el.addEventListener('click', click);
    return el;
  }
  const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many);
  const normalize = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const time = ms => new Date(ms).toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Caracas' });
  function elapsed(ms, clockDelta) {
    const m = Math.max(0, Math.floor((Date.now() + clockDelta - Number(ms)) / 60000));
    return m >= 60 ? Math.floor(m / 60) + ' h ' + (m % 60) + ' min' : (m ? m + ' min' : '< 1 min');
  }
  function fallbackPlace(order) {
    const label = String(order.table || '').trim();
    return /^\d+$/.test(label) ? 'Mesa ' + label : label || 'Retiro en barra';
  }
  const ticket = o => '#' + String(o.num).padStart(2, '0');
  const closed = o => o.status === 'entregado' || o.status === 'cancelado';
  const portions = o => o.items.reduce((n, i) => n + Number(i.qty), 0);
  window.mountBarra = function mountBarra(root, view, api) {
    const dispatch = view === 'entregas';
    const menu = new Map(api.drinks.map(d => [d.id, d]));
    let tables = [], clockDelta = 0;
    const findTable = o => tables.find(t => String(t.name).trim().toLowerCase() === String(o.table).trim().toLowerCase())
      || tables.find(t => String(t.id) === String(o.table));
    const place = o => findTable(o)?.name || fallbackPlace(o);
    async function showMap(o) {
      if (!findTable(o)) return;
      try {
        if (document.fullscreenElement === app) await document.exitFullscreen();
        if (live) await api.showMap(o);
      } catch { toast('No se pudo mostrar la ubicación.'); }
    }
    const key = 'ba-' + (++nextId);
    const app = node('section', 'app');
    const cards = new Map(), tabs = new Map();
    const statuses = dispatch ? ['listo', 'camino'] : ['nuevo', 'preparando', 'listo', 'camino'];
    const arrival = dispatch ? 'listo' : 'nuevo';
    const hasAlcohol = o => o.items.some(item => menu.get(item.id)?.alcohol === true);
    const unknown = o => o.items.some(item => typeof menu.get(item.id)?.alcohol !== 'boolean');
    let live = true, filter = 'activos', mode, connected = false, last = 0, refreshId = 0;
    let data = [], selected = null, saving = false, polling = false, audio, sound = false, lastRunner = '';
    let notified = new Set(), pollingTimeout, updateTimeout;
    const allButtons = new Set();
    const toast = str => { if (live && api.toast) api.toast(str); };
    const header = node('div', 'top');
    const intro = node('div', 'intro');
    const heading = node('h1', 'title', titles[view]);
    const stats = node('p', 'summary', 'Consultando pedidos…');
    intro.append(heading, stats);
    const tools = node('div', 'tools');
    const audioBtn = btn('Sonido', 'tool', toggleSound, 'silencio');
    audioBtn.setAttribute('aria-pressed', 'false');
    audioBtn.title = 'Activar sonido de nuevos pedidos';
    const recipeBtn = btn('Recetario', 'tool', () => showRecipe(), 'receta');
    const full = btn('Pantalla completa', 'tool square', toggleFull, 'pantalla', true);
    full.hidden = !(document.fullscreenEnabled && app.requestFullscreen);
    const refresh = btn('Actualizar pedidos', 'tool square', () => sync(), 'refrescar', true);
    tools.append(recipeBtn, audioBtn, full, refresh);
    header.append(intro, tools);
    const connection = node('div', 'connection');
    const network = node('span', 'network', 'Conectando…');
    const closedNote = node('span', 'paused', 'Recepción pausada. Atiende los pedidos pendientes.');
    closedNote.hidden = true;
    connection.append(network, closedNote);
    const warning = node('div', 'warning');
    warning.setAttribute('role','alert');
    warning.hidden = true;
    const finder = node('div', 'finder');
    const field = node('div', 'field');
    const search = node('input', 'search');
    search.type = 'search';
    search.setAttribute('aria-label', 'Buscar por número, ubicación, nombre, mesonero o bebida');
    function searchHint() {
      const width = field.clientWidth;
      search.placeholder = width < 246 ? 'Buscar' : width < 416 ? 'Pedido, mesa o nombre' :
        'Pedido, mesa, nombre, mesonero o bebida';
    }
    search.autocomplete = 'off';
    search.addEventListener('input', render);
    field.append(icon('buscar'), search);
    const zone = node('select', 'zone');
    zone.setAttribute('aria-label', 'Filtrar por barra');
    for (const [val, label] of [['', 'Ambas barras'], ['eden', 'Edén'], ['caney', 'Caney']]) {
      const op = node('option', '', label);
      op.value = val;
      zone.append(op);
    }
    zone.addEventListener('change', render);
    finder.append(field);
    if (dispatch) finder.append(zone);
    const filters = node('div', 'filters' + (dispatch ? ' courier' : ''));
    filters.setAttribute('role', 'group');
    filters.setAttribute('aria-label', 'Pedidos por estado');
    const names = { activos: 'Activos', nuevo: 'Nuevos', preparando: 'Preparando', listo: 'Listos', camino: 'En camino', historial: dispatch ? 'Entregados' : 'Historial' };
    for (const val of ['activos', ...statuses, 'historial']) {
      const item = btn(names[val], 'filter', () => {
        filter = val;
        if (val === 'activos' || val === arrival) clearNotice();
        render();
      });
      const count = node('span', 'count', '0');
      item.append(count);
      item.setAttribute('aria-pressed', String(val === filter));
      tabs.set(val, {item, count});
      filters.append(item);
    }
    const notice = node('div', 'notice');
    const see = btn('Ver pedidos', 'show', () => {
      search.value = ''; zone.value = ''; filter = arrival;
      const firstId = notified.values().next().value;
      clearNotice(); render();
      cards.get(firstId)?.el.scrollIntoView({ block: 'center' });
    });
    const dismiss = btn('Ocultar aviso', 'square dismiss', clearNotice, 'cerrar', true);
    notice.setAttribute('role', 'status'); notice.hidden = true;
    notice.append(see, dismiss);
    const empty = node('div', 'empty');
    const emptyHeading = node('h2', 'empty-heading');
    const emptyHint = node('p', 'empty-hint');
    const reset = btn('Ver todos los activos', 'secondary', () => {
      search.value = ''; zone.value = ''; filter = 'activos'; render();
    });
    empty.append(emptyHeading, emptyHint, reset);
    empty.hidden = true;
    const list = node('div', 'list');
    list.setAttribute('aria-label', 'Lista de pedidos');
    const dialog = node('dialog', 'dialog');
    dialog.setAttribute('aria-labelledby',key + '-title');
    const modal = node('div', 'modal');
    const exit = btn('Cerrar', 'tool square', close, 'cerrar', true);
    const title = node('h2', 'dialog-title');
    title.id = key + '-title';
    const modalHead = node('div', 'modal-head');
    modalHead.append(title, exit);
    const body = node('div', 'modal-body');
    const alert = node('div', 'problem');
    alert.setAttribute('role','alert'); alert.hidden = true;
    modal.append(modalHead, body, alert);
    dialog.append(modal);
    dialog.addEventListener('cancel', e => { e.preventDefault(); close(); });
    app.append(header, connection, warning, finder, filters, notice, list, empty, dialog);
    root.replaceChildren(app);
    searchHint();
    window.addEventListener('resize',searchHint);
    function clearNotice() {
      notified.clear(); notice.hidden = true;
    }
    function setNetwork(ok) {
      connected = ok;
      if (ok) last = Date.now() + clockDelta;
      network.textContent = ok ? 'Actualizado a las ' + time(last) : 'Sin conexión';
      network.classList.toggle('ba-down', !ok);
      warning.hidden = ok;
      warning.textContent = ok ? '' : (last ? 'Última actualización a las ' + time(last) + '. ' : '') +
        'Reintentando conexión. Los cambios están pausados.';
      setLocks();
    }
    function setLocks() {
      for (const b of allButtons) b.disabled = saving || !connected;
      exit.disabled = saving;
      if (!selected) return;
      selected.submit.disabled = saving || !connected || (selected.check && !selected.check.checked) || selected.invalid;
      if (selected.input) selected.input.disabled = saving;
      if (selected.check) selected.check.disabled = saving;
      if (!connected) {
        alert.textContent = 'Sin conexión. Espera a que se recupere para confirmar.';
        alert.hidden = false;
      } else if (alert.textContent.startsWith('Sin conexión.')) {
        alert.textContent = ''; alert.hidden = true;
      }
    }
    async function toggleFull() {
      try {
        if (document.fullscreenElement === app) await document.exitFullscreen();
        else await app.requestFullscreen();
      } catch { toast('Este navegador no permite pantalla completa.'); }
    }
    function displayFull() {
      const on = document.fullscreenElement === app;
      const label = on ? 'Salir de pantalla completa' : 'Pantalla completa';
      full.setAttribute('aria-label', label); full.title = label;
      full.replaceChildren(icon(on ? 'salir' : 'pantalla'));
    }
    function chime() {
      if (!audio || !sound || audio.state !== 'running') return;
      try {
        [659, 880].forEach((freq, idx) => {
          const osc = audio.createOscillator(), gain = audio.createGain();
          const at = audio.currentTime + idx * .14;
          osc.frequency.value = freq;
          gain.gain.setValueAtTime(.0001, at);
          gain.gain.exponentialRampToValueAtTime(.095, at + .015);
          gain.gain.exponentialRampToValueAtTime(.0001, at + .24);
          osc.connect(gain).connect(audio.destination);
          osc.start(at); osc.stop(at + .27);
        });
      } catch { toast('No se pudo emitir el aviso sonoro.'); }
    }
    async function toggleSound() {
      try {
        if (!sound) {
          const Context = window.AudioContext || window.webkitAudioContext;
          if (!Context) throw new Error();
          if (!audio) audio = new Context();
          await audio.resume();
          if (!live) return;
          if (audio.state !== 'running') throw new Error();
        }
        sound = !sound;
        audioBtn.replaceChildren(icon(sound ? 'sonido' : 'silencio'), document.createTextNode(sound ? 'Sonido activo' : 'Sonido'));
        audioBtn.setAttribute('aria-pressed', String(sound));
        audioBtn.title = sound ? 'Silenciar avisos' : 'Activar sonido de nuevos pedidos';
        if (sound) chime();
      } catch { toast('No se pudo activar el sonido. Los avisos visuales siguen disponibles.'); }
    }
    function tagFor(d) {
      if (typeof d?.alcohol !== 'boolean') return node('span', 'badge caution', 'Verificar bebida');
      return node('span', 'badge ' + (d.alcohol ? 'alcohol' : 'zero'), d.alcohol ? 'Con alcohol' : 'Sin alcohol');
    }
    function lines(o, links) {
      const ul = node('ul', 'items');
      for (const item of o.items) {
        const d = menu.get(item.id);
        const li = node('li', 'line');
        const desc = node('div', 'desc');
        desc.append(node('span', 'name', d?.name || item.id), tagFor(d));
        li.append(node('span', 'qty', item.qty + '×'), desc);
        if (d && links) li.append(btn('Receta de ' + d.name, 'recipe square', () => showRecipe(d), 'receta', true));
        ul.append(li);
      }
      return ul;
    }
    function card(o) {
      const el = node('article', 'order s-' + o.status);
      el.setAttribute('aria-label', 'Pedido ' + ticket(o) + ', ' + place(o) + ', ' + statusNames[o.status]);
      const top = node('div', 'order-top');
      const code = node('strong', 'code', ticket(o));
      const age = node('span', 'age');
      age.title = 'Recibido a las ' + time(o.created);
      top.append(code, node('span', 'state', statusNames[o.status]), age);
      const block = node('div', 'order-body');
      const context = node('div', 'context');
      context.append(node('span', 'bar', areas[o.bar]), node('span', 'when', time(o.created)));
      const spot = node('div', 'spot');
      const where = node('div','where');
      where.append(node('h2', 'place', place(o)), node('p', 'guest', o.guest));
      spot.append(where);
      if (typeof api.showMap === 'function' && findTable(o)) {
        const map = btn('Ver mapa', 'map', () => showMap(o), 'mapa');
        map.setAttribute('aria-label', 'Ver mapa de ' + place(o));
        spot.append(map);
      }
      block.append(context, spot, lines(o,true));
      if (o.note) block.append(node('p', 'note', o.note));
      if (o.runner) block.append(node('p', 'runner', 'Mesonero · ' + o.runner));
      if (o.status === 'cancelado' && o.reason) block.append(node('p', 'note', 'Motivo · ' + o.reason));
      const invalid = unknown(o) || (hasAlcohol(o) && o.adult !== true);
      if (invalid && !closed(o)) block.append(node('p', 'problem', 'Revisa el pedido. No se puede verificar la bebida o la mayoría de edad.'));
      el.append(top, block);
      const buttons = [];
      function action(label, next, css, confirm) {
        const b = btn(label, css, () => {
          if (saving || !connected) return;
          if (confirm) ask(o, next);
          else save(o, next, {});
        });
        b.dataset.action = next;
        if (next !== 'cancelado' && invalid) b.disabled = true;
        else allButtons.add(b);
        buttons.push(b);
      }
      if (!dispatch && o.status === 'nuevo') action('Empezar a preparar', 'preparando', 'primary');
      if (!dispatch && o.status === 'preparando') action('Marcar listo', 'listo', 'primary');
      if (!dispatch && ['nuevo','preparando'].includes(o.status)) action('Cancelar pedido', 'cancelado', 'cancel', true);
      if (o.status === 'listo') {
        action(dispatch ? 'Recoger pedido' : 'Asignar mesonero', 'camino', 'primary', true);
        if (!dispatch) action('Entrega directa en barra', 'entregado', 'secondary', true);
      }
      if (o.status === 'camino' && dispatch) action('Confirmar entrega', 'entregado', 'primary', true);
      if (buttons.length) {
        const bottom = node('div', 'actions');
        bottom.append(...buttons); el.append(bottom);
      }
      return { el, buttons, age };
    }
    function render() {
      if (!live) return;
      const term = normalize(search.value);
      const matched = data.filter(o => {
        if (zone.value && o.bar !== zone.value) return false;
        if (!term) return true;
        return normalize([ticket(o), place(o), o.guest, o.runner, areas[o.bar], ...o.items.map(it => menu.get(it.id)?.name || it.id)].join(' ')).includes(term);
      });
      const active = matched.filter(o => !closed(o));
      for (const [name, t] of tabs) {
        const count = name === 'activos' ? active.length : name === 'historial' ? matched.length - active.length : matched.filter(o => o.status === name).length;
        if (t.count.textContent !== String(count)) t.count.textContent = count;
        t.item.setAttribute('aria-pressed', String(filter === name));
      }
      const orders = filter === 'activos' ? active : matched.filter(o => filter === 'historial' ? closed(o) : o.status === filter);
      orders.sort((a,b) => (filter === 'historial' ? b.updated - a.updated : a.created - b.created) || a.num - b.num);
      const total = orders.reduce((n,o) => n + portions(o), 0);
      const fields = [plural(orders.length, 'pedido', 'pedidos'), plural(total, 'bebida', 'bebidas')];
      if (orders.length && filter !== 'historial') fields.push('Mayor espera ' + elapsed(orders[0].created, clockDelta));
      stats.textContent = last ? fields.join(' · ') : 'Esperando conexión';
      const visible = new Set(orders.map(o => o.id));
      const focus = document.activeElement;
      const focused = Array.from(cards.entries()).find(([, c]) => c.el.contains(focus));
      const anchor = Array.from(list.children).find(c => visible.has(c.dataset.key) && c.getBoundingClientRect().bottom > 0);
      const prevTop = anchor?.getBoundingClientRect().top;
      const hadScroll = document.fullscreenElement === app ? app.scrollTop : window.scrollY;
      const drop = c => { c.buttons.forEach(b => allButtons.delete(b)); c.el.remove(); };
      for (const [id, c] of cards) {
        if (!visible.has(id)) { drop(c); cards.delete(id); }
      }
      orders.forEach((o, idx) => {
        const signature = JSON.stringify([o,findTable(o)?.id,place(o)]);
        let c = cards.get(o.id);
        if (!c || c.signature !== signature) {
          if (c) drop(c);
          c = card(o); c.signature = signature;
          c.el.dataset.key = String(o.id);
          cards.set(o.id, c);
          if (notified.has(o.id)) c.el.classList.add('ba-arrived');
        }
        const age = closed(o) ? time(o.updated) : elapsed(o.created, clockDelta);
        if (c.age.textContent !== age) c.age.textContent = age;
        const cur = list.children[idx];
        if (cur !== c.el) list.insertBefore(c.el, cur || null);
      });
      setLocks();
      if (focused && !focus.isConnected && !dialog.open) {
        const replacement = cards.get(focused[0])?.buttons.find(b => b.dataset.action === focus.dataset.action);
        (replacement || tabs.get(filter).item).focus({ preventScroll: true });
      }
      if (anchor?.isConnected && hadScroll > 0) {
        const delta = anchor.getBoundingClientRect().top - prevTop;
        if (Math.abs(delta) > 1) {
          if (document.fullscreenElement === app) app.scrollTop += delta;
          else window.scrollBy(0,delta);
        }
      }
      empty.hidden = !!orders.length || !last;
      if (!orders.length && last) {
        const narrowed = term || zone.value || filter !== 'activos';
        emptyHeading.textContent = narrowed ? 'No hay pedidos con este filtro' : dispatch ? 'Sin entregas pendientes' : 'Sin pedidos pendientes';
        emptyHint.textContent = narrowed ? 'Prueba otra búsqueda o cambia de estado.' :
          dispatch ? 'Los pedidos aparecerán cuando estén listos en cualquiera de las barras.' : 'Los nuevos pedidos aparecerán aquí automáticamente.';
        reset.hidden = !narrowed;
      }
    }
    function close() {
      if (saving) return;
      selected = null;
      if (dialog.open) dialog.close();
      body.replaceChildren();
      alert.hidden = true; alert.textContent = '';
    }
    function openDialog(label) {
      title.textContent = label;
      dialog.showModal();
      dialog.scrollTop = 0;
    }
    function recipeBlock(d) {
      const box = node('div', 'method');
      box.append(tagFor(d));
      for (const [label, val] of [['Vaso', d.glass], ['Ingredientes', d.ingredients], ['Preparación', d.recipe], ['Decoración', d.garnish]]) {
        if (!val) continue;
        box.append(node('h3', 'subhead', label), node('p', 'detail', val));
      }
      return box;
    }
    function showRecipe(d) {
      if (dialog.open || saving) return;
      if (d) {
        body.append(recipeBlock(d));
        openDialog(d.name);
        return;
      }
      const recipes = node('div', 'recipes');
      for (const drink of menu.values()) {
        const pane = node('details', 'recipe-pane');
        pane.append(node('summary', 'recipe-name', drink.name), recipeBlock(drink));
        recipes.append(pane);
      }
      body.append(recipes); openDialog('Recetario');
    }
    function ask(o, next) {
      if (dialog.open || saving || !connected) return;
      const current = data.find(item => item.id === o.id);
      if (!current || current.status !== o.status) { toast('Este pedido ya cambió.'); return; }
      const cancel = next === 'cancelado', collect = next === 'camino';
      const direct = !collect && !cancel && o.status === 'listo';
      const heading = cancel ? 'Cancelar' : collect ? 'Recoger' : direct ? 'Entrega en barra' : 'Entregar';
      const form = node('form', 'form');
      form.append(node('p','destination', [areas[o.bar], place(o), o.guest].filter(Boolean).join(' · ')), lines(o,false));
      if (o.note) form.append(node('p','note',o.note));
      if (o.runner) form.append(node('p','runner','Mesonero · ' + o.runner));
      let input, check;
      if (collect || cancel) {
        const label = node('label','label',collect ? 'Nombre del mesonero' : 'Motivo de la cancelación');
        input = node('input','input');
        input.id = key + '-input';
        input.type = 'text'; input.autocomplete = 'off'; input.required = true;
        input.maxLength = collect ? 40 : 120;
        input.placeholder = collect ? 'Quién retira el pedido' : 'Escribe el motivo';
        input.addEventListener('input', () => input.setCustomValidity(''));
        label.htmlFor = input.id;
        form.append(label,input);
        if (collect && lastRunner) {
          form.append(btn('Usar ' + lastRunner, 'previous', () => {
            input.value = lastRunner; input.setCustomValidity(''); input.focus();
          }));
        }
        if (collect && hasAlcohol(o)) form.append(node('p', 'reminder', 'Verifica la mayoría de edad al entregar bebidas con alcohol.'));
        if (cancel) form.append(node('p','reminder','Al confirmar, el pedido saldrá de la cola de preparación.'));
      } else {
        if (hasAlcohol(o)) {
          const label = node('label','check');
          check = node('input', 'tick'); check.type = 'checkbox'; check.required = true;
          check.addEventListener('change',setLocks);
          label.append(check, node('span','check-text','Verifiqué que cada persona que recibe una bebida con alcohol es mayor de edad.'));
          form.append(label);
        } else {
          form.append(node('p', 'reminder', 'Confirma el nombre y la ubicación antes de entregar el pedido.'));
        }
      }
      const submit = node('button','btn ' + (cancel ? 'danger' : 'primary'),
        cancel ? 'Confirmar cancelación' : collect ? 'Confirmar recogida' : direct ? 'Confirmar entrega en barra' : 'Pedido entregado');
      submit.type = 'submit';
      form.append(submit);
      form.addEventListener('submit', e => {
        e.preventDefault();
        if (saving || !connected || !selected || (check && !check.checked)) return;
        const value = input?.value.trim();
        if (input && !value) {
          input.setCustomValidity(collect ? 'Falta el nombre del mesonero.' : 'Falta el motivo de la cancelación.');
          input.reportValidity(); return;
        }
        const fields = collect ? { runner: value } : cancel ? { reason: value } : check ? { adultChecked: true } : {};
        save(o, next, fields);
      });
      selected = { order: o, input, check, submit, invalid: false };
      body.append(form);
      setLocks();
      openDialog(heading + ' ' + ticket(o));
      if (input) input.focus({ preventScroll: true });
    }
    function validateModal() {
      if (!selected || saving) return;
      const o = selected.order;
      const item = data.find(row => row.id === o.id);
      if (!item || item.status !== o.status || item.updated !== o.updated) {
        selected.invalid = true;
        selected.submit.disabled = true;
        alert.textContent = 'Otra persona actualizó este pedido. Cierra esta ventana y revisa la lista antes de continuar.';
        alert.hidden = false;
      }
    }
    function receive(snapshot) {
      const swapped = mode != null && mode !== snapshot.mode;
      if (swapped) {
        close(); clearNotice(); lastRunner = '';
        search.value = ''; zone.value = ''; filter = 'activos';
      }
      const before = new Set(data.filter(o => o.status === arrival).map(o => o.id));
      mode = snapshot.mode;
      tables = Array.isArray(snapshot.tables) ? snapshot.tables : [];
      clockDelta = Number.isFinite(snapshot.now) ? snapshot.now - Date.now() : 0;
      data = snapshot.orders.filter(o => areas[o.bar] && (dispatch ? statuses.includes(o.status) || o.status === 'entregado' : o.bar === view && (statuses.includes(o.status) || closed(o))));
      const waiting = new Set(data.filter(o => o.status === arrival).map(o => o.id));
      for (const id of notified) if (!waiting.has(id)) notified.delete(id);
      if (last && !swapped) {
        let fresh = false;
        for (const id of waiting) {
          if (!before.has(id)) { notified.add(id); fresh = true; }
        }
        if (fresh) chime();
      }
      if (notified.size) {
        const label = dispatch ? plural(notified.size,'pedido listo para recoger','pedidos listos para recoger') :
          plural(notified.size,'pedido nuevo','pedidos nuevos');
        if (see.textContent !== label + ' · Ver') see.textContent = label + ' · Ver';
        notice.hidden = false;
      } else clearNotice();
      closedNote.hidden = snapshot.config?.open !== false;
      setNetwork(true);
      validateModal(); render();
    }
    async function save(o, next, fields) {
      if (saving || !connected || selected?.invalid || !live) return;
      const current = data.find(row => row.id === o.id);
      if (!current || current.status !== o.status || current.updated !== o.updated) {
        toast('El pedido ha cambiado. Revisa su estado.'); validateModal(); return;
      }
      if (next === 'entregado' && (unknown(o) || (hasAlcohol(o) && (!o.adult || fields.adultChecked !== true)))) return;
      saving = true;
      ++refreshId;
      polling = false;
      clearTimeout(pollingTimeout);
      setLocks();
      if (selected) selected.submit.textContent = 'Guardando…';
      const payload = { mode, id: o.id, from: o.status, status: next, ...fields };
      try {
        const result = await Promise.race([api.update(payload), new Promise((_,reject) => {
          updateTimeout = setTimeout(() => reject(new Error('Sin respuesta. Revisa la lista antes de repetir el cambio.')), 14000);
        })]);
        if (!live) return;
        if (result instanceof Error) throw result;
        if (!result || result.id !== o.id || result.status !== next) throw new Error('Respuesta incompleta. Verifica el pedido.');
        if (fields.runner) lastRunner = fields.runner;
        data = data.map(row => row.id === o.id ? result : row)
          .filter(row => !dispatch || statuses.includes(row.status) || row.status === 'entregado');
        if (next !== arrival) notified.delete(o.id);
        if (!notified.size) clearNotice();
        saving = false;
        close(); render();
        toast(ticket(o) + ' · ' + statusNames[next]);
      } catch (err) {
        if (!live) return;
        const error = err?.message || 'No se pudo aplicar el cambio.';
        saving = false;
        setNetwork(false);
        if (selected) {
          selected.submit.textContent = next === 'cancelado' ? 'Confirmar cancelación' : next === 'camino' ? 'Confirmar recogida' : 'Confirmar entrega';
          alert.textContent = error; alert.hidden = false;
        }
        toast(error);
      } finally {
        clearTimeout(updateTimeout);
        if (live) {
          saving = false; setLocks(); sync();
        }
      }
    }
    async function sync() {
      if (!live || saving || polling) return;
      const current = ++refreshId;
      polling = true;
      refresh.setAttribute('aria-busy','true');
      try {
        const response = await Promise.race([api.snapshot(), new Promise((_,reject) => {
          pollingTimeout = setTimeout(() => reject(new Error('Timeout')), 11000);
        })]);
        if (!live || current !== refreshId) return;
        if (!response || !Array.isArray(response.orders)) throw new Error('Sin datos');
        receive(response);
      } catch {
        if (live && current === refreshId) setNetwork(false);
      } finally {
        if (current === refreshId) {
          clearTimeout(pollingTimeout);
          polling = false;
          refresh.removeAttribute('aria-busy');
        }
      }
    }
    function onOffline() {
      refreshId++; clearTimeout(pollingTimeout); polling = false;
      refresh.removeAttribute('aria-busy'); setNetwork(false);
    }
    function onVisible() { if (!document.hidden) sync(); }
    document.addEventListener('fullscreenchange',displayFull);
    document.addEventListener('visibilitychange',onVisible);
    window.addEventListener('online',sync);
    window.addEventListener('offline',onOffline);
    const timer = setInterval(sync,4000);
    sync();
    return function dispose() {
      live = false; ++refreshId;
      clearInterval(timer); clearTimeout(pollingTimeout); clearTimeout(updateTimeout);
      document.removeEventListener('fullscreenchange',displayFull);
      document.removeEventListener('visibilitychange',onVisible);
      window.removeEventListener('resize',searchHint);
      window.removeEventListener('online',sync);
      window.removeEventListener('offline',onOffline);
      if (document.fullscreenElement === app) document.exitFullscreen().catch(() => {});
      if (dialog.open) dialog.close();
      if (audio && audio.state !== 'closed') audio.close().catch(() => {});
      allButtons.clear(); cards.clear(); app.remove();
    };
  };
})();

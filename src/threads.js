// Tablero de hilos: los personajes clavados en un corcho de noche, se arrastran y se unen con un hilo
const W = 104, H = 118;
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const uid = () => Math.random().toString(36).slice(2, 10);

export function createThreads({ project, save, picture, types, colour }) {
  let host = null, picked = null, other = null, editing = null, drag = null;
  const people = () => (project().cards || []).filter(c => c.kind === 'Personaje' && c.name.trim());
  const name = id => people().find(c => c.id === id)?.name || '?';

  // los nuevos se colocan en la primera casilla libre, sin pisar a nadie
  function places() {
    const p = project(), at = p.board ||= {}, cols = Math.max(2, Math.floor((host.clientWidth - 12) / (W + 26)));
    for (const k of people()) {
      if (at[k.id]) continue;
      for (let i = 0; ; i++) {
        const x = 12 + (i % cols) * Math.floor((host.clientWidth - 12) / cols), y = 20 + Math.floor(i / cols) * (H + 62) + (i % 2) * 26;
        if (Object.values(at).every(q => Math.abs(q[0] - x) >= W || Math.abs(q[1] - y) >= H)) { at[k.id] = [x, y]; break; }
      }
    }
    return at;
  }

  function threads(at) {
    const seen = {}, rel = (project().relations || []).map((r, i) => ({ ...r, i })).filter(r => people().some(c => c.id === r.a) && people().some(c => c.id === r.b));
    return rel.map(r => {
      const n = seen[[r.a, r.b].sort().join()] = (seen[[r.a, r.b].sort().join()] ?? -1) + 1;
      const [a, b] = [r.a, r.b].sort().map(id => [at[id][0] + W / 2, at[id][1] + 36]);
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2 + 26 + n * 56;
      return { r, d: `M${a} Q${mx},${my} ${b}`, x: mx, y: (a[1] + b[1]) / 4 + my / 2 };
    });
  }

  function draw() {
    if (!host?.isConnected) return;
    const at = places(), list = people(), lines = threads(at);
    const width = Math.max(host.clientWidth, ...list.map(k => at[k.id][0] + W + 12)), height = Math.max(host.clientHeight, ...list.map(k => at[k.id][1] + H + 60));
    host.querySelector('.cork').style.cssText = `width:${width}px;height:${height}px`;
    host.querySelector('.cork').innerHTML = `<svg width="${width}" height="${height}" aria-hidden="true">${lines.map(l => `<path d="${l.d}" stroke="${colour(l.r.type)}"/>`).join('')}</svg>
      ${lines.map(l => `<button class="tag" data-th="edit" data-i="${l.r.i}" style="left:${l.x}px;top:${l.y}px;--c:${colour(l.r.type)}">${esc(l.r.type)}</button>`).join('')}
      ${list.map(k => `<button class="who ${picked === k.id || other === k.id ? 'on' : ''}" data-who="${k.id}" style="left:${at[k.id][0]}px;top:${at[k.id][1]}px"><img src="${picture(k)}" alt="" draggable="false"><span>${esc(k.name)}</span></button>`).join('')}`;
    const bar = host.parentElement.querySelector('.tie'), r = editing !== null && project().relations?.[editing];
    const pair = r ? [r.a, r.b] : picked && other ? [picked, other] : null;
    bar.hidden = !list.length;
    bar.innerHTML = pair ? `<p><b>${esc(name(pair[0]))}</b> <i>…</i> <b>${esc(name(pair[1]))}</b></p>
      <div class="chips">${types.map(t => `<button data-th="type" data-t="${esc(t)}" class="${r && r.type === t ? 'on' : ''}">${esc(t)}</button>`).join('')}</div>
      <div class="own"><input data-th-own placeholder="O escríbelo: «le debe dinero a»" aria-label="Otra relación"><button data-th="own">Atar</button></div>
      <div class="own">${r ? '<button data-th="swap">Invertir</button><button data-th="cut">Cortar el hilo</button>' : ''}<button data-th="cancel">Cancelar</button></div>`
      : `<p>${picked ? `Ahora toca a quién quieres unir con <b>${esc(name(picked))}</b>.` : 'Arrastra para colocar. Toca un personaje y luego otro para unirlos.'}</p>`;
  }

  function tie(type) {
    const p = project(), list = p.relations ||= [];
    if (!type) return;
    if (editing !== null) list[editing].type = type;
    else if (!list.some(r => r.a === picked && r.b === other && r.type === type)) list.push({ a: picked, b: other, type });
    picked = other = editing = null; save(); draw();
  }

  document.addEventListener('pointerdown', e => {
    const who = e.target.closest?.('.threads [data-who]');
    if (!who) return;
    const at = project().board[who.dataset.who];
    drag = { el: who, id: who.dataset.who, x: e.clientX, y: e.clientY, from: [...at], moved: false };
    who.setPointerCapture(e.pointerId);
  });
  document.addEventListener('pointermove', e => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 8) return;
    drag.moved = true;
    project().board[drag.id] = [Math.max(0, Math.round(drag.from[0] + dx)), Math.max(0, Math.round(drag.from[1] + dy))];
    // solo se mueve el retrato y sus hilos: redibujarlo todo cortaría el arrastre
    const at = project().board, [x, y] = at[drag.id], lines = threads(at);
    drag.el.style.left = x + 'px'; drag.el.style.top = y + 'px';
    const paths = host.querySelectorAll('.cork path'), tags = host.querySelectorAll('.cork .tag');
    lines.forEach((l, i) => { paths[i]?.setAttribute('d', l.d); if (tags[i]) { tags[i].style.left = l.x + 'px'; tags[i].style.top = l.y + 'px'; } });
  });
  const release = e => {
    if (!drag) return;
    const { id, moved } = drag; drag = null;
    if (moved) { save(); return draw(); }
    if (e.type === 'pointercancel') return;
    editing = null;
    if (!picked || other) { picked = id; other = null; } else if (picked === id) picked = null; else other = id;
    draw();
  };
  document.addEventListener('pointerup', release);
  document.addEventListener('pointercancel', release);

  document.addEventListener('click', e => {
    // el tablero atiende sus propios toques: si siguieran, la página se volvería a pintar entera
    if (!host?.isConnected || !e.target.closest?.('#pro :is(.threads, .tie, [data-th])')) return;
    e.stopPropagation();
    const b = e.target.closest('[data-th]');
    if (!b) return;
    const a = b.dataset.th, p = project();
    if (a === 'add') {
      const input = host.parentElement.querySelector('[data-th-name]'), value = input.value.trim();
      if (!value) return input.focus();
      (p.cards ||= []).push({ id: uid(), kind: 'Personaje', tpl: 'Personaje rápido', name: value, fields: { 'Rasgo que se recuerda': '', 'Qué quiere': '' }, text: '' });
      input.value = ''; save(); draw();
    } else if (a === 'edit') { editing = +b.dataset.i; picked = other = null; draw(); }
    else if (a === 'type') tie(b.dataset.t);
    else if (a === 'own') tie(host.parentElement.querySelector('[data-th-own]').value.trim());
    else if (a === 'swap') { const r = p.relations[editing];[r.a, r.b] = [r.b, r.a]; save(); draw(); }
    else if (a === 'cut') { p.relations.splice(editing, 1); editing = null; save(); draw(); }
    else if (a === 'cancel') { picked = other = editing = null; draw(); }
  }, true);

  return function mount() {
    picked = other = editing = null;
    requestAnimationFrame(() => { host = document.querySelector('#pro .threads'); if (host) draw(); });
  };
}

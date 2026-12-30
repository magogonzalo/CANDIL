// Bloqueo al abrir: PIN propio y, en Android, el desbloqueo del teléfono
const $ = s => document.querySelector(s);
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const digest = async (pin, salt) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + ':' + pin)));

export function createLock(settings, api) {
  let locked = false, mode = 'open', first = '', done = null, fails = 0, waitUntil = 0, away = 0;
  const box = document.createElement('div');
  box.id = 'lock'; box.hidden = true; document.body.append(box);
  const TITLES = { open: 'Escribe tu PIN', new: 'Elige un PIN de 4 a 8 cifras', again: 'Repítelo', off: 'Escribe tu PIN para quitar el bloqueo' };
  let typed = '';
  function draw(note = '') {
    const phone = mode === 'open' && settings.lock?.device && window.CandilAndroid?.unlockDevice;
    box.innerHTML = `<b>Candil</b><p>${TITLES[mode]}</p><div class="dots">${'●'.repeat(typed.length) || '&nbsp;'}</div><small role="status">${note}</small>
      <div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-n="${n}">${n}</button>`).join('')}<button data-n="del" aria-label="Borrar">⌫</button><button data-n="0">0</button><button data-n="ok" aria-label="Aceptar">OK</button></div>
      ${phone ? '<button class="alt" data-n="phone">Usar el desbloqueo del teléfono</button>' : ''}${mode !== 'open' ? '<button class="alt" data-n="cancel">Cancelar</button>' : ''}`;
  }
  const close = () => { box.hidden = true; locked = false; typed = ''; };
  function open(m) { mode = m; typed = ''; locked = m === 'open'; box.hidden = false; draw(); }
  async function accept() {
    if (mode === 'new') {
      if (typed.length < 4) return draw('Al menos 4 cifras');
      first = typed; mode = 'again'; typed = ''; return draw();
    }
    if (mode === 'again') {
      if (typed !== first) { mode = 'new'; typed = ''; return draw('No coinciden, empieza otra vez'); }
      const salt = hex(crypto.getRandomValues(new Uint8Array(12)));
      settings.lock = { salt, hash: await digest(typed, salt), device: false };
      close(); api.save(); api.toast('Bloqueo activado'); return done?.();
    }
    if (Date.now() < waitUntil) { typed = ''; return draw(`Espera ${Math.ceil((waitUntil - Date.now()) / 1000)} segundos`); }
    if (await digest(typed, settings.lock.salt) !== settings.lock.hash) {
      typed = ''; if (++fails % 5 === 0) waitUntil = Date.now() + 30000;
      return draw('PIN incorrecto');
    }
    fails = 0;
    const off = mode === 'off';
    close();
    if (off) { delete settings.lock; api.save(); api.toast('Bloqueo quitado'); done?.(); }
  }
  function press(n) {
    if (n === 'del') typed = typed.slice(0, -1);
    else if (n === 'ok') return accept();
    else if (n === 'cancel') return close();
    else if (n === 'phone') return window.CandilAndroid.unlockDevice();
    else if (typed.length < 8) typed += n;
    draw();
  }
  box.addEventListener('click', e => { const n = e.target.closest('button')?.dataset.n; if (n) press(n); });
  addEventListener('keydown', e => {
    if (box.hidden) return;
    e.stopImmediatePropagation(); e.preventDefault();
    if (/^\d$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('del'); else if (e.key === 'Enter') press('ok');
  }, true);
  window.candilUnlocked = () => { if (locked) close(); };
  const show = () => { if (settings.lock) { window.CandilAndroid?.hideKeyboard?.(); document.activeElement?.blur(); open('open'); } };
  return {
    get locked() { return locked; }, show,
    set(fn) { done = fn; open('new'); },
    off(fn) { done = fn; open('off'); },
    // se vuelve a bloquear tras un minuto fuera (elegir archivos o imprimir no molestan)
    away(on) { if (on) away = Date.now(); else if (away && Date.now() - away > 60000) { away = 0; show(); } },
  };
}

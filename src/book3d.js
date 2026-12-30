// El libro en volumen: se gira arrastrando con el dedo
import { dress, normalize } from './cover.js';
import { fitFace } from './library.js';

export function createBook3d(root) {
  let rx = -8, ry = -28, from = null;
  const book = () => root.querySelector('.cube');
  const turn = () => { book().style.transform = `rotateX(${rx}deg) rotateY(${ry}deg)`; };
  root.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; from = [e.clientX - ry * 2, e.clientY + rx * 3]; root.setPointerCapture(e.pointerId); });
  root.addEventListener('pointermove', e => { if (!from) return; ry = (e.clientX - from[0]) / 2; rx = Math.max(-40, Math.min(40, (from[1] - e.clientY) / 3)); turn(); });
  for (const n of ['pointerup', 'pointercancel']) root.addEventListener(n, () => from = null);
  root.addEventListener('click', e => { if (e.target.closest('button')) root.hidden = true; });
  return {
    open(p) {
      const c = normalize(p.cover);
      root.innerHTML = `<button>Cerrar</button><div class="stand"><div class="cube">
        <div class="f front face"><span class="frame"><h2></h2><span class="sub"></span><span class="who"></span></span></div>
        <div class="f back"></div><div class="f spine"><span></span></div><div class="f edge"></div><div class="f top"></div><div class="f bottom"></div></div></div><p>Arrastra para girarlo</p>`;
      const front = root.querySelector('.front');
      dress(front, p.cover);
      front.querySelector('h2').textContent = p.title || 'Sin título';
      front.querySelector('.sub').textContent = c.subtitle;
      front.querySelector('.who').textContent = p.author || '';
      root.querySelector('.spine span').textContent = p.title || 'Sin título';
      const cube = root.querySelector('.cube');
      cube.style.setProperty('--board', c.color);
      if (/^#[0-9a-f]{6}$/i.test(c.edges)) { cube.classList.add('sprayed'); cube.style.setProperty('--sides', c.edges); }
      root.hidden = false; rx = -8; ry = -28; turn(); fitFace(front);
    },
  };
}

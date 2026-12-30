// La pluma del modo manuscrito: la mueve una mano invisible y proyecta sombra según dónde esté la vela
const $ = s => document.querySelector(s);
// posición de la vela (fracciones de pantalla) y largo de la sombra: una pluma inclinada a la derecha necesita luz más rasante por ese lado
export const CANDLES = { izquierda: [0.05, 0.12, 0.55], derecha: [0.95, 0.12, 1.55], arriba: [0.5, -0.08, 1.2] };
// silueta de cada instrumento, para su sombra
const SHAPES = {
  pluma: null,
  ave: 'M0 0 L58 -3.5 C90 -22 150 -36 214 -30 C252 -26 282 -14 298 -4 C270 -6 262 2 250 6 L262 8 C228 22 170 26 128 17 C108 14 80 9 58 3 Z',
  lapiz: 'M0 0 L28 -9 H228 Q236 -8 236 0 Q236 8 228 9 H28 Z',
};
const spring = (s, target, k, c, dt) => { s.v += ((target - s.p) * k - s.v * c) * dt; s.p += s.v * dt; return s.p; };

export function createPen(settings, isCalm) {
  let calm = false;
  const root = $('#pen'), near = root.querySelector('.cast.near'), far = root.querySelector('.cast.far'), candle = $('#candle');
  const bodies = Object.fromEntries(['pluma', 'ave', 'lapiz'].map(k => [k, root.querySelector('.t-' + k)]));
  SHAPES.pluma ||= near.querySelector('path').getAttribute('d');
  let tool = '';
  const x = { p: 0, v: 0 }, y = { p: 0, v: 0 }, z = { p: 0, v: 0 }, angle = { p: -44, v: 0 };
  let placed = '', last = 0, lastKey = -1e9, energy = 0, phase = 0, reach = 1, cycle = 0, hop = 0, blur = '';

  return {
    reset(tx, ty) { x.p = tx; y.p = ty; x.v = y.v = z.v = angle.v = 0; z.p = 8; last = 0; },
    key(k) {
      const now = performance.now();
      lastKey = now;
      // entre palabra y palabra la mano levanta apenas la punta
      if (k === ' ') { hop = now + 130; energy *= 0.4; } else if (k !== 'Enter') energy = Math.min(1, energy + 0.6);
    },
    frame(now, tx, ty, textSize) {
      calm = isCalm();
      if (tool !== settings.pen) {
        tool = SHAPES[settings.pen] ? settings.pen : 'pluma';
        for (const [k, el] of Object.entries(bodies)) el.style.display = k === tool ? '' : 'none';
        for (const el of [near, far]) {
          // la pluma de ave es más larga y ancha que las otras dos
          const [w, h] = tool === 'ave' ? [300, 80] : [240, 32];
          el.setAttribute('width', w); el.setAttribute('height', h); el.setAttribute('viewBox', `0 ${-h / 2} ${w} ${h}`);
          el.classList.toggle('t-ave', tool === 'ave');
          el.querySelector('path').setAttribute('d', SHAPES[tool]);
        }
        settings.pen = tool;
      }
      const body = bodies[tool];
      const dt = Math.min(0.034, last ? (now - last) / 1000 : 0.016);
      last = now;
      const t = now / 1000, idle = now - lastKey, W = innerWidth, H = innerHeight;
      const far2 = Math.hypot(tx - x.p, ty - y.p);
      // saltos largos (renglón nuevo, clic): la mano levanta la pluma, viaja en arco y la apoya
      let lift = far2 > 40 ? Math.min(54, 10 + far2 * 0.11) : now < hop ? 7 : idle > 5000 ? 17 : idle > 1100 ? 7 : 0;
      if (calm) { x.p = tx; y.p = ty; z.p = 0; energy = 0; lift = 0; }
      for (let i = 0; i < 2; i++) {
        if (!calm) { spring(x, tx, 210, 24, dt / 2); spring(y, ty, 210, 24, dt / 2); spring(z, lift, 170, 21, dt / 2); }
      }
      // trazos de las letras: bucles irregulares mientras se escribe
      energy *= Math.exp(-dt * 4.2);
      phase += dt * Math.PI * 2 * (6.2 + 1.6 * Math.sin(t * 2.3) + Math.sin(t * 5.1));
      if (Math.floor(phase / (Math.PI * 2)) !== cycle) {
        cycle = Math.floor(phase / (Math.PI * 2));
        reach = Math.random() < 0.18 ? 2.1 : 0.65 + Math.random() * 0.7;  // de vez en cuando, una letra alta
      }
      const h = textSize * 0.5, e = calm ? 0 : energy, s = Math.sin(phase);
      const dx = e * h * (0.3 * Math.cos(phase) + 0.1 * Math.sin(phase * 2.3));
      const dy = e * h * (s > 0 ? -0.62 * s * reach : -0.14 * s);
      // pulso y respiración de una mano quieta
      const rest = calm ? 0 : Math.min(1, Math.max(0, (idle - 700) / 1500));
      const bx = rest * (Math.sin(t * 1.3) * 2.2 + Math.sin(t * 3.7) * 0.6), by = rest * (Math.sin(t * 1.9) * 1.6 + Math.cos(t * 4.3) * 0.4);
      const gx = x.p + dx + bx, gy = y.p + dy + by, up = Math.max(0, z.p);

      // la muñeca pivota: el ángulo cambia a lo ancho del renglón y la cola llega un poco más tarde
      const goal = -46 + (x.p / W - 0.5) * 17 + e * (5.5 * Math.sin(phase - 1.1) + 2 * s) - up * 0.14 +
        (calm ? 0 : Math.max(-9, Math.min(9, -x.v * 0.012))) + rest * Math.sin(t * 1.1) * 1.8;
      const a = calm ? goal : spring(angle, goal, 120, 13, dt);
      const size = W < 700 ? 0.68 : 1;
      body.style.transform = `translate(${gx}px,${gy - up}px) rotate(${a}deg) scale(${size * (1 + up * 0.0016)})`;

      // sombra: cada punto de la pluma se proyecta alejándose de la vela, más cuanto más alto está
      const [fx, fy, tall] = CANDLES[settings.candle] || CANDLES.izquierda;
      const flick = calm ? 0 : Math.sin(t * 9.7) * 0.5 + Math.sin(t * 15.3) * 0.3 + Math.sin(t * 2.1) * 0.6;
      const lx = fx * W + flick * 5, ly = fy * H + flick * 3, lampHeight = Math.max(420, W * 0.45);
      let px = (gx - lx) / lampHeight, py = (gy - ly) / lampHeight;
      const len = Math.hypot(px, py) || 1, m = Math.min(1.5, Math.max(0.55, len));
      px *= m / len; py *= m / len;
      const rad = a * Math.PI / 180, vx = Math.cos(rad) + tall * px, vy = Math.sin(rad) + tall * py;
      const cast = `translate(${gx + (up + 3) * px}px,${gy + (up + 3) * py}px) rotate(${Math.atan2(vy, vx)}rad) scale(${size * Math.hypot(vx, vy)},${size})`;
      near.style.transform = far.style.transform = cast;
      const soft = Math.round(up / 6);
      if (String(soft) !== blur) { blur = String(soft); near.style.filter = `blur(${1.2 + soft * 0.7}px)`; far.style.filter = `blur(${5 + soft * 0.9}px)`; }
      root.style.setProperty('--shade', Math.max(0.45, 1 - up / 90));
      const spot = `${fx}:${fy}`;
      if (spot !== placed) { placed = spot; candle.style.setProperty('--lx', fx * 100 + '%'); candle.style.setProperty('--ly', fy * 100 + '%'); }
      candle.style.opacity = 0.85 + flick * 0.07;
    },
  };
}

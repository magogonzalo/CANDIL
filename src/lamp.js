// La luz de la lámpara: nace junto al carro y abre un claro en la penumbra
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const COOL = [222, 234, 255], MILD = [255, 246, 222], WARM = [255, 210, 142];
export function tone(warm) { const t = Math.max(0, Math.min(100, warm)) / 100; return t < .5 ? mix(COOL, MILD, t * 2) : mix(MILD, WARM, t * 2 - 1); }

// ox, oy: punto del que sale la luz. R: alcance. Todo en píxeles del lienzo.
// Como un flexo pegado al carro: media esfera suave encima, dos haces bajos y anchos a los lados
// y un punto caliente en la lámpara. Alrededor, penumbra
export function drawLamp(ctx, w, h, ox, oy, R, { warm = 70, glow = 80, breath = 1, dark = false } = {}) {
  const [r, g, b] = tone(warm), col = a => `rgba(${r},${g},${b},${Math.max(0, Math.min(1, a))})`;
  const k = Math.max(0, Math.min(1, glow / 100)), p = k * (dark ? .6 : 1) * breath;
  const rad = Math.min(R * .62, w * .6), x = ox + (w / 2 - ox) * .12;
  const fade = (cx, cy, len, stops, paint = col) => { const gr = ctx.createRadialGradient(cx, cy, 0, cx, cy, len); for (const [at, a] of stops) gr.addColorStop(at, paint(a)); ctx.fillStyle = gr; };
  // media esfera (un poco más alta que ancha) y los dos haces
  const dome = () => { ctx.beginPath(); ctx.ellipse(x, oy, rad, rad * 1.14, 0, Math.PI, Math.PI * 2); ctx.fill(); };
  const beam = side => {
    const at = deg => { const a = deg * Math.PI / 180; return [ox + side * Math.cos(a) * rad * 1.5, oy - Math.sin(a) * rad * 1.5]; };
    ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(...at(44)); ctx.lineTo(...at(13)); ctx.closePath(); ctx.fill();
  };
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  // penumbra con el hueco de la luz
  ctx.fillStyle = `rgba(24,21,18,${k * (dark ? .24 : .42)})`; ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'destination-out';
  ctx.filter = `blur(${rad * .11}px)`; fade(x, oy, rad * 1.14, [[0, k], [.6, k * .8], [1, k * .45]], a => `rgba(0,0,0,${a})`); dome();
  ctx.filter = `blur(${rad * .06}px)`; fade(ox, oy, rad * 1.5, [[0, k], [.55, k * .5], [1, 0]], a => `rgba(0,0,0,${a})`); beam(-1); beam(1);
  ctx.globalCompositeOperation = 'source-over';
  // la media esfera: clara abajo y casi transparente arriba
  ctx.filter = `blur(${rad * .11}px)`; fade(x, oy, rad * 1.14, [[0, p * .95], [.35, p * .66], [.7, p * .36], [1, p * .2]]); dome();
  // los haces
  ctx.filter = `blur(${rad * .055}px)`; fade(ox, oy, rad * 1.45, [[0, p], [.3, p * .62], [.7, p * .22], [1, 0]]); beam(-1); beam(1);
  // la lámpara
  ctx.filter = `blur(${rad * .03}px)`;
  fade(ox, oy, rad * .34, [[0, p], [.35, p * .6], [1, 0]], a => `rgba(255,${Math.min(255, g + 32)},${Math.min(255, b + 52)},${a})`);
  ctx.beginPath(); ctx.ellipse(ox, oy, rad * .36, rad * .3, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

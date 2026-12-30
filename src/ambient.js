// Ambientes de escritorio sintetizados en el propio dispositivo: no hay archivos de audio
export const AMBIENTS = {
  silencio: 'Silencio',
  lluvia: 'Lluvia en la ventana', tormenta: 'Tormenta', chimenea: 'Chimenea', grillos: 'Noche de grillos', buho: 'Búho de madrugada', mar: 'Orilla del mar',
  rio: 'Río', viento: 'Viento', bosque: 'Pájaros en el bosque', cueva: 'Cueva con goteras', tren: 'Vagón de tren', cafe: 'Café lleno', reloj: 'Reloj de pared',
  piano: 'Música: piano lento', caja: 'Música: caja de música', cuerdas: 'Música: cuerdas', cuencos: 'Música: cuencos', guitarra: 'Música: guitarra',
  propia: 'Tu propia música',
};

export function createAmbient(own = async () => null) {
  let ctx, master, nodes = [], timers = [], current = 'silencio', level = .4, player = null, turn = 0;
  const noise = (brown) => {
    const buf = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate), d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) { const white = Math.random() * 2 - 1; if (brown) { last = (last + .02 * white) / 1.02; d[i] = last * 3.5; } else d[i] = white; }
    const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; return s;
  };
  const chain = (src, ...parts) => { let at = src; for (const n of parts) { at.connect(n); at = n; } at.connect(master); src.start?.(); nodes.push(src); };
  const filter = (type, f, q = .7) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; return n; };
  const gain = v => { const n = ctx.createGain(); n.gain.value = v; return n; };
  // golpecito suelto: gota, chasquido o canto
  const blip = (freq, dur, vol, type = 'sine', at = 0) => {
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at;
    o.type = type; o.frequency.value = freq; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .005); g.gain.exponentialRampToValueAtTime(.001, t + dur);
    o.connect(g).connect(master); o.start(t); o.stop(t + dur + .02);
  };
  const every = (min, max, fn) => { const i = timers.length, go = () => { fn(); timers[i] = setTimeout(go, min + Math.random() * (max - min)); }; timers.push(0); go(); };
  const hz = semi => 220 * 2 ** (semi / 12);
  const pick = list => list[Math.random() * list.length | 0];
  const SCALE = [0, 3, 5, 7, 10, 12, 15, 17];
  const wave = (g, rate, amount) => { const lfo = ctx.createOscillator(), d = gain(amount); lfo.frequency.value = rate; lfo.connect(d).connect(g.gain); lfo.start(); nodes.push(lfo); };
  const MAKE = {
    tormenta() { MAKE.lluvia(); every(7000, 16000, () => { for (let i = 0; i < 14; i++) blip(35 + Math.random() * 60, .9, .18, 'triangle', i * .09); }); },
    buho() { chain(noise(true), filter('lowpass', 260), gain(.14)); every(5000, 11000, () => { blip(390, .5, .14); blip(330, .9, .16, 'sine', .65); }); every(800, 1500, () => blip(4200, .03, .025)); },
    rio() { const g = gain(.2); wave(g, .7, .05); chain(noise(false), filter('bandpass', 900, .5), g); every(50, 180, () => blip(500 + Math.random() * 1400, .06, .035)); },
    viento() { const f = filter('bandpass', 420, 1.6), g = gain(.55); wave(g, .09, .35); chain(noise(true), f, g); every(2500, 6000, () => f.frequency.linearRampToValueAtTime(250 + Math.random() * 600, ctx.currentTime + 2.4)); },
    bosque() { chain(noise(true), filter('lowpass', 500), gain(.1)); every(600, 2600, () => { const base = 2200 + Math.random() * 2600; for (let i = 0; i < 2 + Math.random() * 4; i++) blip(base + (i % 2) * 450, .07, .06, 'sine', i * .11); }); },
    cueva() { chain(noise(true), filter('lowpass', 180), gain(.3)); every(500, 2400, () => { const f = 700 + Math.random() * 900; blip(f, .18, .14); blip(f, .25, .05, 'sine', .23); blip(f, .3, .02, 'sine', .47); }); },
    tren() { chain(noise(true), filter('lowpass', 240), gain(.5)); every(1150, 1150, () => [0, .14, .55, .69].forEach(at => blip(95, .07, .3, 'square', at))); },
    cafe() { const g = gain(.22); wave(g, .4, .07); chain(noise(true), filter('bandpass', 520, .8), g); every(90, 340, () => blip(180 + Math.random() * 420, .12, .025, 'triangle')); every(1800, 5200, () => blip(2500 + Math.random() * 1500, .12, .06)); },
    reloj() { let n = 0; every(1000, 1000, () => blip(n++ % 2 ? 1500 : 1900, .03, .16, 'square')); },
    piano() { every(900, 1900, () => { const n = pick(SCALE); blip(hz(n), 2.6, .12, 'triangle'); if (Math.random() < .35) blip(hz(n - 12), 3, .08); if (Math.random() < .2) blip(hz(n + 7), 2, .05, 'triangle', .12); }); },
    caja() { every(320, 420, () => { const n = pick([0, 4, 7, 12, 16, 19]); blip(hz(n + 24), 1.1, .07); blip(hz(n + 36), .5, .015); }); },
    cuerdas() { const chords = [[-12, -5, 3, 7], [-16, -9, -1, 3], [-9, -2, 3, 10], [-14, -7, 2, 5]]; let n = 0; every(5200, 5200, () => { for (const note of chords[n++ % 4]) { const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime; o.type = 'sawtooth'; o.frequency.value = hz(note); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.028, t + 2); g.gain.linearRampToValueAtTime(0, t + 6); o.connect(filter('lowpass', 1100)).connect(g).connect(master); o.start(t); o.stop(t + 6.1); } }); },
    cuencos() { every(4500, 8000, () => { const f = pick([174, 220, 261, 329]); blip(f, 7, .14); blip(f * 2.76, 5, .03); blip(f * 1.004, 7, .1); }); },
    guitarra() { const chords = [[-17, -12, -5, 0, 3], [-21, -14, -9, -5, 0], [-14, -9, -5, -2, 2], [-19, -12, -7, -3, 0]]; let n = 0; every(3000, 3000, () => chords[n++ % 4].forEach((note, i) => { blip(hz(note), 1.6, .09, 'triangle', i * .26); blip(hz(note + 12), .5, .012, 'sawtooth', i * .26); })); },
    lluvia() { chain(noise(false), filter('highpass', 500), filter('lowpass', 5200), gain(.16)); every(60, 260, () => blip(900 + Math.random() * 2600, .05, .05)); },
    chimenea() { chain(noise(true), filter('lowpass', 420), gain(.55)); every(40, 420, () => blip(120 + Math.random() * 1800, .02 + Math.random() * .03, .1 + Math.random() * .12, 'square')); },
    grillos() { chain(noise(true), filter('lowpass', 300), gain(.12)); every(700, 1300, () => { for (let i = 0; i < 4; i++) blip(4300, .03, .05, 'sine', i * .06); }); every(1900, 3400, () => { for (let i = 0; i < 3; i++) blip(3700, .035, .025, 'sine', i * .07); }); },
    mar() {
      const g = gain(.3), lfo = ctx.createOscillator(), depth = gain(.24);
      lfo.frequency.value = .11; lfo.connect(depth).connect(g.gain); lfo.start(); nodes.push(lfo);
      chain(noise(true), filter('lowpass', 900), g);
    },
  };
  function stop() {
    for (const n of nodes) try { n.stop(); } catch { /* ya estaba parado */ }
    timers.forEach(clearTimeout); nodes = []; timers = [];
    if (player) { player.pause(); URL.revokeObjectURL(player.src); player = null; }
    turn++;
    master?.disconnect(); master = null;
  }
  return {
    get playing() { return master || player ? current : 'silencio'; },
    forget() { stop(); current = 'silencio'; },
    set(name, volume = 40) {
      level = volume / 100;
      if (master && name === current) { master.gain.value = level; return; }
      if (name === 'propia' && current === 'propia') { if (player) { player.volume = level; player.play().catch(() => {}); return; } }
      stop(); current = name;
      if (name === 'propia') {
        const mine = turn;
        own().then(blob => { if (!blob || mine !== turn) return; player = new Audio(URL.createObjectURL(blob)); player.loop = true; player.volume = level; player.play().catch(() => {}); });
        return;
      }
      if (!MAKE[name]) return;
      ctx ||= new AudioContext(); ctx.resume();
      master = ctx.createGain(); master.gain.value = level; master.connect(ctx.destination);
      MAKE[name]();
    },
    pause(on) { if (ctx) on ? ctx.suspend() : ctx.resume(); if (player) on ? player.pause() : player.play().catch(() => {}); },
  };
}

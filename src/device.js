// Móvil, tableta u ordenador: el lado corto de la pantalla manda, no el ancho de la ventana
export function device() {
  const touch = matchMedia('(pointer: coarse)').matches || !!window.CandilAndroid;
  return !touch ? 'desktop' : Math.min(screen.width, screen.height) >= 600 ? 'tablet' : 'phone';
}
export const compact = () => document.body.classList.contains('compact');
let listening = false, changed = () => {};
export function watchDevice(onChange) {
  if (onChange) changed = onChange;
  const apply = () => {
    const d = device(), b = document.body.classList;
    for (const k of ['phone', 'tablet', 'desktop']) b.toggle(k, k === d);
    // «compact»: la disposición estrecha, con paneles por encima del texto
    b.toggle('compact', d === 'phone' || innerWidth < 600 || (d === 'desktop' && innerWidth <= 820));
    b.toggle('portrait', innerHeight >= innerWidth); b.toggle('landscape', innerWidth > innerHeight);
    changed();
  };
  apply();
  if (!listening) { listening = true; addEventListener('resize', apply); }
}

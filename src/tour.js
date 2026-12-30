// Recorrido guiado: la primera vez explica cada cosa; después se abre desde «Ayuda»
const STEPS = {
  library: [
    { title: 'Te doy una vuelta por Candil', text: 'Es un minuto. Verás qué hace cada cosa y podrás repetirlo cuando quieras desde «Ayuda».' },
    { sel: '#desk', title: 'Tu escritorio', text: 'Sigue donde lo dejaste, mira tu racha de la semana y busca una frase en todos tus textos.' },
    { sel: '#shelf-books', title: 'Libros y guiones', text: 'Toca un lomo en blanco para empezar uno nuevo, o uno con título para seguir escribiendo.' },
    { sel: '#shelf-notes', title: 'Cuadernos', text: 'Para notas sueltas e ideas, con hoja rayada, cuadriculada, punteada o lisa.' },
    { sel: '#shelf-sheets', title: 'Folios', text: 'Hojas sueltas, para escribir sin pensar en capítulos.' },
    { sel: '.libhead [data-act=show]', title: 'Escaleta del show', text: 'Junta rutinas de distintos textos, ordénalas y mira cuánto dura todo y qué atrezo llevar.' },
    { sel: '.libhead [data-act=backups]', title: 'Copias de seguridad', text: 'Candil guarda sola una copia por día. Desde aquí la recuperas.' },
    { sel: '.libhead [data-act=import]', title: 'Importar', text: 'Abre tus archivos de Word, texto, Final Draft, Fountain o Candil.' },
    { sel: '#quick [data-act=dark]', title: 'Modo oscuro', text: 'Desliza para encenderlo o apagarlo.' },
    { sel: '#quick [data-act=help]', title: 'Ayuda', text: 'Aquí vuelves a ver este recorrido. Al entrar en un texto te explico el resto.' },
  ],
  editor: [
    { sel: '#ptitle', title: 'El título', text: 'Cámbialo cuando quieras. Es el que sale en la tapa y en el lomo.' },
    { sel: '#app header [data-act=menu]', title: 'El menú', text: 'Capítulos, borradores, mundo del libro, salud del libro, estadísticas y todo lo demás, por secciones.' },
    { sel: '#app header [data-act=quicksave]', title: 'Guardar', text: 'El texto se guarda solo. El disquete confirma tus cambios: un punto naranja avisa de que hay algo nuevo.' },
    { sel: '#app header [data-act=format]', title: 'Panel de formato', text: 'Estilos, letra, colores, interlineado, listas y marcas de actuación, todo en un solo panel.' },
    { sel: '#modes', title: 'Cuatro formas de escribir', text: 'Word es la hoja de siempre. Concentración deja solo la máquina de escribir. Manuscrito es pluma y pergamino. Libro son páginas que se pasan. Con «atrás» sales de cada uno.' },
    { sel: '#tools [data-act=insights]', title: 'Informe del texto', text: 'Largo de cada parte, palabras repetidas y ritmo de tus frases.' },
    { sel: '#tools [data-act=studio]', title: 'Estudio', text: 'Elige el carro, la varilla y la hoja de tu máquina de escribir, regula la luz de la lámpara y pon sonido de fondo.' },
    { sel: '#element', title: 'Formato de guion', text: 'Enter y Tab cambian entre escena, acción, personaje y diálogo.' },
    { sel: '#cue', title: 'Marcas de actuación', text: 'Pon PAUSA, MÚSICA, LUZ u OBJETO dentro del texto. Se ven en color, no se leen en voz alta y cuentan en el tiempo.' },
    { sel: '#stats [data-act=pace]', title: 'Duración en escena', text: 'Cuánto tarda este texto dicho en voz alta. Tócalo para ajustarlo a tu ritmo.' },
    { sel: '#tools [data-act=board]', title: 'Tarjetas', text: 'Un corcho con tus escenas o capítulos. Arrástralos para cambiar el orden.' },
    { sel: '#tools [data-act=show]', title: 'Escaleta del show', text: 'Ordena rutinas y calcula la función entera, con su atrezo.' },
    { sel: '#tools [data-act=stage]', title: 'Escenario', text: 'Texto grande sobre negro que avanza solo, con espejo y pedal, para ensayar o actuar.' },
    { sel: '#tools [data-act=read]', title: 'Escuchar y dictar', text: '«Escuchar» te lee el texto. «Dictar», al lado, escribe lo que dices.' },
    { sel: '#tools [data-act=spell]', title: 'Corrector', text: 'Marca faltas y avisos de estilo. Toca una palabra subrayada para corregirla.' },
    { sel: '#tools [data-act=print].m-only', title: 'Imprimir y exportar', text: 'Imprime como quieras, o guarda en Word, PDF, libro electrónico y formatos de guion.' },
    { sel: '#app header [data-act=print]', title: 'Imprimir y exportar', text: 'Imprime como quieras, o guarda en Word, PDF, libro electrónico y formatos de guion.' },
    { sel: '#cloud', title: 'Google Drive', text: 'Conéctalo para tener tus textos en todos tus dispositivos.' },
    { sel: '#app header [data-act=library]', title: 'Biblioteca', text: 'Vuelve a tus estantes.' },
    { sel: '#quick [data-act=dark]', title: 'Modo oscuro', text: 'Desliza para encenderlo o apagarlo.' },
    { sel: '#quick [data-act=help]', title: 'Ayuda', text: 'Repite este recorrido cuando quieras. Está siempre aquí, salvo en concentración y manuscrito.' },
  ],
};

export function createTour(settings, api) {
  const root = document.getElementById('tour');
  let steps = [], i = 0, part = '', auto = false;
  const skipped = new Set();
  const saved = () => settings.tour ||= { off: false, library: false, editor: false };
  const target = s => s.sel && document.querySelector(s.sel);
  const shown = el => el && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden';

  function place() {
    if (root.hidden) return;
    const s = steps[i], el = target(s), hole = root.querySelector('.hole'), tip = root.querySelector('.tip');
    const r = el && el.getBoundingClientRect(), pad = 6;
    const box = r ? { l: Math.max(2, r.left - pad), t: Math.max(2, r.top - pad), r: Math.min(innerWidth - 2, r.right + pad), b: Math.min(innerHeight - 2, r.bottom + pad) } : { l: innerWidth / 2, t: innerHeight / 2, r: innerWidth / 2, b: innerHeight / 2 };
    Object.assign(hole.style, { left: box.l + 'px', top: box.t + 'px', width: box.r - box.l + 'px', height: box.b - box.t + 'px', outlineColor: r ? '' : 'transparent' });
    const w = tip.offsetWidth, h = tip.offsetHeight;
    let top = !r ? (innerHeight - h) / 2 : box.b + 12 + h <= innerHeight ? box.b + 12 : box.t - 12 - h >= 0 ? box.t - 12 - h : innerHeight - h - 12;
    const left = !r ? (innerWidth - w) / 2 : Math.max(12, Math.min(innerWidth - w - 12, (box.l + box.r) / 2 - w / 2));
    tip.style.left = left + 'px'; tip.style.top = Math.max(12, top) + 'px';
  }
  function draw() {
    const s = steps[i], last = i === steps.length - 1;
    target(s)?.scrollIntoView({ block: 'nearest', inline: 'center' });
    root.innerHTML = `<div class="hole"></div><div class="tip" role="dialog" aria-modal="true" aria-labelledby="tourh">
      <h3 id="tourh">${s.title}</h3><p>${s.text}</p><span class="count">${i + 1} de ${steps.length}</span>
      <div class="nav">${i ? '<button data-t="back">Atrás</button>' : ''}<button data-t="next" class="primary">${last ? 'Entendido' : 'Siguiente'}</button></div>
      <div class="quit">${auto ? '<button data-t="later">Ahora no</button><button data-t="never">No volver a mostrar</button>' : '<button data-t="later">Cerrar</button>'}</div></div>`;
    place();
    root.querySelector('[data-t=next]').focus({ preventScroll: true });
  }
  function start(which, byUser) {
    part = which; auto = !byUser; i = 0;
    // lo que no está en pantalla (según el tipo de texto o el tamaño) no se explica
    steps = STEPS[which].filter(s => !s.sel || shown(target(s)));
    api.opening();
    root.hidden = false;
    draw();
  }
  function close(done) {
    if (root.hidden) return;
    root.hidden = true;
    if (done) saved()[part] = true; else skipped.add(part);
    api.save();
    api.closed(part);
  }
  root.addEventListener('click', e => {
    const t = e.target.closest('button')?.dataset.t;
    if (t === 'next') { if (i < steps.length - 1) { i++; draw(); } else close(true); }
    else if (t === 'back') { i--; draw(); }
    else if (t === 'later') close(false);
    else if (t === 'never') { saved().off = true; close(false); api.toast('No se mostrará más. Lo tienes en «Ayuda».'); }
  });
  addEventListener('resize', place);
  addEventListener('keydown', e => {
    if (root.hidden) return;
    if (!['Escape', 'Enter', ' ', 'Tab'].includes(e.key)) e.preventDefault();
    e.stopPropagation();
    if (e.key === 'Escape') close(false);
  }, true);

  return {
    close: () => close(false),
    get active() { return !root.hidden; },
    start: which => start(which, true),
    offer(which) {
      const s = saved();
      try { if (localStorage.candilTour === 'off') return; } catch { /* sin almacenamiento local */ }
      if (s.off || s[which] || skipped.has(which) || !root.hidden) return;
      start(which, false);
    },
  };
}

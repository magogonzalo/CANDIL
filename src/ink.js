import { calm } from './calm.js';
// La tinta aparece siguiendo a la punta: un retal de pergamino tapa lo recién escrito y se retira de izquierda a derecha.
// Se hace por encima del texto, sin tocarlo, para no molestar al teclado del móvil.
export function createInk(editor, active) {
  let pending = null, queue = 0;

  // lo que se ha añadido de verdad: los teclados del móvil reescriben la palabra entera en cada letra
  function added(tr) {
    let range = null;
    tr.steps.forEach((step, i) => {
      step.getMap().forEach((from, to, a, b) => {
        const before = tr.docs[i].textBetween(from, to, ' '), after = (tr.docs[i + 1] || tr.doc).textBetween(a, b, ' ');
        let same = 0;
        while (same < before.length && before[same] === after[same]) same++;
        const n = after.length - same;
        if (n > 0 && n <= 24) range = { from: b - n, to: b };
      });
    });
    return range;
  }

  function reveal({ from, to }) {
    if (to > editor.state.doc.content.size) return;
    const view = editor.view, start = view.coordsAtPos(from, 1), end = view.coordsAtPos(to, -1);
    // si el trozo salta de renglón, solo se anima la parte del último
    const left = Math.abs(start.top - end.top) < 4 ? start.left : end.left - 30;
    const width = end.left - left;
    if (width < 1 || width > 420) return;
    const patch = document.createElement('div');
    patch.className = 'wet';
    Object.assign(patch.style, { left: left + 'px', top: end.top - 2 + 'px', width: width + 3 + 'px', height: end.bottom - end.top + 6 + 'px' });
    document.getElementById('candle').before(patch);
    const now = performance.now(), wait = Math.max(0, queue - now), time = Math.min(420, 90 + width * 6);
    queue = now + wait + time * 0.7;
    patch.animate([{ clipPath: 'inset(0 0 0 0)' }, { clipPath: 'inset(0 0 0 100%)' }], { duration: time, delay: wait, easing: 'ease-out', fill: 'both' }).onfinish = () => patch.remove();
  }

  editor.on('transaction', ({ transaction: tr }) => {
    if (calm() || !active() || !tr.docChanged || tr.getMeta('paste') || tr.getMeta('uiEvent') === 'drop') return;
    const range = added(tr);
    if (!range) return;
    pending = range;
    // tras colocar el renglón en su sitio y antes de que se pinte
    requestAnimationFrame(() => { if (pending) reveal(pending); pending = null; });
  });
}

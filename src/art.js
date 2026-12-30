// Ilustraciones libres para las fichas: game-icons.net (CC BY 3.0) y retratos DiceBear Lorelei y Notionists (CC0)
import { createAvatar } from '@dicebear/core';
import * as lorelei from '@dicebear/lorelei';
import * as notionists from '@dicebear/notionists';
import lib from './art-icons.json';

export const CREDITS = 'Dibujos de game-icons.net (Lorc, Delapouite y colaboradores), licencia CC BY 3.0. Retratos Lorelei (Lisa Wischofsky) y Notionists (Zoish), dominio público CC0, con DiceBear.';
const STYLES = { lo: lorelei, no: notionists }, cache = {};
const FIRST = { Personaje: 'cowled', Lugar: 'castle', Objeto: 'key', Regla: 'scroll-unfurled', Grupo: 'three-friends', Idea: 'candle-flame', Rutina: 'magic-hat' };

// cada ilustración es una imagen suelta: sirve igual en la ficha, en la red y al exportarla
export function artURL(ref) {
  if (cache[ref]) return cache[ref];
  const [set, name] = [ref.slice(0, 2), ref.slice(3)];
  if (set === 'gi') return cache[ref] = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-8 -8 528 528" width="528" height="528"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe9b8"/><stop offset=".55" stop-color="#d9b267"/><stop offset="1" stop-color="#a57f3c"/></linearGradient></defs><g color="url(#g)" fill="url(#g)">${(lib.icons[name] || lib.icons.castle).replaceAll('currentColor', 'url(#g)')}</g></svg>`);
  return cache[ref] = createAvatar(STYLES[set] || lorelei, { seed: name, size: 256 }).toDataUri();
}
// cada personaje sin foto recibe su propia cara; el resto, el dibujo de su tipo
export const refOf = card => card.art || (card.kind === 'Personaje' && card.id ? 'lo:' + card.id : 'gi:' + (FIRST[card.kind] || 'candle-flame'));
export const isPortrait = ref => !ref.startsWith('gi:');
export function choices(kind, page) {
  const icons = (lib.sets[kind] || lib.sets.Idea).filter(n => lib.icons[n]).map(n => 'gi:' + n);
  if (kind !== 'Personaje') return icons;
  const faces = Array.from({ length: 12 }, (_, i) => [`lo:c${page}-${i}`, `no:c${page}-${i}`]).flat();
  return [...faces, ...icons];
}

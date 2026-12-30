// Almacén por texto. 'meta' guarda el orden y los ajustes; cada libro vive en 'p:<id>'.
// El registro antiguo 'state' no se toca: es la vuelta atrás. Cada guardado es una sola transacción.
const sound = p => !!p && typeof p.id === 'string' && Array.isArray(p.chapters) && p.chapters.length > 0 && p.chapters.every(c => c?.doc?.type === 'doc');

export function createStore(db) {
  const seen = new Map();   // clave -> JSON que ya está en disco
  let broken = [];          // textos ilegibles: se conservan tal cual, nunca se borran

  const run = async (mode, fn) => {
    const d = await db();
    return new Promise((res, rej) => {
      const t = d.transaction('kv', mode), out = fn(t.objectStore('kv'));
      t.oncomplete = () => res(out);
      t.onerror = t.onabort = () => rej(t.error || new Error('guardado abortado'));
    });
  };
  const get = async k => (await run('readonly', s => s.get(k))).result;

  async function read() {
    seen.clear(); broken = [];
    const meta = await get('meta');
    if (meta === undefined) {
      const old = await get('state');
      if (old !== undefined && !(Array.isArray(old?.projects) && old.projects.length)) throw new Error('datos incompletos');
      return old;
    }
    if (!Array.isArray(meta?.order)) throw new Error('índice dañado');
    const { order, ...rest } = meta, projects = [];
    for (const id of order) {
      const p = await get('p:' + id);
      if (sound(p)) { projects.push(p); seen.set('p:' + id, JSON.stringify(p)); }
      else broken.push(id);
    }
    if (!projects.length) throw new Error('ningún texto legible');
    seen.set('meta', JSON.stringify(meta));
    return { ...rest, projects };
  }

  // La copia a disco (put) ocurre en el mismo instante en que se compara: nada puede colarse en medio
  async function write(state) {
    const written = [];
    try {
      await run('readwrite', s => {
        const { projects, ...rest } = state, keys = new Set(['meta']);
        const put = (key, value) => {
          const json = JSON.stringify(value);
          if (seen.get(key) === json) return;
          s.put(value, key); seen.set(key, json); written.push(key);
        };
        for (const p of projects) { keys.add('p:' + p.id); put('p:' + p.id, p); }
        put('meta', { ...rest, order: [...projects.map(p => p.id), ...broken] });
        for (const key of seen.keys()) if (!keys.has(key)) { s.delete(key); seen.delete(key); written.push(key); }
      });
    } catch (e) {
      // no llegó al disco: la próxima vez se escribe de nuevo (incluidos los borrados)
      for (const key of written) seen.set(key, '');
      throw e;
    }
  }

  return { read, write, get broken() { return broken.length; } };
}

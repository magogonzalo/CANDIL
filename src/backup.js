// Copias automáticas: una por día dentro de la app y, si se puede, también como archivo fuera de ella
const KEEP = 14;
export const day = () => new Date().toLocaleDateString('sv');

export function createBackups(idb, api) {
  const get = k => idb('readonly', s => s.get(k));
  const put = (k, v) => idb('readwrite', s => s.put(v, k));
  const index = async () => (await get('backups')) || [];
  const file = () => JSON.stringify({ candil: 1, projects: api.projects().map(({ sync, ...p }) => p), shows: api.shows?.() || [] });

  async function outside(text) {
    const name = `Candil-copia-${day()}.candil`;
    if (window.CandilAndroid?.backupFile) return window.CandilAndroid.backupFile(name, text);
    const dir = await get('backupdir').catch(() => null);
    if (!dir || (await dir.queryPermission({ mode: 'readwrite' })) !== 'granted') return;
    const w = await (await dir.getFileHandle(name, { create: true })).createWritable();
    await w.write(text); await w.close();
  }
  return {
    index, file,
    async run() {
      if (!api.projects().some(api.worth)) return;
      const text = file(), list = await index(), today = day();
      if (list[0]?.text === text.length && list[0]?.day === today && (await get('backup:' + today)) === text) return;
      await put('backup:' + today, text);
      const next = [{ day: today, time: Date.now(), text: text.length }, ...list.filter(x => x.day !== today)];
      for (const old of next.splice(KEEP)) await idb('readwrite', s => s.delete('backup:' + old.day));
      await put('backups', next);
      await outside(text).catch(e => console.warn('copia externa', e));
    },
    read: async d => JSON.parse(await get('backup:' + d)).projects,
    folder: async () => (await get('backupdir').catch(() => null))?.name || '',
    async chooseFolder() {
      const dir = await window.showDirectoryPicker({ mode: 'readwrite' });
      await put('backupdir', dir);
      await outside(file());
      return dir.name;
    },
    // el permiso de la carpeta hay que renovarlo con un toque del usuario en cada sesión
    async renew() {
      const dir = await get('backupdir').catch(() => null);
      if (dir && (await dir.queryPermission({ mode: 'readwrite' })) !== 'granted') await dir.requestPermission({ mode: 'readwrite' });
    },
  };
}

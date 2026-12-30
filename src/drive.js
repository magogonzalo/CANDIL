// Sincronización con el Google Drive del usuario. Solo ve los archivos que crea Candil (permiso drive.file).
const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const API = 'https://www.googleapis.com/drive/v3/files';
const UP = 'https://www.googleapis.com/upload/drive/v3/files';

const native = () => window.CandilAndroid;
export const clientId = settings => (native() ? settings.gAndroid || window.GOOGLE?.android : settings.gWeb || window.GOOGLE?.web) || '';

// Basta con que la app esté registrada en Google (Android) o lleve su identificador (web, Windows y Mac)
export const ready = settings => !!(native()?.googleToken || clientId(settings));

// En Android las peticiones salen desde la parte nativa
const waiting = new Map(); let n = 0;
window.candilHttp = (id, status, text) => { waiting.get(id)?.({ status, text }); waiting.delete(id); };
async function http(method, url, headers = {}, body = '') {
  if (native()) return new Promise(res => { const id = ++n; waiting.set(id, res); native().http(id, method, url, JSON.stringify(headers), body); });
  const r = await fetch(url, { method, headers, body: body || undefined });
  return { status: r.status, text: await r.text() };
}

let token = null;  // { value, until }
export const forget = () => { token = null; };
const form = o => new URLSearchParams(o).toString();
const FORM = { 'Content-Type': 'application/x-www-form-urlencoded' };
const secret = settings => settings.gSecret || window.GOOGLE?.androidSecret || '';

async function tokenRequest(params) {
  const r = await http('POST', 'https://oauth2.googleapis.com/token', FORM, form(params));
  const j = JSON.parse(r.text);
  if (r.status !== 200) throw Object.assign(new Error(j.error_description || j.error || 'Google rechazó el acceso'), { code: j.error });
  token = { value: j.access_token, until: Date.now() + (j.expires_in - 60) * 1000 };
  return j;
}

// En Android: acceso con código, el método de Google para apps sin navegador propio
async function deviceAuth(id, key, google, ui) {
  const r = await http('POST', 'https://oauth2.googleapis.com/device/code', FORM, form({ client_id: id, scope: SCOPE }));
  const d = JSON.parse(r.text || '{}');
  if (r.status !== 200) throw new Error(d.error_description || d.error || 'Google no dio el código. Revisa el ID de cliente');
  let cancelled = false, wait = (d.interval || 5) * 1000;
  ui.show(d.user_code, d.verification_url, () => cancelled = true);
  const end = Date.now() + d.expires_in * 1000;
  try {
    while (Date.now() < end && !cancelled) {
      await new Promise(res => setTimeout(res, wait));
      try {
        const j = await tokenRequest({ client_id: id, client_secret: key, device_code: d.device_code, grant_type: 'urn:ietf:params:oauth:grant-type:device_code' });
        google.refresh = j.refresh_token;
        return;
      } catch (e) {
        if (e.code === 'slow_down') wait += 5000;
        else if (e.code !== 'authorization_pending') throw e;
      }
    }
    throw new Error(cancelled ? 'Acceso cancelado' : 'El código caducó, inténtalo otra vez');
  } finally { ui.close(); }
}

function loadGis() {
  if (window.google?.accounts) return Promise.resolve();
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client'; s.onload = res; s.onerror = () => { s.remove(); rej(new Error('Sin conexión con Google')); };
    document.head.append(s);
  });
}

// En Android: se elige la cuenta del teléfono y Google pide permiso, sin códigos ni identificadores a la vista
let asked = null;
window.candilToken = (value, error) => { asked?.(value, error); asked = null; };
function accountToken(interactive) {
  return new Promise((res, rej) => {
    asked?.('', 'cancelado');
    asked = (value, error) => {
      if (value) { token = { value, until: Date.now() + 40 * 60000 }; return res(true); }
      if (!interactive) return res(false);
      rej(Object.assign(new Error(/UNREGISTERED|INVALID_CLIENT|INVALID_AUDIENCE/i.test(error) ? 'Google todavía no reconoce esta app: falta registrarla (Ajustes, Google Drive)'
        : /cancel/i.test(error) ? 'Acceso cancelado' : 'No se pudo entrar con Google: ' + error), { cancelled: /cancel/i.test(error) }));
    };
    native().googleToken(interactive);
  });
}

// interactive=true solo cuando el usuario toca el botón
export async function authorize(state, interactive, ui) {
  const id = clientId(state.settings), google = (state.google ||= {});
  if (token && token.until > Date.now()) return true;
  // quien ya conectó con código sigue igual; los demás entran con la cuenta del teléfono
  if (native()?.googleToken && !google.refresh) {
    try { return await accountToken(interactive); }
    catch (e) { if (e.cancelled || !id) throw e; }
  }
  if (!id) throw new Error('El acceso con Google todavía no está activado en esta versión (Ajustes, Google Drive)');
  if (native()) {
    if (google.refresh) {
      try { await tokenRequest({ client_id: id, client_secret: secret(state.settings), refresh_token: google.refresh, grant_type: 'refresh_token' }); return true; }
      catch (e) { if (!interactive) throw e; google.refresh = null; }
    }
    if (!interactive) return false;
    await deviceAuth(id, secret(state.settings), google, ui); return true;
  }
  if (location.protocol === 'file:') throw new Error('Drive no funciona abriendo el archivo suelto: usa la app de Windows o Mac, o publica el HTML en una web https');
  if (!interactive) return false;
  await loadGis();
  await new Promise((res, rej) => {
    window.google.accounts.oauth2.initTokenClient({
      client_id: id, scope: SCOPE,
      callback: r => { if (r.error) return rej(new Error(r.error)); token = { value: r.access_token, until: Date.now() + (r.expires_in - 60) * 1000 }; res(); },
      error_callback: () => rej(new Error('Se cerró la ventana de Google')),
    }).requestAccessToken({ prompt: google.on ? '' : 'consent' });
  });
  return true;
}

async function call(method, url, headers, body) {
  const r = await http(method, url, { Authorization: 'Bearer ' + token.value, ...headers }, body);
  if (r.status === 401) token = null;
  if (r.status >= 300) throw new Error('Google Drive respondió ' + r.status);
  return r.text;
}
const json = async (...a) => JSON.parse(await call(...a));

async function folder() {
  const q = "mimeType='application/vnd.google-apps.folder' and trashed=false and appProperties has { key='candil' and value='folder' }";
  const found = (await json('GET', `${API}?${new URLSearchParams({ q, fields: 'files(id)', orderBy: 'createdTime' })}`)).files;
  if (found.length) return found[0].id;
  return (await json('POST', API, { 'Content-Type': 'application/json' }, JSON.stringify({ name: 'Candil', mimeType: 'application/vnd.google-apps.folder', appProperties: { candil: 'folder' } }))).id;
}

// Las escaletas viajan juntas en un archivo aparte
async function syncShows(state, parent, file, result) {
  const local = () => state.shows || [], worth = list => list.filter(s => s.items?.length), mark = f => { state.showsSync = { rev: f.modifiedTime, hash: hash(JSON.stringify(local())) }; };
  const put = async () => {
    const meta = { name: 'Escaletas.candil-shows', appProperties: { candilShows: '1' }, trashed: false, ...(file ? {} : { parents: [parent] }) };
    const r = await multipart(file?.id, meta, JSON.stringify({ shows: local() }));
    mark(r);
  };
  if (!file) return worth(local()).length ? put() : null;
  const before = state.showsSync, dirty = !before || hash(JSON.stringify(local())) !== before.hash;
  if (before?.rev === file.modifiedTime) return dirty ? put() : null;
  const theirs = JSON.parse(await call('GET', `${API}/${file.id}?alt=media`)).shows || [];
  if (before && !dirty) { state.shows = theirs; result.changed = true; return mark(file); }
  // cambiaron en los dos sitios: se juntan, sin pisar ninguna
  const merged = [...theirs];
  for (const s of worth(local())) {
    const same = merged.find(x => x.id === s.id);
    if (!same) merged.push(s);
    else if (JSON.stringify(same) !== JSON.stringify(s)) merged.push({ ...s, id: Math.random().toString(36).slice(2, 10), name: `${s.name || 'Show'} (copia de este equipo)` });
  }
  state.shows = merged; result.changed = true;
  return put();
}

function multipart(fileId, meta, text) {
  const b = 'candil' + Math.random().toString(36).slice(2);
  const body = `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${b}\r\nContent-Type: application/json\r\n\r\n${text}\r\n--${b}--`;
  return json(fileId ? 'PATCH' : 'POST', `${UP}${fileId ? '/' + fileId : ''}?uploadType=multipart&fields=id,modifiedTime`, { 'Content-Type': `multipart/related; boundary=${b}` }, body);
}

async function upload(fileId, parent, p, text) {
  const meta = { name: `${p.title || 'Sin título'}.candil`, appProperties: { candilId: p.id }, trashed: false, ...(fileId ? {} : { parents: [parent] }) };
  return multipart(fileId, meta, text);
}

// Lo que viaja a Drive: el proyecto sin datos propios de este equipo
export const serialize = p => { const { sync, chapter, ...rest } = p; return JSON.stringify({ candil: 1, project: rest }); };
function hash(s) { let a = 0x811c9dc5; for (let i = 0; i < s.length; i++) a = Math.imul(a ^ s.charCodeAt(i), 16777619); return (a >>> 0).toString(36) + s.length; }
const untouched = p => !p.sync && !p.author && !p.cards.length && !['maps', 'events', 'boards', 'facts', 'sources', 'alphabets', 'pronunciation'].some(k => p[k]?.length) && !p.launch && p.chapters.every(c => !c.notes && !c.synopsis && !JSON.stringify(c.doc).includes('"text"'));

/* Fusión: nunca se pisa trabajo. Si un proyecto cambió en dos equipos, se guardan las dos copias. */
export async function sync(state, check) {
  const parent = await folder();
  const list = (await json('GET', `${API}?${new URLSearchParams({ q: `'${parent}' in parents`, fields: 'files(id,modifiedTime,trashed,appProperties)', pageSize: '1000' })}`)).files;
  const remote = new Map();
  for (const f of list.sort((a, b) => a.modifiedTime.localeCompare(b.modifiedTime))) if (f.appProperties?.candilId) remote.set(f.appProperties.candilId, f);
  const deleted = (state.deleted ||= {});
  const result = { up: 0, down: 0, conflicts: 0, changed: false };
  const download = async f => { const p = JSON.parse(await call('GET', `${API}/${f.id}?alt=media`)).project; check(p); return p; };
  const mark = (p, f) => { p.sync = { file: f.id, rev: f.modifiedTime, hash: hash(serialize(p)) }; };
  const put = async (p, f) => { const text = serialize(p); const r = await upload(f?.id, parent, p, text); p.sync = { file: r.id, rev: r.modifiedTime, hash: hash(text) }; result.up++; };
  const adopt = (p, f) => { mark(p, f); p.chapter = p.chapters[0].id; const i = state.projects.findIndex(x => x.id === p.id); if (i >= 0) state.projects[i] = p; else state.projects.push(p); result.down++; result.changed = true; };

  for (const [id, f] of remote) {
    const local = state.projects.find(p => p.id === id);
    if (!local) {
      if (f.trashed) { delete deleted[id]; continue; }
      if (deleted[id] && deleted[id] === f.modifiedTime) { await call('PATCH', `${API}/${f.id}`, { 'Content-Type': 'application/json' }, '{"trashed":true}'); delete deleted[id]; continue; }
      delete deleted[id];
      adopt(await download(f), f);
      continue;
    }
    const before = serialize(local), dirty = !local.sync || hash(before) !== local.sync.hash;
    if (f.trashed) {
      if (!dirty) { state.projects = state.projects.filter(p => p !== local); result.changed = true; } else await put(local, f);
    } else if (local.sync?.rev === f.modifiedTime) {
      if (dirty) await put(local, f);
    } else {
      const theirs = await download(f);
      const now = state.projects.find(p => p.id === id);
      if (!now) continue;
      if (serialize(theirs) === serialize(now)) mark(now, f);
      else if (now.sync && hash(serialize(now)) === now.sync.hash) adopt(theirs, f);
      else {
        const copy = { ...structuredClone(now), id: Math.random().toString(36).slice(2, 10), title: `${now.title} (copia de este equipo)`, sync: null };
        adopt(theirs, f); state.projects.push(copy); await put(copy); result.conflicts++;
        if (state.current === id) state.current = copy.id;
      }
    }
  }
  for (const p of [...state.projects]) if (!remote.has(p.id) && !untouched(p)) await put(p);
  // el libro vacío que trae la app nueva sobra cuando ya llegaron los de Drive
  if (state.projects.some(p => p.sync)) {
    const keep = state.projects.filter(p => !(untouched(p) && p.title === 'Mi primer libro'));
    if (keep.length < state.projects.length) { state.projects = keep; result.changed = true; }
  }
  await syncShows(state, parent, list.find(f => f.appProperties?.candilShows && !f.trashed), result);
  if (!state.projects.some(p => p.id === state.current)) state.current = state.projects[0]?.id;
  return result;
}

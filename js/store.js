// État en mémoire + enregistrement + sauvegarde JSON.
import * as db from './db.js';
import { COLORS, cleanUrl, isKey, today, keyOf, uid } from './core.js';

export const state = { tasks: [], routines: [], shortcuts: [], categories: [], meta: {} };
let onError = () => {};
export const onSaveError = (fn) => { onError = fn; };

const DEFAULT_CATS = [
  { id: 'cours', name: 'Cours', color: 'blue' },
  { id: 'alternance', name: 'Alternance', color: 'orange' },
  { id: 'perso', name: 'Perso', color: 'aqua' },
];

/* ---------- Normalisation : complète les champs manquants, neutralise les valeurs invalides ---------- */
const str = (v, max) => (typeof v === 'string' ? v : '').slice(0, max);
const num = (v, min, max, def) => (Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : def);
const id = (v) => (typeof v === 'string' && /^[\w-]{1,64}$/.test(v) ? v : uid());
const color = (v) => (COLORS.includes(v) ? v : 'blue');
const stamp = (v) => num(v, 0, 8e15, Date.now());
const base = (x) => ({ id: id(x.id), createdAt: stamp(x.createdAt), updatedAt: num(x.updatedAt, 0, 8e15, 0) });

const NORMALIZE = {
  tasks(x) {
    const title = str(x.title, 200).trim();
    if (!title) return null;
    const status = ['todo', 'doing', 'done'].includes(x.status) ? x.status : 'todo';
    const progress = status === 'done' ? 100 : Math.round(num(x.progress, 0, 100, 0));
    return {
      ...base(x), title, desc: str(x.desc, 5000), cat: typeof x.cat === 'string' ? id(x.cat) : null,
      prio: Math.round(num(x.prio, 1, 3, 2)), progress, status,
      before: Math.round(num(x.before, 0, 100, 0)),
      deadline: isKey(x.deadline) ? x.deadline : null,
      doneAt: status === 'done' ? stamp(x.doneAt) : null,
      subs: (Array.isArray(x.subs) ? x.subs : []).filter((s) => s && str(s.title, 200).trim())
        .map((s) => ({ id: id(s.id), title: str(s.title, 200), done: !!s.done })),
    };
  },
  routines(x) {
    const title = str(x.title, 200).trim();
    if (!title) return null;
    const b = base(x);
    const sched = (Array.isArray(x.sched) ? x.sched : []).filter((s) => s && isKey(s.from) && ['daily', 'days', 'weekly', 'monthly'].includes(s.freq))
      .map((s) => ({ from: s.from, freq: s.freq, days: [...new Set((Array.isArray(s.days) ? s.days : []).filter((d) => d >= 1 && d <= 7 && Number.isInteger(d)))].sort() }))
      .filter((s) => s.freq !== 'days' || s.days.length)
      .sort((a, c) => a.from.localeCompare(c.from));
    if (!sched.length) sched.push({ from: keyOf(new Date(b.createdAt)), freq: 'daily', days: [] });
    return { ...b, title, color: color(x.color), sched, log: [...new Set((Array.isArray(x.log) ? x.log : []).filter(isKey))].sort() };
  },
  shortcuts(x) {
    const name = str(x.name, 60).trim(), url = cleanUrl(x.url);
    if (!name || !url) return null;
    return { ...base(x), name, url, icon: str(x.icon, 16) || '🔗', color: color(x.color), fav: !!x.fav, order: num(x.order, -1e9, 1e9, 1e6) };
  },
  categories(x) {
    const name = str(x.name, 40).trim();
    return name ? { ...base(x), name, color: color(x.color), order: num(x.order, -1e9, 1e9, 1e6) } : null;
  },
};
const clean = (store, list) => (Array.isArray(list) ? list : []).filter((x) => x && typeof x === 'object').map(NORMALIZE[store]).filter(Boolean);
const sortAll = () => {
  for (const s of ['shortcuts', 'categories']) state[s].sort((a, b) => a.order - b.order || a.createdAt - b.createdAt);
};

export async function load() {
  const raw = await db.loadAll();
  state.meta = raw.meta;
  for (const s of db.STORES) state[s] = clean(s, raw[s]);
  if (!raw.meta.seeded) {
    if (!state.categories.length) {
      state.categories = clean('categories', DEFAULT_CATS.map((c, i) => ({ ...c, order: i })));
      await db.put('categories', ...state.categories);
    }
    await setMeta('seeded', true);
  }
  sortAll();
}

const guard = async (p) => { try { await p; return true; } catch (e) { console.error(e); onError(e); return false; } };

export function save(store, ...items) {
  for (const x of items) {
    x.updatedAt = Date.now();
    x.createdAt ||= Date.now();
    const i = state[store].findIndex((y) => y.id === x.id);
    if (i < 0) state[store].push(x); else state[store][i] = x;
  }
  sortAll();
  return guard(db.put(store, ...items));
}
export function del(store, key) {
  state[store] = state[store].filter((x) => x.id !== key);
  return guard(db.remove(store, key));
}
export function setMeta(k, v) { state.meta[k] = v; return guard(db.setMeta(k, v)); }

/* ---------- Sauvegarde ---------- */
export function exportJson() {
  const data = {};
  for (const s of db.STORES) data[s] = state[s];
  return JSON.stringify({ app: 'panel-perso', format: 1, exportedAt: new Date().toISOString(), data }, null, 2);
}
export const backupName = () => `panel-sauvegarde-${today()}.json`;

export function parseBackup(text) {
  let j;
  try { j = JSON.parse(text); } catch { throw new Error("Ce fichier n'est pas un JSON valide."); }
  if (j?.app !== 'panel-perso' || !j.data || typeof j.data !== 'object') throw new Error("Ce fichier n'est pas une sauvegarde de Panel.");
  if (j.format > 1) throw new Error("Cette sauvegarde vient d'une version plus récente : mets l'app à jour d'abord.");
  const data = {};
  for (const s of db.STORES) data[s] = clean(s, j.data[s]);
  return { data, exportedAt: j.exportedAt };
}
export async function importBackup(data, replace) {
  const next = {};
  for (const s of db.STORES) {
    const map = new Map(replace ? [] : state[s].map((x) => [x.id, x]));
    for (const x of data[s]) { const y = map.get(x.id); if (!y || x.updatedAt > y.updatedAt) map.set(x.id, x); }
    next[s] = [...map.values()];
  }
  await db.writeAll(next, replace);
  Object.assign(state, next);
  sortAll();
}

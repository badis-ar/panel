// Accès IndexedDB. RÈGLE : ne jamais supprimer ni vider un magasin lors d'une montée de version.
// Pour faire évoluer le schéma : augmenter DB_VERSION et AJOUTER un bloc « if (old < n) ».
const DB_NAME = 'panel-perso'; // propre à cette app : l'origine github.io est partagée entre tes sites
const DB_VERSION = 1;
export const STORES = ['tasks', 'routines', 'shortcuts', 'categories'];
let opening = null;

function open() {
  opening ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = req.result, old = e.oldVersion;
      if (old < 1) {
        for (const s of STORES) db.createObjectStore(s, { keyPath: 'id' });
        db.createObjectStore('meta');
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => { db.close(); opening = null; };
      db.onclose = () => { opening = null; };
      resolve(db);
    };
    req.onerror = () => { opening = null; reject(req.error); };
  });
  return opening;
}

async function run(stores, mode, fn, retry = true) {
  try {
    const db = await open();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(stores, mode);
      const out = fn(tx);
      tx.oncomplete = () => resolve(out);
      tx.onerror = tx.onabort = () => reject(tx.error || new Error('Transaction annulée'));
    });
  } catch (e) {
    // iOS peut couper la connexion quand l'app reste en arrière-plan : on rouvre une fois.
    if (!retry || e?.name === 'QuotaExceededError') throw e;
    opening = null;
    return run(stores, mode, fn, false);
  }
}

export async function loadAll() {
  const reqs = await run([...STORES, 'meta'], 'readonly', (tx) => {
    const o = {};
    for (const s of STORES) o[s] = tx.objectStore(s).getAll();
    o.metaKeys = tx.objectStore('meta').getAllKeys();
    o.metaVals = tx.objectStore('meta').getAll();
    return o;
  });
  const out = { meta: {} };
  for (const s of STORES) out[s] = reqs[s].result;
  reqs.metaKeys.result.forEach((k, i) => { out.meta[k] = reqs.metaVals.result[i]; });
  return out;
}
export const put = (store, ...items) => run([store], 'readwrite', (tx) => { for (const x of items) tx.objectStore(store).put(x); });
export const setMeta = (k, v) => run(['meta'], 'readwrite', (tx) => { tx.objectStore('meta').put(v, k); });
export const remove = (store, id) => run([store], 'readwrite', (tx) => { tx.objectStore(store).delete(id); });
// Tout ou rien : si l'écriture échoue, les données d'avant restent intactes.
export const writeAll = (data, clear) => run(STORES, 'readwrite', (tx) => {
  for (const s of STORES) {
    const os = tx.objectStore(s);
    if (clear) os.clear();
    for (const x of data[s]) os.put(x);
  }
});

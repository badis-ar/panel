import * as c from './core.js';
import * as views from './views.js';
import * as forms from './forms.js';
import { icon, toast } from './ui.js';
import { state, load, save, setMeta, onSaveError } from './store.js';

const $ = (s) => document.querySelector(s);
const TABS = { accueil: ['Accueil', 'home'], taches: ['Tâches', 'tasks'], routines: ['Routines', 'routines'], stats: ['Stats', 'stats'], raccourcis: ['Raccourcis', 'links'] };
const ADD = { accueil: forms.taskForm, taches: forms.taskForm, routines: forms.routineForm, raccourcis: forms.linkForm };
let tab = TABS[location.hash.slice(1)] ? location.hash.slice(1) : 'accueil';
let filters = { ...views.FILTERS }, editing = false, shownDay = c.today(), version = '–';

function render() {
  shownDay = c.today();
  const [title] = TABS[tab];
  $('#title').textContent = tab === 'accueil' ? "Aujourd'hui" : title;
  $('#sub').textContent = c.toDate(shownDay).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  $('[data-act=theme]').innerHTML = icon(document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon');
  $('[data-act=settings]').innerHTML = icon('gear');
  const fab = $('#fab'); fab.innerHTML = icon('plus'); fab.hidden = !ADD[tab] || (tab === 'raccourcis' && editing);
  $('#tabs').innerHTML = Object.entries(TABS).map(([k, [l, i]]) => `<button data-act="tab" data-v="${k}"${k === tab ? ' aria-current="page"' : ''}>${icon(i)}<span>${l}</span></button>`).join('');
  $('#view').innerHTML = { accueil: views.home, taches: () => views.tasks(filters), routines: views.routines, stats: views.stats, raccourcis: () => views.links(editing) }[tab]();
}
function go(k) {
  if (k === tab) return scrollTo({ top: 0, behavior: 'smooth' });
  tab = k; editing = false;
  history.replaceState(null, '', `#${k}`);
  render();
  scrollTo(0, 0);
  const v = $('#view'); v.classList.remove('enter'); v.offsetWidth; v.classList.add('enter');
}
function setFilter(k, v) { filters[k] = v; setMeta('filters', { ...filters }); render(); }

const find = (s, id) => state[s].find((x) => x.id === id);
// Laisse l'animation de la coche se jouer avant de déplacer la ligne.
function tick(btn, store, obj) {
  btn.classList.toggle('on'); btn.classList.add('pop');
  save(store, obj);
  setTimeout(render, 280);
}
async function saveOrder(ids) {
  const l = ids.map((id) => find('shortcuts', id));
  l.forEach((s, i) => { s.order = i; });
  await save('shortcuts', ...l);
}
async function move(id, n) {
  const ids = state.shortcuts.map((s) => s.id), i = ids.indexOf(id);
  ids.splice(i + n, 0, ids.splice(i, 1)[0]);
  await saveOrder(ids); render();
}

const ACT = {
  tab: (b) => go(b.dataset.v),
  add: () => ADD[tab](),
  theme: () => { window.panelTheme.set(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'); render(); },
  settings: () => forms.settings({ version, checkUpdate }),
  'new-task': () => forms.taskForm(), 'new-routine': () => forms.routineForm(), 'new-link': () => forms.linkForm(),
  'task-open': (b) => forms.taskForm(b.dataset.id),
  'task-check': (b) => tick(b, 'tasks', c.toggleDone(find('tasks', b.dataset.id))),
  'routine-open': (b) => forms.routineDetail(b.dataset.id),
  'routine-check': (b) => tick(b, 'routines', c.toggleRoutine(find('routines', b.dataset.id))),
  'link-open': (b) => forms.linkForm(b.dataset.id),
  'link-up': (b) => move(b.dataset.id, -1), 'link-down': (b) => move(b.dataset.id, 1),
  'edit-links': () => { editing = !editing; render(); },
  'f-status': (b) => setFilter('status', b.dataset.v),
  'f-reset': () => { filters = { ...views.FILTERS, status: 'all', sort: filters.sort }; setFilter('cat', ''); },
  'hide-install': () => { setMeta('hideInstall', true); render(); },
  tip: showTip,
  update: () => { waiting?.postMessage('activate'); },
};
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (!b || b.closest('dialog')) return;
  ACT[b.dataset.act](b);
});
document.addEventListener('change', (e) => { const k = e.target.dataset?.filter; if (k) setFilter(k, e.target.value); });

/* Info-bulle des graphiques (toucher, survol ou clavier) */
function showTip(g) {
  document.querySelectorAll('.tip-b').forEach((x) => x.remove());
  document.querySelectorAll('.col.sel').forEach((x) => x.classList.remove('sel'));
  g.classList.add('sel');
  const t = document.createElement('div');
  t.className = 'tip-b'; t.textContent = g.dataset.tip;
  t.style.left = `${Math.max(30, Math.min(70, g.dataset.x))}%`;
  g.closest('.chart').append(t);
}
for (const ev of ['mouseover', 'focusin']) document.addEventListener(ev, (e) => { const g = e.target.closest?.('.col'); if (g && !g.classList.contains('sel')) showTip(g); });

/* Glisser-déposer des raccourcis : on déplace les voisins, jamais l'élément tenu. */
document.addEventListener('pointerdown', (e) => {
  const li = e.target.closest('.grip')?.closest('li');
  if (!li || !e.isPrimary) return;
  e.preventDefault();
  const ul = li.parentNode;
  let y0 = e.clientY;
  li.classList.add('drag');
  const mv = (ev) => {
    let dy = ev.clientY - y0;
    const pr = li.previousElementSibling, nx = li.nextElementSibling;
    if (nx && dy > nx.offsetHeight / 2) { const top = li.offsetTop; ul.insertBefore(nx, li); y0 += li.offsetTop - top; }
    else if (pr && -dy > pr.offsetHeight / 2) { const top = li.offsetTop; ul.insertBefore(pr, li.nextSibling); y0 += li.offsetTop - top; }
    li.style.transform = `translateY(${ev.clientY - y0}px)`;
  };
  const up = async () => {
    for (const [n, f] of [['pointermove', mv], ['pointerup', up], ['pointercancel', up]]) document.removeEventListener(n, f);
    await saveOrder([...ul.children].map((x) => x.dataset.id));
    render();
  };
  for (const [n, f] of [['pointermove', mv], ['pointerup', up], ['pointercancel', up]]) document.addEventListener(n, f);
});

/* Nouveau jour : les routines se remettent à zéro même si l'app est restée ouverte. */
const wake = () => { if (!document.hidden && shownDay !== c.today()) render(); };
document.addEventListener('visibilitychange', () => { wake(); if (!document.hidden) reg?.update().catch(() => {}); });
addEventListener('pageshow', wake);
setInterval(wake, 30000);

/* ---------- Service worker : hors ligne et mises à jour ---------- */
let reg = null, waiting = null;
function offer(sw) {
  waiting = sw;
  $('#banner').innerHTML = '<div class="card update"><span>Nouvelle version disponible</span><button class="btn primary" data-act="update">Mettre à jour</button></div>';
}
async function initSW() {
  if (!('serviceWorker' in navigator)) return;
  const had = !!navigator.serviceWorker.controller;
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (had && !reloading) { reloading = true; location.reload(); } else askVersion();
  });
  reg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
  const watch = (sw) => sw?.addEventListener('statechange', () => { if (sw.state === 'installed' && navigator.serviceWorker.controller) offer(sw); });
  if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
  watch(reg.installing);
  reg.addEventListener('updatefound', () => watch(reg.installing));
  askVersion();
}
function askVersion() {
  const sw = navigator.serviceWorker.controller;
  if (!sw) return;
  const ch = new MessageChannel();
  ch.port1.onmessage = (e) => { version = e.data; };
  sw.postMessage('version', [ch.port2]);
}
async function checkUpdate() {
  if (!reg) return toast('Mises à jour indisponibles dans ce navigateur.', true);
  try {
    await reg.update();
    toast(reg.installing || reg.waiting ? 'Nouvelle version trouvée : ferme les réglages pour l’installer.' : "L'app est à jour.");
  } catch { toast('Vérification impossible : es-tu hors ligne ?', true); }
}

/* ---------- Démarrage ---------- */
onSaveError((e) => toast(e?.name === 'QuotaExceededError' ? "Stockage plein : la modification n'est pas enregistrée." : "La modification n'a pas pu être enregistrée.", true));
forms.onChange(render);
initSW().catch(console.error);
try {
  await load();
  for (const k in filters) if (typeof state.meta.filters?.[k] === 'string') filters[k] = state.meta.filters[k];
  if (filters.cat && filters.cat !== '-' && !find('categories', filters.cat)) filters.cat = '';
  render();
  $('#view').classList.add('enter');
  navigator.storage?.persist?.().catch(() => {});
} catch (e) {
  console.error(e);
  $('#view').innerHTML = '<section class="card empty"><span>⚠️</span><p>Impossible de lire tes données. Elles n’ont pas été effacées : ferme complètement l’app, puis rouvre-la. En navigation privée, le stockage peut être bloqué.</p></section>';
}

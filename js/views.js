// Les cinq écrans : chaque fonction renvoie du HTML à partir de l'état.
import * as c from './core.js';
import { icon } from './ui.js';
import { state } from './store.js';

const { esc } = c;
const catOf = (id) => state.categories.find((x) => x.id === id);
const card = (title, body, extra = '') => `<section class="card"><div class="card-h"><h2>${title}</h2>${extra}</div>${body}</section>`;
const empty = (emoji, text, act = '', label = '') =>
  `<div class="empty"><span>${emoji}</span><p>${text}</p>${act ? `<button class="btn primary" data-act="${act}">${label}</button>` : ''}</div>`;
const check = (act, id, on, label) =>
  `<button class="check${on ? ' on' : ''}" data-act="${act}" data-id="${id}" role="checkbox" aria-checked="${on}" aria-label="${esc(label)}"><span>${icon('check')}</span></button>`;

export function ring(pct, size = 96) {
  const r = 42, len = 2 * Math.PI * r;
  return `<svg class="ring" width="${size}" height="${size}" viewBox="0 0 100 100" role="img" aria-label="${pct} %">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" class="g1"/><stop offset="1" class="g2"/></linearGradient></defs>
    <circle cx="50" cy="50" r="${r}" class="ring-bg"/>
    ${pct ? `<circle cx="50" cy="50" r="${r}" class="ring-fg" stroke="url(#g)" stroke-dasharray="${(len * pct) / 100} ${len}" transform="rotate(-90 50 50)"/>` : ''}
    <text x="50" y="51" class="ring-t">${pct} %</text></svg>`;
}

function taskRow(t) {
  const cat = catOf(t.cat), late = c.isLate(t), done = t.status === 'done';
  const subs = t.subs.length ? `<span class="chip">${t.subs.filter((s) => s.done).length}/${t.subs.length} étapes</span>` : '';
  const when = !t.deadline ? '' : done ? `<span class="chip">${icon('cal')}${c.shortDate(t.deadline)}</span>`
    : `<span class="chip${late ? ' late' : t.deadline === c.today() ? ' now' : ''}">${icon(late ? 'alert' : 'cal')}${c.deadlineLabel(t.deadline)}</span>`;
  return `<li class="row${done ? ' done' : ''}">${check('task-check', t.id, done, `Terminer : ${t.title}`)}
    <button class="row-main" data-act="task-open" data-id="${t.id}">
      <span class="row-t">${esc(t.title)}</span>
      <span class="chips">${cat ? `<span class="chip"><i class="dot c-${cat.color}"></i>${esc(cat.name)}</span>` : ''}${when}${subs}<span class="chip prio p${t.prio}">${c.PRIO[t.prio]}</span></span>
      ${done ? '' : `<span class="bar-line"><span class="bar"><i style="width:${t.progress}%"></i></span><em>${t.progress} %</em></span>`}
    </button></li>`;
}
const rows = (l) => `<ul class="rows">${l.map(taskRow).join('')}</ul>`;

function routineRow(r, compact) {
  const s = c.routineState(r), n = c.streaks(r).current, t = c.today();
  const mini = compact ? '' : `<span class="mini" aria-hidden="true">${[6, 5, 4, 3, 2, 1, 0].map((i) => {
    const k = c.addDays(t, -i);
    return `<i class="${r.log.includes(k) ? `on c-${r.color}` : c.canToggleDay(r, k) ? '' : 'off'}"></i>`;
  }).join('')}</span>`;
  const main = `<span class="row-t">${esc(r.title)}</span><span class="chips"><span class="chip">${esc(c.schedLabel(r))}</span>
    ${n ? `<span class="chip">🔥 ${c.streakLabel(r, n)}</span>` : ''}</span>${mini}`;
  return `<li class="row${s.done ? ' done' : ''}">${s.due ? check('routine-check', r.id, s.done, r.title) : '<span class="check rest"><span></span></span>'}
    <button class="row-main" data-act="routine-open" data-id="${r.id}">${main}</button></li>`;
}

export const tile = (s) => {
  const web = /^https?:/i.test(s.url);
  return `<a class="tile" href="${esc(s.url)}"${web ? ' target="_blank" rel="noopener noreferrer"' : ''}><span class="app c-${s.color}">${esc(s.icon)}</span><b>${esc(s.name)}</b></a>`;
};

/* ---------- Accueil ---------- */
export function home() {
  const h = c.homeData(state.tasks), t = c.today();
  const rts = state.routines.filter((r) => c.routineState(r, t).show);
  const rDone = rts.filter((r) => c.routineState(r, t).done).length;
  const favs = state.shortcuts.filter((s) => s.fav);
  const ios = /iPhone|iPad/.test(navigator.userAgent) && !navigator.standalone && !state.meta.hideInstall;
  return `${ios ? `<section class="card tip"><p><b>Installe Panel avant de saisir tes données.</b> Touche Partager, puis « Sur l'écran d'accueil ». Safari et l'app installée ne partagent pas leurs données.</p><button class="link" data-act="hide-install">Masquer</button></section>` : ''}
  <section class="card hero">${ring(h.global, 112)}<div><h2>Progression globale</h2>
    <p>${h.open ? `${h.open} tâche${h.open > 1 ? 's actives' : ' active'}` : 'Aucune tâche ouverte'}</p>
    <p>${h.weekDone} terminée${h.weekDone > 1 ? 's' : ''} cette semaine</p>${rts.length ? `<p>${rDone}/${rts.length} routine${rts.length > 1 ? 's' : ''} du jour</p>` : ''}</div></section>
  ${h.late.length ? card('En retard', rows(h.late), `<span class="count late">${h.late.length}</span>`) : ''}
  ${card('Tâches du jour', h.day.length ? rows(h.day) : empty('☀️', "Rien de prévu aujourd'hui.", 'new-task', 'Ajouter une tâche'))}
  ${card('Routines du jour', rts.length ? `<ul class="rows">${rts.map((r) => routineRow(r, true)).join('')}</ul>`
    : empty('🔁', state.routines.length ? "Pas de routine aujourd'hui." : 'Crée ta première routine.', state.routines.length ? '' : 'new-routine', 'Nouvelle routine'), rts.length ? `<span class="count">${rDone}/${rts.length}</span>` : '')}
  ${h.next.length ? card('Prochaines deadlines', rows(h.next)) : ''}
  ${favs.length ? card('Favoris', `<div class="tiles">${favs.map(tile).join('')}</div>`) : ''}`;
}

/* ---------- Tâches ---------- */
export const FILTERS = { status: 'open', cat: '', prio: '', sort: 'deadline' };
export function tasks(f) {
  const st = { open: 'Actives', todo: 'À faire', doing: 'En cours', done: 'Terminées', all: 'Toutes' };
  const opt = (v, l, cur) => `<option value="${esc(v)}"${String(cur) === String(v) ? ' selected' : ''}>${esc(l)}</option>`;
  const list = c.sortTasks(state.tasks.filter((t) =>
    (f.status === 'all' || (f.status === 'open' ? t.status !== 'done' : t.status === f.status))
    && (!f.cat || (f.cat === '-' ? !catOf(t.cat) : t.cat === f.cat)) && (!f.prio || t.prio === +f.prio)), f.sort, state.categories);
  return `<div class="scroll-x">${Object.entries(st).map(([k, l]) => `<button class="pill${f.status === k ? ' on' : ''}" data-act="f-status" data-v="${k}" aria-pressed="${f.status === k}">${l}</button>`).join('')}</div>
  <div class="selects">
    <label>Catégorie<select data-filter="cat">${opt('', 'Toutes', f.cat)}${state.categories.map((x) => opt(x.id, x.name, f.cat)).join('')}${opt('-', 'Sans catégorie', f.cat)}</select></label>
    <label>Priorité<select data-filter="prio">${opt('', 'Toutes', f.prio)}${[3, 2, 1].map((p) => opt(p, c.PRIO[p], f.prio)).join('')}</select></label>
    <label>Trier par<select data-filter="sort">${opt('deadline', 'Deadline', f.sort)}${opt('priority', 'Priorité', f.sort)}${opt('category', 'Catégorie', f.sort)}</select></label>
  </div>
  <section class="card">${list.length ? rows(list) : state.tasks.length ? empty('🔍', 'Aucune tâche avec ces filtres.', 'f-reset', 'Réinitialiser les filtres') : empty('📝', 'Aucune tâche pour le moment.', 'new-task', 'Ajouter une tâche')}</section>`;
}

/* ---------- Routines ---------- */
export function routines() {
  if (!state.routines.length) return `<section class="card">${empty('🔁', 'Une routine se coche, puis se remet à zéro toute seule à chaque période.', 'new-routine', 'Nouvelle routine')}</section>`;
  const g = { todo: [], done: [], rest: [] };
  for (const r of [...state.routines].sort((a, b) => a.createdAt - b.createdAt)) {
    const s = c.routineState(r);
    g[!s.due ? 'rest' : s.done ? 'done' : 'todo'].push(r);
  }
  const part = (t, l) => (l.length ? card(t, `<ul class="rows">${l.map((r) => routineRow(r)).join('')}</ul>`, `<span class="count">${l.length}</span>`) : '');
  return part('À cocher', g.todo) + part('Faites', g.done) + part("Pas aujourd'hui", g.rest);
}

/* ---------- Stats ---------- */
const table = (head, l) => `<details><summary>Voir les données</summary><table><tr>${head.map((x) => `<th>${x}</th>`).join('')}</tr>${l.map((r) => `<tr>${r.map((x) => `<td>${esc(x)}</td>`).join('')}</tr>`).join('')}</table></details>`;
const toShort = (k) => { const [, m, d] = k.split('-'); return `${d}/${m}`; };

function columns(data, { unit = '', max, label }) {
  const W = 320, H = 150, top = 20, base = 124, left = 30, step = (W - left) / data.length;
  const y = (v) => base - (v / max) * (base - top);
  const f = (v) => (v == null ? 'aucune donnée' : `${v}${unit}`);
  const last = data.length - 1;
  return `<div class="chart"><svg viewBox="0 0 ${W} ${H}" role="group" aria-label="${label}">
    ${[0, max / 2, max].map((v) => `<line x1="${left}" x2="${W}" y1="${y(v)}" y2="${y(v)}" class="grid"/><text x="${left - 6}" y="${y(v) + 4}" class="ax" text-anchor="end">${v}</text>`).join('')}
    ${data.map((d, i) => {
      const x = left + i * step + step / 2, w = Math.min(22, step - 8), h = base - y(d.value || 0), r = Math.min(4, h);
      const tip = `Semaine du ${toShort(d.week)} : ${f(d.value)}`;
      return `<g class="col" tabindex="0" role="img" aria-label="${tip}" data-act="tip" data-tip="${tip}" data-x="${(x / W) * 100}">
        <rect x="${x - step / 2}" y="0" width="${step}" height="${H}" fill="transparent"/>
        ${h > 0 ? `<path class="mark" d="M${x - w / 2} ${base}v${-(h - r)}q0 ${-r} ${r} ${-r}h${w - 2 * r}q${r} 0 ${r} ${r}v${h - r}z"/>` : ''}
        ${i === last && d.value ? `<text x="${x}" y="${base - h - 6}" class="val" text-anchor="middle">${f(d.value)}</text>` : ''}
        ${(last - i) % 2 === 0 ? `<text x="${x}" y="142" class="ax" text-anchor="middle">${toShort(d.week)}</text>` : ''}</g>`;
    }).join('')}</svg></div>${table(['Semaine du', 'Valeur'], data.map((d) => [toShort(d.week), f(d.value)]))}`;
}
const meter = (name, color, v) => `<li><div><span>${color ? `<i class="dot c-${color}"></i>` : ''}${esc(name)}</span><b>${v == null ? '–' : `${v} %`}</b></div><span class="bar big"><i class="${color ? `c-${color}` : ''}" style="width:${v || 0}%"></i></span></li>`;

export function stats() {
  const T = state.tasks, wt = c.tasksPerWeek(T), cats = c.progressByCategory(T, state.categories), d = c.deadlineStats(T);
  const top = Math.max(4, ...wt.map((x) => x.value)), max = Math.ceil(top / 4) * 4;
  const seg = [['ok', "À temps", d.ok, 'check'], ['late', 'Fini en retard', d.late, 'cal'], ['over', 'Dépassée, pas finie', d.overdue, 'alert']];
  const R = state.routines, wr = c.routinesPerWeek(R);
  return card('Tâches terminées par semaine', wt.some((x) => x.value) ? columns(wt, { max, label: 'Tâches terminées par semaine' }) : empty('📊', 'Termine une tâche pour voir ce graphique.'))
  + card('Avancement par catégorie', cats.length ? `<p class="hint">Moyenne de toutes les tâches, terminées comprises</p><ul class="meters">${cats.map((x) => meter(`${x.name} (${x.count})`, x.color, x.value)).join('')}</ul>` : empty('🗂️', 'Aucune tâche pour le moment.'))
  + card('Respect des deadlines', d.total ? `<p class="big-n">${d.pct} %<small>à temps sur ${d.total} échéance${d.total > 1 ? 's' : ''}</small></p>
    <div class="seg" role="img" aria-label="${seg.map((s) => `${s[1]} : ${s[2]}`).join(', ')}">${seg.filter((s) => s[2]).map((s) => `<i class="s-${s[0]}" style="flex:${s[2]}"></i>`).join('')}</div>
    <ul class="legend">${seg.map((s) => `<li><span class="s-${s[0]}">${icon(s[3])}</span>${s[1]}<b>${s[2]}</b></li>`).join('')}</ul>` : empty('⏰', "Aucune échéance passée ou terminée."))
  + card('Régularité des routines', wr.some((x) => x.value != null) ? `<p class="hint">Part des routines réussies, en % par semaine</p>${columns(wr, { unit: ' %', max: 100, label: 'Régularité des routines par semaine' })}
    <h3>30 derniers jours</h3><ul class="meters">${R.map((r) => meter(r.title, r.color, c.rate(r))).join('')}</ul>` : empty('🔁', 'Coche une routine pour voir ta régularité.'));
}

/* ---------- Raccourcis ---------- */
export function links(editing) {
  const l = state.shortcuts;
  if (!l.length) return `<section class="card">${empty('🚀', 'Ajoute tes sites et tes apps préférés.', 'new-link', 'Nouveau raccourci')}</section>`;
  const head = `<div class="tools"><button class="pill${editing ? ' on' : ''}" data-act="edit-links">${editing ? 'Terminé' : 'Modifier'}</button></div>`;
  if (!editing) return `${head}<section class="card"><div class="tiles">${l.map(tile).join('')}</div></section>`;
  return `${head}<section class="card"><p class="hint">Glisse la poignée ou utilise les flèches pour réorganiser.</p><ul class="rows" id="sortable">${l.map((s, i) => `<li class="row sort" data-id="${s.id}">
    <button class="row-main flat" data-act="link-open" data-id="${s.id}" aria-label="Modifier ${esc(s.name)}"><span class="app s c-${s.color}">${esc(s.icon)}</span><span class="row-t">${esc(s.name)}${s.fav ? ' ★' : ''}</span></button>
    <button class="mv" data-act="link-up" data-id="${s.id}" aria-label="Monter ${esc(s.name)}"${i ? '' : ' disabled'}>${icon('up')}</button>
    <button class="mv" data-act="link-down" data-id="${s.id}" aria-label="Descendre ${esc(s.name)}"${i < l.length - 1 ? '' : ' disabled'}>${icon('down')}</button>
    <span class="grip" aria-hidden="true">${icon('grip')}</span></li>`).join('')}</ul></section>`;
}

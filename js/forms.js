// Feuilles de saisie : tâche, routine, raccourci, réglages.
import * as c from './core.js';
import { icon, sheet, confirmBox, toast, flagField } from './ui.js';
import { state, save, del, setMeta, exportJson, backupName, parseBackup, importBackup } from './store.js';

const { esc } = c;
let refresh = () => {};
export const onChange = (fn) => { refresh = fn; };
const saved = (ok, msg) => { refresh(); if (ok) toast(msg); };

const segCtl = (name, opts, cur) => `<div class="segctl" role="group">${opts.map(([v, l]) => `<button type="button" data-do="${name}" data-v="${v}" aria-pressed="${String(v) === String(cur)}">${l}</button>`).join('')}</div>`;
const press = (d, name, v) => d.querySelectorAll(`[data-do="${name}"]`).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === String(v))));
const swatches = (cur, name = 'color') => `<div class="swatches">${c.COLORS.map((x) => `<button type="button" class="c-${x}" data-do="${name}" data-v="${x}" aria-pressed="${x === cur}" aria-label="${c.COLOR_NAMES[x]}"></button>`).join('')}</div>`;

/* ---------- Tâche ---------- */
export function taskForm(id) {
  const src = state.tasks.find((t) => t.id === id);
  const t = src ? structuredClone(src) : { id: c.uid(), title: '', desc: '', cat: state.categories[0]?.id ?? null, prio: 2, progress: 0, status: 'todo', before: 0, deadline: null, doneAt: null, subs: [] };
  const subRows = () => t.subs.map((s, i) => `<li><button type="button" class="check sm${s.done ? ' on' : ''}" data-do="sub-check" data-i="${i}" role="checkbox" aria-checked="${s.done}" aria-label="Étape ${i + 1}"><span>${icon('check')}</span></button>
    <input data-sub="${i}" value="${esc(s.title)}" maxlength="200" aria-label="Nom de l'étape ${i + 1}"><button type="button" class="mv" data-do="sub-del" data-i="${i}" aria-label="Supprimer l'étape">${icon('x')}</button></li>`).join('');
  const s = sheet({
    title: src ? 'Modifier la tâche' : 'Nouvelle tâche',
    body: `<label class="field">Titre<input name="title" maxlength="200" value="${esc(t.title)}" placeholder="Que veux-tu faire ?" enterkeyhint="done" autocomplete="off"></label>
      <div class="field">Statut${segCtl('status', Object.entries(c.STATUS), t.status)}</div>
      <label class="field"><span class="split">Avancement<output>${t.progress} %</output></span><input type="range" name="progress" min="0" max="100" step="5" value="${t.progress}" style="--p:${t.progress}%"></label>
      <div class="field">Catégorie<div class="wrap">${state.categories.map((x) => `<button type="button" class="pill" data-do="cat" data-v="${x.id}" aria-pressed="${x.id === t.cat}"><i class="dot c-${x.color}"></i>${esc(x.name)}</button>`).join('')}<button type="button" class="pill" data-do="cat" data-v="" aria-pressed="${!state.categories.some((x) => x.id === t.cat)}">Aucune</button></div></div>
      <div class="field">Priorité${segCtl('prio', [[1, 'Basse'], [2, 'Moyenne'], [3, 'Haute']], t.prio)}</div>
      <div class="field"><label class="split">Deadline<input type="checkbox" class="switch" name="hasDl"${t.deadline ? ' checked' : ''}></label>
        <div class="dl"${t.deadline ? '' : ' hidden'}><input type="date" name="deadline" value="${t.deadline || ''}" aria-label="Date de la deadline"><div class="wrap">${[[0, "Aujourd'hui"], [1, 'Demain'], [7, 'Dans 7 j']].map(([n, l]) => `<button type="button" class="pill" data-do="dl" data-v="${n}">${l}</button>`).join('')}</div></div></div>
      <div class="field">Sous-tâches<ul class="subs">${subRows()}</ul>
        <div class="add"><input name="newSub" maxlength="200" placeholder="Ajouter une étape" enterkeyhint="done" autocomplete="off" aria-label="Nouvelle étape"><button type="button" class="round" data-do="sub-add" aria-label="Ajouter l'étape">${icon('plus')}</button></div>
        <small>Cocher une étape recalcule l'avancement ; tu peux ensuite l'ajuster au curseur.</small></div>
      <label class="field">Description<textarea name="desc" rows="3" maxlength="5000" placeholder="Facultatif">${esc(t.desc)}</textarea></label>
      ${src ? '<button type="button" class="btn danger" data-do="delete">Supprimer la tâche</button>' : ''}`,
    async onSave(d) {
      const title = q('title').value.trim();
      if (!title) return flagField(q('title'), 'Donne un titre à la tâche.');
      if (q('hasDl').checked && !q('deadline').value) return flagField(q('deadline'), 'Choisis une date ou désactive la deadline.');
      addSub();
      Object.assign(t, { title, desc: q('desc').value.trim(), deadline: q('hasDl').checked ? q('deadline').value : null });
      t.subs = t.subs.filter((x) => x.title.trim());
      saved(await save('tasks', t), src ? 'Tâche enregistrée' : 'Tâche ajoutée');
    },
    onClick(a, b, d) {
      const v = b.dataset.v, i = +b.dataset.i;
      if (a === 'status') { c.setStatus(t, v); sync(); }
      else if (a === 'cat') { t.cat = v || null; press(d, 'cat', v); }
      else if (a === 'prio') { t.prio = +v; press(d, 'prio', v); }
      else if (a === 'dl') q('deadline').value = c.addDays(c.today(), +v);
      else if (a === 'sub-add') { addSub(); q('newSub').focus(); }
      else if (a === 'sub-check') { t.subs[i].done = !t.subs[i].done; fromSubs(); }
      else if (a === 'sub-del') { t.subs.splice(i, 1); draw(); }
      else if (a === 'delete') {
        confirmBox('Supprimer la tâche ?', `« ${t.title} » sera supprimée définitivement.`).then(async (ok) => {
          if (!ok) return;
          s.close(); saved(await del('tasks', t.id), 'Tâche supprimée');
        });
        return false;
      }
      return true;
    },
  });
  const d = s.el, q = (n) => d.querySelector(`[name="${n}"]`);
  const draw = () => { d.querySelector('.subs').innerHTML = subRows(); };
  const sync = () => {
    press(d, 'status', t.status);
    q('progress').value = t.progress; q('progress').style.setProperty('--p', `${t.progress}%`);
    d.querySelector('output').textContent = `${t.progress} %`;
  };
  const fromSubs = () => { c.setProgress(t, (t.subs.filter((x) => x.done).length / t.subs.length) * 100); draw(); sync(); };
  const addSub = () => {
    const v = q('newSub').value.trim();
    if (!v) return;
    t.subs.push({ id: c.uid(), title: v, done: false });
    q('newSub').value = ''; draw(); s.touch();
  };
  d.addEventListener('input', (e) => {
    if (e.target.name === 'progress') { c.setProgress(t, +e.target.value); sync(); }
    if (e.target.dataset.sub) t.subs[+e.target.dataset.sub].title = e.target.value;
    if (e.target.name === 'hasDl') {
      d.querySelector('.dl').hidden = !e.target.checked;
      if (e.target.checked && !q('deadline').value) q('deadline').value = c.today();
    }
  });
  d.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing) return;
    if (e.target.name === 'newSub') { e.preventDefault(); addSub(); } else if (e.target.name === 'title') e.target.blur();
  });
}

/* ---------- Routine ---------- */
export function routineForm(id) {
  const src = state.routines.find((r) => r.id === id);
  const cur = src?.sched.at(-1);
  let freq = cur?.freq || 'daily', color = src?.color || 'violet';
  let days = cur?.freq === 'days' ? [...cur.days] : [1, 2, 3, 4, 5];
  const s = sheet({
    title: src ? 'Modifier la routine' : 'Nouvelle routine',
    body: `<label class="field">Nom<input name="title" maxlength="200" value="${esc(src?.title)}" placeholder="Ex. : Réviser 20 minutes" autocomplete="off" enterkeyhint="done"></label>
      <div class="field">Rythme<div class="wrap two">${Object.entries(c.FREQ).map(([k, l]) => `<button type="button" class="pill" data-do="freq" data-v="${k}" aria-pressed="${k === freq}">${l}</button>`).join('')}</div>
        <div class="days"${freq === 'days' ? '' : ' hidden'}>${c.DAYS.map((l, i) => `<button type="button" data-do="day" data-v="${i + 1}" aria-pressed="${days.includes(i + 1)}">${l}</button>`).join('')}</div>
        <small>${src ? 'Changer le rythme ne modifie pas ton historique.' : 'Se remet à zéro à minuit, le lundi ou le 1er du mois, selon le rythme.'}</small></div>
      <div class="field">Couleur${swatches(color)}</div>`,
    async onSave(d) {
      const el = d.querySelector('[name=title]'), title = el.value.trim();
      if (!title) return flagField(el, 'Donne un nom à la routine.');
      if (freq === 'days' && !days.length) return flagField(d.querySelector('.days button'), 'Choisis au moins un jour.');
      const r = src ? structuredClone(src) : { id: c.uid(), sched: [], log: [] };
      Object.assign(r, { title, color });
      c.setSchedule(r, freq, freq === 'days' ? days : []);
      saved(await save('routines', r), src ? 'Routine enregistrée' : 'Routine ajoutée');
    },
    onClick(a, b, d) {
      const v = b.dataset.v;
      if (a === 'freq') { freq = v; press(d, 'freq', v); d.querySelector('.days').hidden = v !== 'days'; }
      if (a === 'color') { color = v; press(d, 'color', v); }
      if (a === 'day') { const on = days.includes(+v); days = on ? days.filter((x) => x !== +v) : [...days, +v]; b.setAttribute('aria-pressed', String(!on)); }
      return true;
    },
  });
  return s;
}

export function routineDetail(id) {
  const get = () => state.routines.find((r) => r.id === id);
  let month = c.monthStart(c.today());
  const body = () => {
    const r = get(), st = c.streaks(r), rt = c.rate(r), t = c.today();
    const pads = c.dow(month) - 1, n = +c.monthEnd(month).slice(8);
    const cells = Array.from({ length: n }, (_, i) => {
      const k = c.addDays(month, i), on = r.log.includes(k), can = c.canToggleDay(r, k);
      return `<button data-do="day" data-v="${k}" class="${on ? `on c-${r.color}` : ''}${k === t ? ' now' : ''}"${can ? '' : ' disabled'} aria-pressed="${on}" aria-label="${c.shortDate(k)}${on ? ', fait' : ''}">${i + 1}</button>`;
    }).join('');
    return `<p class="hint">${esc(c.schedLabel(r))}</p>
      <div class="kpis"><div><b>${st.current}</b>Série en cours</div><div><b>${st.best}</b>Meilleure série</div><div><b>${rt == null ? '–' : `${rt} %`}</b>Sur 30 jours</div></div>
      <div class="cal-h"><button class="mv" data-do="prev" aria-label="Mois précédent"${month <= c.monthStart(r.sched[0].from) ? ' disabled' : ''}>${icon('left')}</button><h3>${c.toDate(month).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}</h3><button class="mv" data-do="next" aria-label="Mois suivant"${month >= c.monthStart(t) ? ' disabled' : ''}>${icon('right')}</button></div>
      <div class="cal">${c.DAYS.map((x) => `<span>${x[0]}</span>`).join('')}${'<i></i>'.repeat(pads)}${cells}</div>
      <p class="hint">Touche un jour passé pour corriger un oubli.</p>
      <button class="btn" data-do="edit">Modifier la routine</button><button class="btn danger" data-do="delete">Supprimer la routine</button>`;
  };
  const s = sheet({
    title: get().title, body: `<div class="live">${body()}</div>`,
    onClick(a, b, d) {
      const draw = () => { d.querySelector('.live').innerHTML = body(); };
      if (a === 'prev') { month = c.monthStart(c.addDays(month, -1)); draw(); }
      if (a === 'next') { month = c.addDays(c.monthEnd(month), 1); draw(); }
      if (a === 'day') { save('routines', c.toggleDay(get(), b.dataset.v)); draw(); refresh(); }
      if (a === 'edit') { s.close(); routineForm(id); }
      if (a === 'delete') {
        confirmBox('Supprimer la routine ?', `« ${get().title} » et tout son historique seront supprimés définitivement.`).then(async (ok) => {
          if (!ok) return;
          s.close(); saved(await del('routines', id), 'Routine supprimée');
        });
      }
    },
  });
}

/* ---------- Raccourci ---------- */
const EMOJIS = ['🔗', '🌐', '📅', '✉️', '🗺️', '📷', '🎵', '💬', '📚', '🎓', '💼', '🏦', '🚆', '🛒', '🎬', '🎮', '🏋️', '☁️', '📝', '🤖', '💻', '📰', '⚽', '❤️'];
const PRESETS = [
  ['Calendrier', '📅', 'red', 'calshow://'], ['Mail', '✉️', 'blue', 'message://'], ['Plans', '🗺️', 'green', 'maps://'],
  ['Musique', '🎵', 'magenta', 'music://'], ['Raccourcis', '⚡', 'violet', 'shortcuts://'], ['WhatsApp', '💬', 'green', 'whatsapp://'],
  ['Spotify', '🎧', 'aqua', 'spotify://'], ['YouTube', '▶️', 'red', 'https://www.youtube.com'], ['GitHub', '💻', 'violet', 'https://github.com'],
];
export function linkForm(id) {
  const src = state.shortcuts.find((x) => x.id === id);
  let color = src?.color || 'blue';
  const s = sheet({
    title: src ? 'Modifier le raccourci' : 'Nouveau raccourci',
    body: `${src ? '' : `<div class="field">Modèles<div class="scroll-x">${PRESETS.map((p, i) => `<button type="button" class="pill" data-do="preset" data-v="${i}">${p[1]} ${p[0]}</button>`).join('')}</div></div>`}
      <label class="field">Nom<input name="name" maxlength="60" value="${esc(src?.name)}" placeholder="Ex. : Moodle" autocomplete="off" enterkeyhint="next"></label>
      <label class="field">Lien<input name="url" type="text" inputmode="url" autocapitalize="none" autocorrect="off" spellcheck="false" autocomplete="off" value="${esc(src?.url)}" placeholder="exemple.fr ou spotify://" enterkeyhint="done">
        <small>Un site, ou un lien d'app comme shortcuts://run-shortcut?name=Nom</small></label>
      <label class="field"><span class="split">Afficher sur l'accueil<input type="checkbox" class="switch" name="fav"${!src || src.fav ? ' checked' : ''}></span></label>
      <label class="field">Icône<input name="icon" maxlength="16" value="${esc(src?.icon || '🔗')}" autocomplete="off"></label>
      <div class="emojis">${EMOJIS.map((e) => `<button type="button" data-do="emoji" data-v="${e}" aria-label="Icône ${e}">${e}</button>`).join('')}</div>
      <div class="field">Couleur${swatches(color)}</div>
      ${src ? '<button type="button" class="btn danger" data-do="delete">Supprimer le raccourci</button>' : ''}`,
    async onSave() {
      const name = q('name').value.trim(), url = c.cleanUrl(q('url').value);
      if (!name) return flagField(q('name'), 'Donne un nom au raccourci.');
      if (!url) return flagField(q('url'), "Ce lien n'est pas valide.");
      const order = src?.order ?? Math.max(-1, ...state.shortcuts.map((x) => x.order)) + 1;
      saved(await save('shortcuts', { ...src, id: src?.id || c.uid(), name, url, icon: q('icon').value.trim() || '🔗', color, fav: q('fav').checked, order }), src ? 'Raccourci enregistré' : 'Raccourci ajouté');
    },
    onClick(a, b, d) {
      const v = b.dataset.v;
      if (a === 'preset') { const p = PRESETS[v]; q('name').value = p[0]; q('icon').value = p[1]; color = p[2]; q('url').value = p[3]; press(d, 'color', color); }
      if (a === 'emoji') q('icon').value = v;
      if (a === 'color') { color = v; press(d, 'color', v); }
      if (a === 'delete') {
        confirmBox('Supprimer le raccourci ?', `« ${src.name} » sera retiré de Panel.`).then(async (ok) => {
          if (!ok) return;
          s.close(); saved(await del('shortcuts', id), 'Raccourci supprimé');
        });
        return false;
      }
      return true;
    },
  });
  const q = (n) => s.el.querySelector(`[name="${n}"]`);
}

/* ---------- Réglages ---------- */
function categoryForm(id, done) {
  const src = state.categories.find((x) => x.id === id);
  let color = src?.color || c.COLORS.find((x) => !state.categories.some((y) => y.color === x)) || 'blue';
  const n = state.tasks.filter((t) => t.cat === id).length;
  const s = sheet({
    title: src ? 'Modifier la catégorie' : 'Nouvelle catégorie',
    body: `<label class="field">Nom<input name="name" maxlength="40" value="${esc(src?.name)}" autocomplete="off" enterkeyhint="done"></label><div class="field">Couleur${swatches(color)}</div>
      ${src ? '<button type="button" class="btn danger" data-do="delete">Supprimer la catégorie</button>' : ''}`,
    async onSave(d) {
      const el = d.querySelector('[name=name]'), name = el.value.trim();
      if (!name) return flagField(el, 'Donne un nom à la catégorie.');
      if (state.categories.some((x) => x.id !== id && x.name.toLowerCase() === name.toLowerCase())) return flagField(el, 'Cette catégorie existe déjà.');
      const ok = await save('categories', { order: Math.max(-1, ...state.categories.map((x) => x.order)) + 1, ...src, id: src?.id || c.uid(), name, color });
      saved(ok, 'Catégorie enregistrée'); done();
    },
    onClick(a, b, d) {
      if (a === 'color') { color = b.dataset.v; press(d, 'color', color); return true; }
      confirmBox('Supprimer la catégorie ?', n ? `${n} tâche${n > 1 ? 's' : ''} passer${n > 1 ? 'ont' : 'a'} en « Sans catégorie ». Aucune tâche ne sera supprimée.` : `« ${src.name} » sera supprimée.`).then(async (ok) => {
        if (!ok) return;
        s.close(); saved(await del('categories', id), 'Catégorie supprimée'); done();
      });
      return false;
    },
  });
}

async function exportBackup() {
  const name = backupName(), text = exportJson();
  const file = new File([text], name, { type: 'application/json' });
  if (navigator.maxTouchPoints > 0 && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); }
    catch (e) { if (e.name === 'AbortError') return false; download(file); }
  } else download(file);
  await setMeta('lastBackup', Date.now());
  toast('Sauvegarde créée');
  return true;
}
function download(file) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = file.name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

const PLURAL = { tasks: ['tâche', 'tâches'], routines: ['routine', 'routines'], shortcuts: ['raccourci', 'raccourcis'] };
function importSheet({ data, exportedAt }, done) {
  const n = Object.entries(PLURAL).map(([k, w]) => `${data[k].length} ${w[data[k].length > 1 ? 1 : 0]}`).join(', ');
  const date = new Date(exportedAt);
  const s = sheet({
    title: 'Importer', body: `<p>Sauvegarde${isNaN(date) ? '' : ` du ${date.toLocaleDateString('fr-FR', { dateStyle: 'long' })}`} : ${n}.</p>
      <button class="btn primary" data-do="merge">Fusionner avec mes données</button><p class="hint">Ajoute ce qui manque et garde la version la plus récente de chaque élément.</p>
      <button class="btn danger" data-do="replace">Tout remplacer</button><p class="hint">Efface les données actuelles, puis restaure la sauvegarde.</p>`,
    async onClick(a) {
      if (a === 'replace' && !(await confirmBox('Remplacer toutes les données ?', 'Tes données actuelles seront effacées et remplacées par la sauvegarde.', 'Remplacer'))) return;
      try { await importBackup(data, a === 'replace'); s.close(); refresh(); done(); toast('Sauvegarde importée'); }
      catch (e) { console.error(e); toast("L'import a échoué. Tes données n'ont pas changé.", true); }
    },
  });
}

export function settings({ version, checkUpdate }) {
  const body = () => {
    const lb = state.meta.lastBackup;
    return `<div class="field">Thème${segCtl('theme', [['auto', 'iPhone'], ['light', 'Clair'], ['dark', 'Sombre']], window.panelTheme.get())}</div>
      <div class="field">Catégories<ul class="rows inset">${state.categories.map((x) => `<li><button class="line" data-do="cat" data-v="${x.id}"><i class="dot c-${x.color}"></i>${esc(x.name)}${icon('right')}</button></li>`).join('')}<li><button class="line add-l" data-do="cat" data-v="">${icon('plus')}Ajouter une catégorie</button></li></ul></div>
      <div class="field">Sauvegarde<button class="btn primary" data-do="export">Exporter mes données</button><button class="btn" data-do="import">Importer une sauvegarde</button>
        <input type="file" accept=".json,application/json" hidden><small>${lb ? `Dernière sauvegarde : ${new Date(lb).toLocaleDateString('fr-FR', { dateStyle: 'long' })}.` : "Aucune sauvegarde pour l'instant."} Tes données ne sont que sur cet appareil : supprimer l'app de l'écran d'accueil les efface. Exporte-les régulièrement.</small></div>
      <div class="field">Application<button class="btn" data-do="update">Rechercher une mise à jour</button><small>Version ${esc(version)}</small></div>`;
  };
  const s = sheet({
    title: 'Réglages', body: `<div class="live">${body()}</div>`,
    onClick(a, b, d) {
      const v = b.dataset.v;
      if (a === 'theme') { window.panelTheme.set(v); press(d, 'theme', v); refresh(); }
      if (a === 'cat') categoryForm(v, draw);
      if (a === 'export') exportBackup().then((ok) => ok && draw());
      if (a === 'import') d.querySelector('input[type=file]').click();
      if (a === 'update') checkUpdate();
    },
  });
  const draw = () => { s.el.querySelector('.live').innerHTML = body(); };
  s.el.addEventListener('change', async (e) => {
    const f = e.target.type === 'file' && e.target.files[0];
    if (!f) return;
    try { importSheet(parseBackup(await f.text()), draw); } catch (err) { toast(err.message, true); }
    e.target.value = '';
  });
}

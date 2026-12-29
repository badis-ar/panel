// Logique pure : dates locales, routines, statistiques. Aucun accès au DOM ni au stockage.

export const STATUS = { todo: 'À faire', doing: 'En cours', done: 'Terminé' };
export const PRIO = { 3: 'Haute', 2: 'Moyenne', 1: 'Basse' };
export const COLORS = ['blue', 'orange', 'aqua', 'yellow', 'magenta', 'green', 'violet', 'red'];
export const COLOR_NAMES = {
  blue: 'Bleu', orange: 'Orange', aqua: 'Turquoise', yellow: 'Jaune',
  magenta: 'Rose', green: 'Vert', violet: 'Violet', red: 'Rouge',
};
export const FREQ = {
  daily: 'Chaque jour', days: 'Certains jours', weekly: 'Chaque semaine', monthly: 'Chaque mois',
};
export const DAYS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim']; // 1 = lundi … 7 = dimanche

/* ---------- Dates : clés locales AAAA-MM-JJ, comparables comme du texte ---------- */
const pad = (n) => String(n).padStart(2, '0');
export const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => keyOf(new Date());
// Midi : évite tout décalage lors des changements d'heure.
export const toDate = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const addDays = (k, n) => { const d = toDate(k); d.setDate(d.getDate() + n); return keyOf(d); };
export const diffDays = (a, b) => Math.round((toDate(a) - toDate(b)) / 864e5);
export const dow = (k) => toDate(k).getDay() || 7;
export const weekStart = (k) => addDays(k, 1 - dow(k));
export const monthStart = (k) => k.slice(0, 8) + '01';
export const monthEnd = (k) => { const d = toDate(monthStart(k)); d.setMonth(d.getMonth() + 1, 0); return keyOf(d); };
export const isKey = (k) => typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k) && keyOf(toDate(k)) === k;
export const shortDate = (k, t = today()) => toDate(k).toLocaleDateString('fr-FR',
  { day: 'numeric', month: 'short', ...(k.slice(0, 4) !== t.slice(0, 4) && { year: 'numeric' }) });

export function deadlineLabel(k, t = today()) {
  const n = diffDays(k, t);
  if (n === 0) return "Aujourd'hui";
  if (n === 1) return 'Demain';
  if (n < 0) return `En retard de ${-n} j`;
  if (n < 7) return `Dans ${n} j`;
  return shortDate(k, t);
}

/* ---------- Tâches ---------- */
// Garde statut et avancement cohérents, et mémorise la date de fin.
export function setProgress(task, value) {
  const p = Math.max(0, Math.min(100, Math.round(value)));
  return applyState(task, p, p === 100 ? 'done' : p === 0 ? 'todo' : 'doing');
}
export function setStatus(task, status) {
  let p = task.progress;
  if (status === 'done') p = 100;
  else if (status === 'todo') p = 0;
  else if (p === 100) p = task.before > 0 && task.before < 100 ? task.before : 50;
  return applyState(task, p, status);
}
function applyState(task, progress, status) {
  if (status === 'done' && task.status !== 'done') { task.before = task.progress; task.doneAt = Date.now(); }
  if (status !== 'done') task.doneAt = null;
  task.progress = progress;
  task.status = status;
  return task;
}
// Coche rapide : décocher rend l'avancement d'avant.
export function toggleDone(task) {
  if (task.status !== 'done') return setStatus(task, 'done');
  return setProgress(task, task.before < 100 ? task.before : 0);
}
export const isLate = (t, k = today()) => t.status !== 'done' && !!t.deadline && t.deadline < k;
const doneKey = (t) => keyOf(new Date(t.doneAt));

const byDeadline = (a, b) => (a.deadline || '9999').localeCompare(b.deadline || '9999');
export function sortTasks(list, sort, cats = []) {
  const rank = new Map(cats.map((c, i) => [c.id, i]));
  const cat = (t) => rank.get(t.cat) ?? 999;
  const cmp = {
    deadline: (a, b) => byDeadline(a, b) || b.prio - a.prio,
    priority: (a, b) => b.prio - a.prio || byDeadline(a, b),
    category: (a, b) => cat(a) - cat(b) || byDeadline(a, b) || b.prio - a.prio,
  }[sort] || byDeadline;
  return [...list].sort((a, b) => (a.status === 'done') - (b.status === 'done') || cmp(a, b) || b.createdAt - a.createdAt);
}

export function homeData(tasks, t = today()) {
  const open = tasks.filter((x) => x.status !== 'done');
  // Du jour : échéance aujourd'hui (même terminée), ou en cours sans échéance.
  const day = sortTasks(tasks.filter((x) => x.deadline === t || (!x.deadline && x.status === 'doing')), 'priority');
  const late = sortTasks(open.filter((x) => isLate(x, t)), 'deadline');
  const next = sortTasks(open.filter((x) => x.deadline > t), 'deadline').slice(0, 5);
  const ws = weekStart(t);
  const week = tasks.filter((x) => x.status === 'done' && doneKey(x) >= ws);
  const pool = [...open, ...week];
  const global = pool.length ? Math.round(pool.reduce((s, x) => s + x.progress, 0) / pool.length) : 0;
  return { day, late, next, global, open: open.length, weekDone: week.length };
}

/* ---------- Routines ----------
   r.log   : jours où la routine a été cochée (AAAA-MM-JJ)
   r.sched : rythmes successifs [{from, freq, days}] ; changer de rythme ne réécrit pas le passé.
   La remise à zéro est automatique : « fait » se déduit toujours de la période en cours. */
function periodAt(r, k) {
  let i = r.sched.length - 1;
  while (i >= 0 && r.sched[i].from > k) i--;
  if (i < 0) return null;
  const s = r.sched[i];
  if (s.freq === 'daily') return { start: k, end: k, due: true, partial: false };
  if (s.freq === 'days') return { start: k, end: k, due: s.days.includes(dow(k)), partial: false };
  let start = s.freq === 'weekly' ? weekStart(k) : monthStart(k);
  let end = s.freq === 'weekly' ? addDays(start, 6) : monthEnd(k);
  let partial = false; // période entamée par la création ou un changement de rythme : jamais pénalisante
  if (start < s.from) { start = s.from; partial = true; }
  const nx = r.sched[i + 1];
  if (nx && nx.from <= end) { end = addDays(nx.from, -1); partial = true; }
  return { start, end, due: true, partial };
}
const doneIn = (r, p) => r.log.some((k) => k >= p.start && k <= p.end);

export function periods(r, t = today()) {
  const out = [], log = new Set(r.log);
  for (let k = r.sched[0].from; k <= t;) {
    const p = periodAt(r, k);
    p.done = p.start === p.end ? log.has(k) : doneIn(r, p);
    out.push(p);
    k = addDays(p.end, 1);
  }
  return out;
}
// Périodes qui comptent : on ignore celles en cours non cochées et les périodes partielles manquées.
const counted = (r, t) => periods(r, t).filter((p) => p.due && (p.done || (p.end < t && !p.partial)));

export function routineState(r, t = today()) {
  const p = periodAt(r, t);
  if (!p) return { due: false, done: false };
  const done = p.due && doneIn(r, p);
  return { due: p.due, done, show: p.due && (!done || r.log.includes(t)), period: p };
}
export function toggleRoutine(r, t = today()) {
  const p = periodAt(r, t);
  if (!p || !p.due) return r;
  r.log = doneIn(r, p) ? r.log.filter((k) => k < p.start || k > p.end) : [...r.log, t].sort();
  return r;
}
export function toggleDay(r, k) {
  const p = periodAt(r, k);
  if (!p || !p.due || k > today()) return r;
  r.log = r.log.includes(k) ? r.log.filter((x) => x !== k) : [...r.log, k].sort();
  return r;
}
export const canToggleDay = (r, k, t = today()) => k <= t && !!periodAt(r, k)?.due;
export function setSchedule(r, freq, days, t = today()) {
  const cur = r.sched[r.sched.length - 1];
  days = [...days].sort();
  if (cur && cur.freq === freq && (freq !== 'days' || cur.days.join() === days.join())) return r;
  r.sched = [...r.sched.filter((s) => s.from < t), { from: t, freq, days }];
  return r;
}
export function streaks(r, t = today()) {
  let run = 0, best = 0;
  for (const p of counted(r, t)) { run = p.done ? run + 1 : 0; best = Math.max(best, run); }
  return { current: run, best };
}
export function rate(r, days = 30, t = today()) {
  const from = addDays(t, -days + 1);
  const l = counted(r, t).filter((p) => p.end >= from);
  return l.length ? Math.round((l.filter((p) => p.done).length / l.length) * 100) : null;
}
export function schedLabel(r) {
  const s = r.sched[r.sched.length - 1];
  return s.freq === 'days' ? s.days.map((d) => DAYS[d - 1]).join(', ') : FREQ[s.freq];
}
export function streakLabel(r, n) {
  const u = { weekly: 'semaine', monthly: 'mois' }[r.sched[r.sched.length - 1].freq] || 'jour';
  return `${n} ${u}${n > 1 && u !== 'mois' ? 's' : ''}`;
}

/* ---------- Statistiques ---------- */
export function weeks(n, t = today()) {
  const cur = weekStart(t);
  return Array.from({ length: n }, (_, i) => addDays(cur, 7 * (i - n + 1)));
}
export function tasksPerWeek(tasks, n = 8, t = today()) {
  const keys = tasks.filter((x) => x.status === 'done' && x.doneAt).map((x) => weekStart(doneKey(x)));
  return weeks(n, t).map((w) => ({ week: w, value: keys.filter((k) => k === w).length }));
}
export function progressByCategory(tasks, cats) {
  const row = (name, color, l) => ({ name, color, count: l.length, value: Math.round(l.reduce((s, x) => s + x.progress, 0) / l.length) });
  const ids = new Set(cats.map((c) => c.id));
  const out = cats.map((c) => [c.name, c.color, tasks.filter((x) => x.cat === c.id)]);
  out.push(['Sans catégorie', null, tasks.filter((x) => !ids.has(x.cat))]);
  return out.filter((r) => r[2].length).map((r) => row(...r));
}
export function deadlineStats(tasks, t = today()) {
  let ok = 0, late = 0, overdue = 0;
  for (const x of tasks) {
    if (!x.deadline) continue;
    if (x.status === 'done') { if (doneKey(x) <= x.deadline) ok++; else late++; }
    else if (x.deadline < t) overdue++;
  }
  const total = ok + late + overdue;
  return { ok, late, overdue, total, pct: total ? Math.round((ok / total) * 100) : null };
}
export function routinesPerWeek(routines, n = 8, t = today()) {
  const all = routines.flatMap((r) => counted(r, t).map((p) => ({
    // une période hebdo/mensuelle cochée avant sa fin compte dans la semaine en cours
    week: weekStart(p.end > t ? t : p.end), done: p.done,
  })));
  return weeks(n, t).map((w) => {
    const l = all.filter((p) => p.week === w);
    return { week: w, value: l.length ? Math.round((l.filter((p) => p.done).length / l.length) * 100) : null };
  });
}

/* ---------- Divers ---------- */
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Accepte les sites et les liens d'apps (spotify:, shortcuts://…) ; refuse les schémas exécutables.
export function cleanUrl(raw) {
  let u = String(raw ?? '').trim();
  if (!u || /\s/.test(u)) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(u) || /^[a-z0-9-]+(\.[a-z0-9-]+)*:\d+(\/|$)/i.test(u)) u = 'https://' + u;
  if (/^(javascript|data|vbscript|blob|file|about):/i.test(u)) return null;
  if (/^https?:/i.test(u)) { try { if (!new URL(u).hostname) return null; } catch { return null; } }
  return u;
}

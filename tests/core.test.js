// Lancer : node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import * as c from '../js/core.js';

const R = (freq, from, log = [], days = []) => ({ sched: [{ from, freq, days }], log });
const at = (k) => c.toDate(k).getTime();

test('dates : semaine, mois, bissextile, changement d’heure', () => {
  assert.equal(c.weekStart('2026-12-29'), '2026-12-28');
  assert.equal(c.weekStart('2027-01-03'), '2026-12-28');
  assert.equal(c.monthEnd('2028-02-10'), '2028-02-29');
  assert.equal(c.addDays('2026-03-28', 2), '2026-03-30');
  assert.equal(c.diffDays('2026-03-30', '2026-03-28'), 2);
  assert.equal(c.isKey('2026-02-30'), false);
});
test('quotidienne : remise à zéro le lendemain, série conservée puis perdue', () => {
  const r = R('daily', '2026-12-01', ['2026-12-26', '2026-12-27', '2026-12-28']);
  assert.equal(c.routineState(r, '2026-12-28').done, true);
  assert.equal(c.routineState(r, '2026-12-29').done, false);
  assert.equal(c.streaks(r, '2026-12-29').current, 3);
  assert.equal(c.streaks(r, '2026-12-30').current, 0);
  assert.equal(c.streaks(r, '2026-12-30').best, 3);
});
test('certains jours : les jours non prévus ne cassent pas la série', () => {
  const r = R('days', '2026-12-21', ['2026-12-21', '2026-12-23', '2026-12-28'], [1, 3]);
  assert.equal(c.routineState(r, '2026-12-29').due, false);
  assert.equal(c.streaks(r, '2026-12-29').current, 3);
});
test('hebdomadaire et mensuelle : une coche vaut pour la période', () => {
  const w = R('weekly', '2026-12-07', ['2026-12-16', '2026-12-22']);
  assert.equal(c.routineState(w, '2026-12-27').done, true);
  assert.equal(c.routineState(w, '2026-12-28').done, false);
  assert.equal(c.streaks(w, '2026-12-29').current, 2);
  const m = R('monthly', '2026-11-10', ['2026-12-02']);
  assert.equal(c.routineState(m, '2026-12-31').done, true);
  assert.equal(c.routineState(m, '2027-01-01').done, false);
  assert.equal(c.streaks(m, '2027-01-01').current, 1);
  c.toggleRoutine(m, '2026-12-20');
  assert.deepEqual(m.log, []);
});
test('changer de rythme ne casse pas le passé', () => {
  const r = R('days', '2026-12-21', ['2026-12-21', '2026-12-23', '2026-12-28'], [1, 3]);
  c.setSchedule(r, 'daily', [], '2026-12-29');
  assert.equal(c.streaks(r, '2026-12-29').current, 3);
  c.setSchedule(r, 'weekly', [], '2026-12-29');
  assert.equal(r.sched.length, 2);
});
test('tâches : statut et avancement cohérents', () => {
  const t = { progress: 40, status: 'doing' };
  c.toggleDone(t); assert.deepEqual([t.progress, t.status], [100, 'done']); assert.ok(t.doneAt);
  c.toggleDone(t); assert.deepEqual([t.progress, t.status, t.doneAt], [40, 'doing', null]);
  c.setProgress(t, 100); assert.equal(t.status, 'done');
  c.setStatus(t, 'todo'); assert.equal(t.progress, 0);
});
test('stats : deadlines, semaines, accueil', () => {
  const T = '2026-12-29';
  const l = [
    { status: 'done', progress: 100, deadline: '2026-12-29', doneAt: at('2026-12-29') },
    { status: 'done', progress: 100, deadline: '2026-12-20', doneAt: at('2026-12-22') },
    { status: 'todo', progress: 0, deadline: '2026-12-27' },
    { status: 'todo', progress: 0, deadline: null },
    { status: 'todo', progress: 0, deadline: '2027-01-02' },
  ].map((x) => ({ prio: 2, createdAt: 1, ...x }));
  assert.deepEqual(c.deadlineStats(l, T), { ok: 1, late: 1, overdue: 1, total: 3, pct: 33 });
  assert.deepEqual(c.tasksPerWeek(l, 2, T).map((x) => x.value), [1, 1]);
  const h = c.homeData(l, T);
  assert.deepEqual([h.day.length, h.late.length, h.next.length, h.global], [1, 1, 1, 25]);
});
test('régularité hebdomadaire', () => {
  const r = R('daily', '2026-12-21', ['2026-12-21', '2026-12-28']);
  assert.deepEqual(c.routinesPerWeek([r], 2, '2026-12-29').map((x) => x.value), [14, 100]);
});
test('liens : sites et apps acceptés, scripts refusés', () => {
  assert.equal(c.cleanUrl('github.com'), 'https://github.com');
  assert.equal(c.cleanUrl('shortcuts://run?x=1'), 'shortcuts://run?x=1');
  assert.equal(c.cleanUrl('spotify:track:1'), 'spotify:track:1');
  assert.equal(c.cleanUrl('mon-nas.local:8080/a'), 'https://mon-nas.local:8080/a');
  assert.equal(c.cleanUrl('JavaScript:alert(1)'), null);
  assert.equal(c.cleanUrl(''), null);
});

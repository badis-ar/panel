// Briques d'interface : icônes, notifications, feuilles modales, confirmation.
import { esc } from './core.js';

const P = {
  home: '<path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>',
  tasks: '<path d="M10 6h10M10 12h10M10 18h10M3.5 6l1.5 1.5L7.5 5M3.5 12l1.5 1.5L7.5 11M3.5 18l1.5 1.5L7.5 17"/>',
  routines: '<path d="M20 12a8 8 0 1 1-2.6-5.9M20 3v4.5h-4.5M12 8v4.5l3 1.5"/>',
  stats: '<path d="M4 20h16M7 16v-5M12 16V5M17 16V9"/>',
  links: '<rect x="4" y="4" width="6.5" height="6.5" rx="2"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="2"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="2"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="2"/>',
  gear: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v1.5M12 19.5V21M3 12h1.5M19.5 12H21M5.6 5.6l1.1 1.1M17.3 17.3l1.1 1.1M5.6 18.4l1.1-1.1M17.3 6.7l1.1-1.1"/>',
  moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  up: '<path d="M6 14l6-6 6 6"/>',
  down: '<path d="M6 10l6 6 6-6"/>',
  left: '<path d="M14 6l-6 6 6 6"/>',
  right: '<path d="M10 6l6 6-6 6"/>',
  grip: '<path d="M5 9h14M5 15h14"/>',
  cal: '<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M8 3v4M16 3v4"/>',
  alert: '<path d="M12 4l9 16H3zM12 10v4M12 17v.01"/>',
};
export const icon = (n) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`;

const topLayer = () => [...document.querySelectorAll('dialog[open]')].pop() || document.body;
export function toast(msg, bad = false) {
  document.querySelector('.toast')?.remove();
  const t = document.createElement('div');
  t.className = 'toast' + (bad ? ' bad' : '');
  t.setAttribute('role', bad ? 'alert' : 'status');
  t.textContent = msg;
  topLayer().append(t);
  setTimeout(() => t.remove(), bad ? 6000 : 2400);
}

function closeDialog(d) {
  if (d.dataset.closing) return;
  d.dataset.closing = '1';
  d.classList.remove('in');
  setTimeout(() => {
    d.close(); d.remove();
    if (!document.querySelector('dialog[open]')) document.documentElement.classList.remove('locked');
  }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 260);
}
function openDialog(cls, html, onDismiss) {
  const d = document.createElement('dialog');
  d.className = cls;
  d.innerHTML = html;
  document.body.append(d);
  document.documentElement.classList.add('locked');
  d.addEventListener('cancel', (e) => { e.preventDefault(); onDismiss(); });
  d.addEventListener('click', (e) => { if (e.target === d) onDismiss(); });
  d.showModal();
  d.offsetWidth; // force le rendu initial pour animer l'ouverture
  d.classList.add('in');
  return d;
}

export function confirmBox(title, text, ok = 'Supprimer', danger = true) {
  return new Promise((resolve) => {
    const end = (v) => { closeDialog(d); resolve(v); };
    const d = openDialog('alert', `<div class="box" role="alertdialog" aria-label="${esc(title)}">
      <h2>${esc(title)}</h2><p>${esc(text)}</p>
      <button class="btn ${danger ? 'danger' : 'primary'}" data-ok>${esc(ok)}</button>
      <button class="btn" data-no>Annuler</button></div>`, () => end(false));
    d.querySelector('[data-ok]').onclick = () => end(true);
    d.querySelector('[data-no]').onclick = () => end(false);
  });
}

// Feuille qui monte du bas. onSave renvoie false pour rester ouverte.
export function sheet({ title, body, onSave, onClick, saveLabel = 'Enregistrer' }) {
  let dirty = false;
  const close = () => closeDialog(d);
  const dismiss = async () => {
    if (onSave && dirty && !(await confirmBox('Abandonner les modifications ?', 'Ce que tu viens de saisir sera perdu.', 'Abandonner'))) return;
    close();
  };
  const d = openDialog('sheet', `<div class="panel">
    <div class="sheet-top"><button class="link" data-x>${onSave ? 'Annuler' : 'Fermer'}</button><h2>${esc(title)}</h2>
    ${onSave ? '<button class="link strong" data-save>OK</button>' : '<span></span>'}</div>
    <div class="sheet-body">${body}${onSave ? `<button class="btn primary" data-save>${esc(saveLabel)}</button>` : ''}</div></div>`, dismiss);
  let busy = false;
  d.addEventListener('input', () => { dirty = true; });
  d.addEventListener('click', async (e) => {
    if (e.target.closest('[data-x]')) return dismiss();
    if (e.target.closest('[data-save]')) {
      if (busy) return;
      busy = true;
      try { if ((await onSave(d)) !== false) close(); } finally { busy = false; }
      return;
    }
    const b = e.target.closest('[data-do]');
    if (b && onClick) { if (onClick(b.dataset.do, b, d) === true) dirty = true; }
  });
  return { el: d, close, touch: () => { dirty = true; } };
}

export function flagField(el, msg) {
  toast(msg, true);
  el.classList.remove('shake'); el.offsetWidth; el.classList.add('shake');
  el.focus();
  return false;
}

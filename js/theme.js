// Chargé avant l'affichage pour éviter un flash. Valeurs : auto | light | dark.
(function () {
  const mq = matchMedia('(prefers-color-scheme: dark)');
  let pref = 'auto';
  try { pref = localStorage.getItem('panel-theme') || 'auto'; } catch { /* stockage indisponible */ }
  function apply() {
    const dark = pref === 'dark' || (pref !== 'light' && mq.matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.querySelector('meta[name=theme-color]').content = dark ? '#05060b' : '#f2f2f7';
  }
  window.panelTheme = {
    get: () => pref,
    set(v) { pref = v; try { localStorage.setItem('panel-theme', v); } catch { /* idem */ } apply(); },
  };
  mq.addEventListener('change', apply);
  apply();
})();

// Runs before the first paint: theme, red light and language remembered on this device. The keys of the theme are shared with Nerd Astro.
(function () {
  var d = document.documentElement, t = null, n = null, l = null;
  try { t = localStorage.getItem('na-theme'); n = localStorage.getItem('na-night'); l = localStorage.getItem('nl-lang'); } catch (e) { /* storage is off */ }
  if (location.pathname === '/' && (l === 'en' || l === 'de')) location.replace('/' + l + '/' + location.hash);
  d.dataset.theme = t === 'light' || t === 'dark' ? t : matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  if (n === '1') d.dataset.night = '1';
  d.classList.add('js');
})();

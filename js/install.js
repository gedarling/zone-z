// Installing the game as an app, and keeping a copy for playing without a connection.
// A link to the page with ?install on the end opens the install panel.
'use strict';

(() => {
  const { $, show } = Z.ui;
  const asked = new URLSearchParams(location.search).has('install');
  // Take it off the address, so a reload or a bookmark opens the game as usual.
  if (asked) history.replaceState(null, '', location.pathname + location.hash);

  // Neither works when index.html is opened from disk.
  if (location.protocol.startsWith('http')) navigator.serviceWorker?.register('sw.js').catch(() => { /* the game still works online */ });

  const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const asApp = () => navigator.standalone === true || ['standalone', 'fullscreen', 'minimal-ui'].some(m => matchMedia(`(display-mode: ${m})`).matches);
  let offer = null, done = asApp(), waiting = 'onbeforeinstallprompt' in window;

  function draw() {
    $('install-open').hidden = done || !(offer || apple);
    $('install-go').hidden = done || !offer;
    $('install-close').textContent = done ? 'Play' : 'Not now';
    $('install-text').textContent = done ? 'Zone Z is installed. Open it from your home screen or app list.'
      : offer ? 'Zone Z gets its own icon and window, and works without a connection.'
      : apple ? 'Tap the Share button, then Add to Home Screen. The app keeps its own save, so progress from this browser doesn\u2019t carry over.'
      : waiting ? 'Checking whether this browser can install it\u2026'
      : 'Look for Install or Add to Home Screen in your browser\u2019s menu or address bar. If it isn\u2019t there, the game may already be installed, or this browser can\u2019t install it.';
  }
  function open() {
    draw();
    show('install');
    $(offer && !done ? 'install-go' : 'install-close').focus();
  }
  function close() {
    show('title');
    if (!$('install-open').hidden) $('install-open').focus();
  }

  addEventListener('beforeinstallprompt', e => {
    e.preventDefault(); // the browser would show its own bar over the game
    offer = e;
    waiting = false;
    draw();
    if (!$('install').hidden) $('install-go').focus();
  });
  addEventListener('appinstalled', () => { done = true; offer = null; draw(); });
  addEventListener('keydown', e => { if (e.code === 'Escape' && !$('install').hidden) close(); });
  $('install-open').onclick = open;
  $('install-close').onclick = close;
  $('install-go').onclick = async () => {
    const { outcome } = await offer.prompt().then(() => offer.userChoice).catch(() => ({ outcome: 'failed' }));
    offer = null; // it can only be asked once
    if (outcome === 'accepted') done = true;
    draw();
    if (done) $('install-close').focus(); else if (!$('install').hidden) close();
  };

  draw();
  if (waiting) setTimeout(() => { waiting = false; draw(); }, 4000);
  if (asked && $('nogl').hidden) open();
})();

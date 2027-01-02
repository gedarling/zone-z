// The install panel, with a stand-in for the browser's offer. stop=title or stop=panel leaves it there for a picture.
// Saving the game for playing offline needs a web server, so it isn't covered here.
(async () => { const o = [], pre = document.createElement('pre'); pre.id = 'out'; pre.style.display = 'none'; document.body.append(pre);
addEventListener('error', e => { o.push('ERROR ' + e.message); pre.textContent = o.join('\n'); });
const $ = i => document.getElementById(i), ok = (n, v) => o.push((v ? 'PASS ' : 'FAIL ') + n), stop = new URLSearchParams(location.search).get('stop');
const offer = outcome => { const e = new Event('beforeinstallprompt', { cancelable: true }); e.prompt = async () => { e.asked = true; }; e.userChoice = Promise.resolve({ outcome }); dispatchEvent(e); return e; };
const settle = async () => { for (let i = 0; i < 20; i++) await null; };
ok('no button until the browser offers', $('install-open').hidden && $('install').hidden && !$('title').hidden);
let e = offer('dismissed'); ok('offer shows the button and holds back the browser bar', !$('install-open').hidden && e.defaultPrevented);
if (stop === 'title') return;
$('install-open').click(); ok('panel opens on Install', !$('install').hidden && !$('install-go').hidden && document.activeElement === $('install-go'));
if (stop === 'panel') return;
dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' })); ok('Escape closes it', $('install').hidden && !$('title').hidden && document.activeElement === $('install-open'));
$('install-open').click(); $('install-go').click(); await settle(); ok('declining returns to the title without the button', e.asked && !$('title').hidden && $('install-open').hidden);
e = offer('accepted'); $('install-open').click(); $('install-go').click(); await settle(); ok('accepting says so', e.asked && !$('install').hidden && $('install-go').hidden && /is installed/.test($('install-text').textContent));
$('install-close').click(); ok('and the button is gone', !$('title').hidden && $('install-open').hidden);
// Everything the page needs has to be in a tag that sw.js can read.
const tags = [...document.querySelectorAll('script[src^="js/"], link[href]')].map(t => t.getAttribute('src') || t.getAttribute('href'));
ok('manifest, icon, styles and scripts are in the page', ['manifest.webmanifest', 'icons/apple-touch-icon.png', 'css/style.css', 'js/main.js', 'js/install.js'].every(f => tags.includes(f)));
pre.textContent = o.join('\n'); })();

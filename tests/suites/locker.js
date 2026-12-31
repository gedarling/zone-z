// The locker screen: opening it, picking things on the uniform, and going back.
// For pictures: show=all has everything earned, show=some a part of it, and show=none nothing.
(() => { const o = [], pre = document.createElement('pre'); pre.id = 'out'; pre.style.display = 'none'; document.body.append(pre);
addEventListener('error', e => { o.push('ERROR ' + e.message); pre.textContent = o.join('\n'); });
const $ = i => document.getElementById(i), ok = (n, v) => o.push((v ? 'PASS ' : 'FAIL ') + n), d = Z.save.data, key = code => dispatchEvent(new KeyboardEvent('keydown', { code })), show = new URLSearchParams(location.search).get('show') || 'some';
if (show !== 'none') { const zones = show === 'all' ? 7 : 3; Z.LEVELS.slice(0, zones).forEach((_, i) => { for (const goal of ['clear', 'target', 'kills', 'clean']) if (show === 'all' || goal === 'clear' || i < 1) d.earned[i + goal] = true; });
  d.endless = show === 'all' ? { score: 1300000, sector: 28, distance: 9000, time: 3134, bosses: 27, rebuys: 0, deep: 28, solo: 28 } : { score: 300000, sector: 8, distance: 2000, time: 800, bosses: 7, rebuys: 0, deep: 8, solo: 8 }; }
const before = JSON.stringify(d), items = () => [...$('uniform').querySelectorAll('.item')], on = () => items().filter(i => i.getAttribute('aria-pressed') === 'true');
$('play').click(); $('to-locker').click();
if (new URLSearchParams(location.search).get('do') === 'shot') return;
ok('opens from the hangar', !$('locker').hidden && $('hangar').hidden && document.activeElement === $('locker-back'));
ok('starts on your rank: ' + $('item-name').textContent + '. ' + $('item-note').textContent, $('item-name').textContent === 'Captain' && $('item-note').textContent === 'Best endless score 300,000. Major at 500,000.' && on().length === 1);
const pick = name => items().find(i => i.dataset.name === name).dispatchEvent(new MouseEvent('click', { bubbles: true }));
pick('Redrock Reach'); ok('a finished zone', $('item-note').textContent === 'Cleared, with every objective met.' && on().length === 1 && on()[0].dataset.name === 'Redrock Reach');
pick('Glacier Line'); ok('what is left in a zone: ' + $('item-note').textContent, $('item-note').textContent.startsWith('Cleared, with 0 of 3 stars. Still to do: '));
pick('Zone Z'); ok('a zone not cleared yet', $('item-note').textContent.startsWith('Clear this zone'));
pick('Sector 5'); const five = $('item-note').textContent; pick('Sector 10'); ok(`ribbons: ${five} ${$('item-note').textContent}`, five.includes('reached sector 8') && $('item-note').textContent.startsWith('Reach sector 10'));
const at = items().indexOf(on()[0]); key('ArrowRight'); ok('arrow keys move along, with focus', items().indexOf(on()[0]) === (at + 1) % items().length && document.activeElement === on()[0]);
for (let i = 0; i < items().length; i++) key('ArrowLeft'); ok('and go all the way round', items().indexOf(on()[0]) === (at + 1) % items().length);
const box = $('uniform').getBoundingClientRect(), out = items().filter(i => { const b = i.getBoundingClientRect(); return b.width < 20 || b.left < box.left - 25 || b.right > box.right + 1 || b.top < box.top - 25 || b.bottom > box.bottom + 1; }); ok('all in view' + out.map(i => ' ' + i.dataset.name), !out.length);
key('Escape'); ok('Escape goes back', $('locker').hidden && !$('hangar').hidden && document.activeElement === $('to-locker'));
$('to-locker').click(); $('locker-back').click(); ok('so does the button', $('locker').hidden && !$('hangar').hidden);
ok('looking changes nothing', JSON.stringify(d) === before);
d.endless.score = 5e6; $('to-locker').click(); ok('drawn afresh each time', $('item-name').textContent === 'Zone Ace');
pre.textContent = o.join('\n'); })();

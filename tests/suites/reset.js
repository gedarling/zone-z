// Reset progress.
(() => { const o = [], pre = document.createElement('pre'); pre.id = 'out'; pre.style.display = 'none'; document.body.append(pre);
addEventListener('error', e => { o.push('ERROR ' + e.message); pre.textContent = o.join('\n'); });
const $ = i => document.getElementById(i), ok = (n, v) => o.push((v ? 'PASS ' : 'FAIL ') + n), d = Z.save.data, esc = () => dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' })), raw = () => JSON.parse(localStorage.getItem('zone-z-save'));
ok('hidden for a new player', $('reset-open').hidden && !$('title').hidden);
Object.assign(d, { credits: 5230, unlocked: 3, upgrades: { cannon: 2, wing: 1 }, earned: { '0clear': true }, effects: false, music: true, autofire: false }); Z.save.write();
$('play').click(); $('to-mission').click(); document.querySelectorAll('#zones button')[2].click(); $('back').click(); $('to-title').click();
ok('shown once there is progress', !$('reset-open').hidden);
$('reset-open').click(); ok('asks first, safe choice focused', !$('reset').hidden && document.activeElement === $('reset-cancel') && raw().credits === 5230);
if (location.search.includes('stop=ask')) return;
$('reset-cancel').click(); ok('cancel keeps everything', raw().credits === 5230 && !$('title').hidden && document.activeElement === $('reset-open'));
$('reset-open').click(); esc(); ok('Escape cancels', $('reset').hidden && !$('title').hidden && d.credits === 5230);
$('reset-open').click(); $('reset-confirm').click(); const r = raw();
ok('erased in storage', r.credits === 0 && r.unlocked === 1 && !Object.keys(r.upgrades).length && !Object.keys(r.earned).length);
ok('settings kept', r.effects === false && r.music === true && r.autofire === false);
ok('back on title, button gone, play focused', !$('title').hidden && $('reset-open').hidden && document.activeElement === $('play'));
$('play').click(); $('to-mission').click(); const z = [...document.querySelectorAll('#zones button')]; ok('hangar is new', $('wallet').textContent === '0' && z[0].getAttribute('aria-pressed') === 'true' && z[1].disabled && z[2].disabled && !document.querySelector('.pips .on'));
$('launch').click(); ok('flies zone 1 with no drones', Z.game.state.level === Z.LEVELS[0] && !Z.game.state.player.wingmen.length);
pre.textContent = o.join('\n'); })();

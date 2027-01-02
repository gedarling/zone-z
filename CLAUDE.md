# Zone Z

A browser shooter in plain HTML, CSS and JavaScript with WebGL. `README.md` covers the controls, what each file does, and how to add a zone or an enemy. Read its Code section first, and update it when any of that changes.

## Hard rules

- No build step, dependencies or asset files, except the PNG icons in `icons/` that installing needs. Models, sounds and music are all made in code.
- It is served by GitHub Pages from the repository root, so keep every path relative. It must also work by opening `index.html` directly, which rules out ES modules and `fetch`. Only `sw.js` may use `fetch`, since it never runs from disk.
- Scripts are classic `<script>` tags sharing one global, `Z`. Order in `index.html` matters, and a new file needs a tag there and a row in the README. `sw.js` reads that list to know what to save for playing offline, so a file loaded any other way won't work without a connection.
- The user pushes and publishes. Commit to `master` when asked, and don't push.

## Working on it

- Pitch new creative ideas (enemies, bosses, zones, themes, modes) and get a yes before building them.
- Changing a boss, zone or tune the user has approved is a design change too. Ask first.
- Split unrelated changes into separate commits.

## Design decisions to keep

- **Look:** flat-shaded facets and a tiled, geometric ground in the style of Marble Madness. Enemies and bullets must stand out from the terrain in every theme.
- **Solid ground:** only the light gray blocks with a bright rim are solid. Everything else is below the plane. Rock deals heavy damage and bounces you back. There must always be a clear route, and nothing straight ahead at the start of a level.
- **High and low flight:** flying low is for hitting ground targets, not for dodging. Enemy bullets hit at both heights.
- **Fair attacks:** beams, flak and charges show a warning first, and always leave a way out.
- **Losing:** being shot down sends you to the hangar with your credits.
- **Endless mode:** hangar purchases don't count, only the cards picked during the run. Only credits earned in the run (`S.credits`) can be spent in it, never the hangar's, so nobody can buy a high score with savings. Prices are `prices` in `js/rules.js`. Every third sector has the zone's own boss, and the rest have made-up ones. Enemy health (`tough` in `js/rules.js`) has to stay in step with what the cards and cannon boosts add, until about sector 28, when mostly stat cards are left. The unit tests check this. Cards that only endless has are `Z.EXTRAS` and `Z.STATS` in `js/data.js`, and elites (`Z.ELITE`) start in sector 10. How long a run should last is still being worked out, so ask rather than assume a target.

- **Credits:** paid at once, never as something to collect. Amounts carry the credit symbol, a Z with a bar through it, drawn by `COIN` in `js/ui.js` and `FIGURES` in `js/game.js`. Scores don't.
- **Locker:** a navy dress uniform, close up on one shoulder. Patches are like good flags: two or three flat colors and one shape a child could draw. Ranks are counted bars, chevrons and gems, like real insignia. Nothing earned is ever taken away, so records only go up.

## Things that are easy to break

- **Saves:** progress is in `localStorage` under `zone-z-save`, loaded in `js/save.js`. Players have real saves, so a change to their shape needs a higher `version` and a conversion. Saves refer to zones by position, so adding one anywhere but the end needs a `makeRoom` step.
- **Game state:** in `js/game.js`, `S` is the current flight and `S.run` is the endless run, or null. `update()` only simulates and `render()` only draws. Endless mode goes from sector to sector with `enter()`, without a new `start()`, so anything belonging to one level must be reset there.
- **Field width:** it runs from 12 to 24 units each side of the middle, depending on the window. Use `FW` and `WIDE` instead of fixed positions, and check both ends.
- **Endless sectors:** `js/endless.js` and `js/forge.js` get their randomness from the run's seed, so the same seed gives the same sectors. Don't use `Math.random()` there, except to pick a new run's seed.
- **WebGL meshes:** free any mesh built during play with `Z.gl.free` when it is replaced.
- **Directions:** models point toward +y. Bosses face down the screen, turned by half a circle, so a mount at `[x, y]` on the model is at `e.x - x, e.y - y` in play.

## Checking changes

`tests/README.md` explains the test scripts, which need Windows with Chrome or Edge. Before calling a change done:

- Run `tests\all.ps1 -Quick` after each edit (1 s), and all of `tests\all.ps1` before calling it done (35 s).
- Add checks for new behavior. Put new rules and numbers in `js/rules.js` or `js/data.js`, as plain functions, and check them in `tests/suites/unit.js`. Use a simulated flight only for things that depend on several parts working together.
- If the regular zones shouldn't have changed, run `tests\compare.ps1` against the last commit. After changing endless balance, run `tests\balance.ps1` before and after.
- Take pictures with `tests\page.ps1 -Picture` and look at them, on a wide desktop window, a phone held upright (390 x 844) and a phone held sideways (844 x 390).
- Try mouse or touch as well as the keyboard, and reduced motion if you added animation.
- After changing something shared, such as damage, movement or spawning, check the regular zones as well as endless mode.
- Say plainly what was not tested, such as real phones or how it feels to play.

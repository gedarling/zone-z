# Zone Z

A top-down, vertically scrolling shooter for the browser. Fly the canyons, break the fortress, and spend what you earn on a better plane.

Plain HTML, CSS and JavaScript with WebGL. No build step, no dependencies, and no asset files apart from the app icons.

## Play

Open `index.html` in a browser, or host the folder anywhere that serves static files. From a website it can also be installed as an app, with **Install app** on the title screen, and then works without a connection.

| | Keyboard | Touch or mouse |
|---|---|---|
| Move | WASD or arrow keys | Drag anywhere |
| Fire | Automatic, or hold Space with auto-fire off | Automatic |
| Fly high or low | E or C | Arrow button |
| Bomb | B or X | Star button |
| Laser, once bought | F or Z | Beam button |
| Fine control | Hold Shift | |
| Pause | P or Esc | Pause button |

Fly **high** to hit aircraft and **low** to hit ground targets, which get white brackets when your guns can reach them. The plane shows its own height: flying low it is smaller, its shadow is close and its lights turn from cyan to amber. Flying low also takes you under aircraft, but bullets still find you.

Between flights, spend credits in the hangar on three upgrade trees: offense, defense and utility. Buying a step opens the next one down. At a fork you equip one side. Both sides share the same level, and swapping is free. What you buy shows up on the jet.

**Locker**, in the hangar, shows what you have earned on a dress uniform. The rank on the shoulder follows your best endless score. The sash has a patch for each zone you clear, with a star for each of its other objectives. The ribbons are for how deep you get in endless mode, and the medals for harder feats, with Full Honors at the neck for meeting every objective. Pick anything on it, by mouse, touch or arrow keys, to see what it is for or how to earn it.

Drones fly alongside: gun drones fire angled shots and missile drones launch seekers. They can't be hit.

Only the light gray blocks with a bright rim are solid. Terraces, ramps, water and scenery are all below you, even in low flight. The rim is the exact edge, and hitting one costs 30 armor and shield and knocks you back. The playfield widens on wide screens, including phones held sideways, and stays narrow on phones held upright.

## Endless mode

Clear every zone to open **Endless** in the mission list. It strings together sectors made up as you go, each with the look and music of one of the zones, until you are shot down. You start with a basic plane instead of your own, and take one of three upgrade cards before launch and after each boss. Every third boss offers bigger ones. Some cards are only found here: burning rounds, explosive warheads, chain lightning and a live shield, and then ones that add to your damage, the laser or bombs, or cut the damage you take, for as long as you last. From sector 10 some of the bigger aircraft are elites, trimmed in gold, with twice the health and a power-up to drop. Enemies get tougher every sector, so cannon boosts keep adding up past +3 here. Every third sector ends with the zone's own boss. The others end with a made-up one: a hull with a random set of weapon pods. Each of the five hulls flies its own way and has one big attack that it marks first: carpet bombing, a swoop, a pincer, a pinwheel or a charge. Shoot off a pod and that attack stops. Shoot off half and the core opens. Between sectors you also get some armor back and one bomb, or two with the bomb bay, which also lets you carry more. Points are multiplied by the sector you are in, and a sector flown without touching rock pays a bonus. The title screen shows your best score and longest run.

Credits you earn can be spent during the run. After each boss you can pay to redeal the cards, repair armor or buy a bomb. If you are shot down and have enough, you can buy your way back in and carry on from the same place, with half your cannon boosts. The price goes up with the sector and doubles each time. Whatever is left at the end goes to your hangar.

## GitHub Pages

The site is the root of the repository. In **Settings > Pages**, choose **Deploy from a branch**, then your branch and `/ (root)`. All paths are relative, so it works from `username.github.io/repo-name/`. The `.nojekyll` file tells Pages to serve the files as they are.

An installed copy asks for the newest files each time it opens, so publishing is all it takes to update it. A link ending in `?install` opens the install panel, which is what the emporium's download link uses. Browsers only allow installing from the game's own page.

## Code

| File | What it does |
|---|---|
| `js/data.js` | Upgrade trees, weapons, enemy stats and the zones |
| `js/rules.js` | The sums a flight goes by: armor, damage, bombs, enemy health, odds of each power-up |
| `js/endless.js` | Endless mode: builds each sector from formations, and deals the upgrade cards |
| `js/forge.js` | The made-up bosses: hulls, weapon pods, and how they are put together |
| `js/game.js` | The flight: player, enemy behavior, bosses, bullets, pickups, drawing |
| `js/terrain.js` | The tiled ground, the solid blocks on it, and collision with them |
| `js/models.js` | Aircraft and buildings, built from facets in code |
| `js/gl.js` | Small WebGL renderer |
| `js/hangar.js` | The hangar scene: the jet from the side, with its upgrades fitted |
| `js/save.js` | Saved progress, and converting older saves |
| `js/locker.js` | The locker: ranks, ribbons and medals, what earns each, and the uniform, drawn as SVG |
| `js/ui.js` | Upgrade trees, missions, results, in-flight display |
| `js/main.js` | Input, frame loop, screen changes |
| `js/install.js` | The install panel, and turning on `sw.js` |
| `sw.js` | Saves a copy of the game for playing without a connection |
| `manifest.webmanifest`, `icons/` | What the installed app is called and looks like. `tools/icons.sh` draws the icons from `favicon.svg` |
| `js/sound.js` | Synthesized effects, instruments and the music player |
| `js/music.js` | The score: a theme for each zone and one for the hangar |

Tests are in `tests/`, with their own [README](tests/README.md).

### Adding a zone

Add an entry to `Z.LEVELS` in `js/data.js`:

- `land` is a list of `[distance, density]`. 0 is open ground and 1 is packed with blocks. A clear route is always kept, and wide screens get two.
- `theme` sets the kind of place, from `Z.THEMES` in `js/terrain.js`: `canyon`, `floes`, `jungle`, `city`, `harbor`, `clouds` or `fortress`.
- `tier` sets how tough enemies are, how fast bullets fly and how much they hurt.
- `seed` picks a different landscape.
- `script` lists what appears and where. `one` places a single enemy, `line` a row, and `stream` a column. `x` runs from -12 to 12 and stretches to fit wide screens. `gift` makes an enemy drop a chosen power-up.
- `target` is the zone's objective, and `boss` names an entry in `Z.ENEMIES`.

A new zone also needs, if its theme is new, an entry for the theme in `js/endless.js`, words for its made-up bosses in `FIRST` in `js/forge.js`, and a flag for its patch in `FLAGS` in `js/locker.js`: a few flat colors and one simple shape. The sash is full with seven patches, so an eighth needs them moved closer together.

A new enemy needs stats in `Z.ENEMIES`, a model in `js/models.js`, and a function in `BRAINS` in `js/game.js`, all under the same name.

Progress is saved in the browser under the `zone-z-save` key in local storage. **Reset progress** on the title screen erases it.

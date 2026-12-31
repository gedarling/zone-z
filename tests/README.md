# Tests

PowerShell scripts for Windows that open the game in headless Chrome or Edge, play it at high speed and check what happens. There is nothing to install. If the browser isn't found, set `ZONEZ_BROWSER` to its path.

If Windows refuses to run the scripts, start them with `powershell -ExecutionPolicy Bypass -File tests\all.ps1`.

| Command | What it does | Time |
|---|---|---|
| `tests\all.ps1` | Every check. Exits with 1 if any fail. | 35 s |
| `tests\all.ps1 -Quick` | Only the unit tests: upgrades, weapons, bombs, enemy health, zones, endless sectors, made-up bosses, cards, saves, and what earns each thing in the locker. Run it after every change. | 1 s |
| `tests\all.ps1 -Only endless` | Only the checks whose name matches. Add `-Full` to see every line. | |
| `tests\balance.ps1` | Flies 24 endless runs with a simulated pilot, and shows how far they got and how long each boss took. `-N` sets the runs of each kind, and `-From 20` starts them in sector 20 with the cards they would have by then. `-Shop save` keeps credits for buying back in, and `-Shop spend` also uses the shop. | 50 s |
| `tests\compare.ps1 <commit>` | Checks that the regular zones play exactly as they did at that commit. Use it when a change shouldn't affect them. | 15 s |
| `tests\page.ps1 -Picture ...` | Saves a picture of the game and prints where it is. | 5 s |

The tests run at low priority and use at most 35% of the processor between them, so you can keep working. To change that, set `ZONEZ_CPU` to another percentage.

The simulated pilot reacts quickly but doesn't plan, so use its results to compare versions, not to judge how hard the game is for a person.

## Pictures

Add `-Phone` for a phone held upright, or `-W 844 -H 390` for one held sideways. Use a different `-Name` for each picture.

```powershell
tests\page.ps1 play "zone=2&to=200" -Picture                         # zone 3 (they count from 0), 200 units in
tests\page.ps1 play "zone=5&boss=6&hp=0.4&up=0.6" -Picture           # its boss after 6 s, at 40% health, with 60% of upgrades
tests\page.ps1 play "screen=hangar&up=1" -Picture                    # title, hangar, mission, paused or result
tests\page.ps1 locker "show=some" -Picture                          # the locker: all, some or none earned
tests\page.ps1 play "open=1&zone=7&screen=cards&nth=6" -Picture      # endless cards after the 6th boss
tests\page.ps1 play "open=1&zone=7&hull=ring&theme=jungle&n=7&pods=6&ct=4" -Picture   # a made-up boss for sector 7
tests\page.ps1 endless "part=elites&show=escort" -Picture          # an elite: escort, last or double, with type=lancer and so on
```

## Files

- `suites/` holds the checks, a file for each part of the game. Each starts with a note on what it covers and its settings. They are dense, having started as throwaway scripts.
- `suites/unit.js` is the unit tests. It loads only the files that hold rules and data, listed in `browser.ps1`, so keep those free of drawing and menus.
- `shared.js` is loaded before each of the other suites.
- `page.ps1` runs one suite, and `many.ps1` runs several, sharing them between three browsers. `browser.ps1` makes and opens the pages, and `gentle.ps1` holds the browsers to their share of the processor.
- `runner.js` goes through the pages inside a browser. Each gets a fresh frame and an empty save, and is drawn at a quarter of the resolution, except for pictures.

A suite writes lines starting with `PASS` or `FAIL` into an element with the id `out`. If it has to wait for something, it sets `window.busy` until it is done. To add one, put it in `suites/` and list it in `all.ps1`.

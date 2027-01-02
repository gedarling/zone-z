# Runs the tests and exits with 1 if any fail. -Only takes a pattern to run some of them, such as endless.
# -Quick runs only the unit tests, in about a second.
param([string]$Only = '.', [switch]$Full, [switch]$Quick)
if ($Quick) { $Only = '^unit' }
$list = @(
  'unit',
  'play checks=1', 'play audit=1&widths=12', 'play audit=1&widths=17', 'play audit=1&widths=22', 'play audit=1&widths=24',
  'midnight', 'cloudbreak part=12', 'cloudbreak part=22', 'cloudbreak part=boss', 'breakwater part=12', 'breakwater part=22', 'breakwater part=boss',
  'hydra', 'hydra seed=1', 'hydra seed=2', 'hydra seed=3', 'hydra seed=4', 'laser', 'upgrades', 'upgrades seed=1', 'reset', 'install', 'locker', 'levels part=enter',
  'endless part=flow', 'endless part=cards', 'endless part=elites', 'endless part=mounts', 'endless part=place', 'sound part=misc')
$list += 0..5 | ForEach-Object { "citadel part=$_" }
$list += 0..7 | ForEach-Object { "sound part=$_" }
$list += foreach ($w in 12, 17, 22) { "endless part=hulls&w=$w" }
$list += foreach ($w in 12, 22) { foreach ($from in 1, 7, 13, 19) { "endless part=gen&w=$w&from=$from" } }
$pages = @($list | Where-Object { $_ -match $Only } | ForEach-Object { $suite, $query = $_ -split ' ', 2; @{ Suite = $suite; Query = "$query"; Name = $_ -replace '[^\w]+', '-' } })
if (-not $pages) { "Nothing matches $Only"; exit 1 }
$failed = 0; $passed = 0
foreach ($r in & "$PSScriptRoot\many.ps1" $pages) {
  $good = [regex]::Matches($r.Text, '(?m)^PASS').Count
  $bad = @($r.Text -split "`n" | Where-Object { $_ -match '^(FAIL|ERROR|TIMEOUT|no output)' })
  if (-not $good -and -not $bad) { $bad = @('FAIL nothing was checked') }
  "$(if ($bad) { 'FAIL' } else { 'ok  ' }) $($r.Name): $good passed, $($r.Seconds) s"
  if ($Full) { $r.Text } else { $bad | Select-Object -First 8 | ForEach-Object { "       $_" } }
  $passed += $good; $failed += $bad.Count
}
"$passed passed, $failed failed"
exit [int]($failed -gt 0)

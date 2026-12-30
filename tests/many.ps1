# Runs test pages in a few browsers at once, each taking its share of them one after another.
# Each entry is a hashtable with Suite, Query, Name, and Root to test another copy of the game.
param([Parameter(Mandatory)][hashtable[]]$Pages, [int]$Browsers = 3, [int]$W = 1600, [int]$H = 900, [int]$Seconds = 400)
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\browser.ps1"
$here = Split-Path $PSScriptRoot; $files = @(); $made = @{}; $urls = @()
foreach ($p in $Pages) {
  $root = if ($p.Root) { $p.Root } else { $here }
  $key = "$($p.Suite)|$root"
  if (-not $made[$key]) { $made[$key] = New-TestPage $p.Suite $root; $files += $made[$key] }
  $urls += "$(Get-Url $made[$key])?do=sim&$($p.Query)"
}
$Browsers = [Math]::Min($Browsers, $Pages.Count)
# Nobody looks at these pages, so they are drawn at a quarter of the resolution. The layout is the same.
$groups = @(foreach ($g in 0..($Browsers - 1)) {
  $mine = @(for ($i = $g; $i -lt $Pages.Count; $i += $Browsers) { $i })
  $list = ($mine | ForEach-Object { "{name: $(ConvertTo-Json "$($Pages[$_].Name)"), url: $(ConvertTo-Json $urls[$_])}" }) -join ','
  $id = Get-NewId 'run'
  [IO.File]::WriteAllText("$work\$id.html", "<!doctype html><meta charset=utf-8><style>body { margin: 0 } iframe { border: 0; width: 100vw; height: 100vh; display: block } iframe[hidden], pre { display: none }</style><body><script>const PAGES = [$list];</script><script src=`"$(Get-Url "$PSScriptRoot\runner.js")`"></script>")
  $files += "$work\$id.html", "$work\$id.txt", "$work\$id.err", "$work\$id"
  @{ Id = $id; Mine = $mine; Process = Start-Browser $id (Get-Url "$work\$id.html") $W $H @('--dump-dom', '--enable-logging=stderr', '--force-device-scale-factor=0.25') }
})
$text = @{}; $took = @{}; $until = [DateTime]::Now.AddSeconds($Seconds)
foreach ($g in $groups) {
  $left = [Math]::Max(1, ($until - [DateTime]::Now).TotalMilliseconds)
  $late = -not $g.Process.WaitForExit([int]$left)
  if ($late) { $g.Process.Kill(); $g.Process.WaitForExit() }
  $found = [regex]::Matches("$(Get-Content "$work\$($g.Id).txt" -Raw -Encoding UTF8)", '(?s)<pre title="([\d.]+)">(.*?)</pre>')
  $last = [regex]::Matches("$(Get-Content "$work\$($g.Id).err" -Raw)", 'RUN ([^"\r\n]*)') | Select-Object -Last 1
  for ($i = 0; $i -lt $g.Mine.Count; $i++) {
    if ($i -lt $found.Count) { $took[$g.Mine[$i]] = [double]$found[$i].Groups[1].Value }
    $text[$g.Mine[$i]] = if ($i -lt $found.Count) { [Net.WebUtility]::HtmlDecode($found[$i].Groups[2].Value) }
      elseif ($late) { "TIMEOUT, stopped during $($last.Groups[1].Value)" } else { "ERROR the browser closed during $($last.Groups[1].Value)" }
  }
}
Remove-TestFiles $files
for ($i = 0; $i -lt $Pages.Count; $i++) { [pscustomobject]@{ Name = $Pages[$i].Name; Text = $text[$i]; Seconds = $took[$i] } }

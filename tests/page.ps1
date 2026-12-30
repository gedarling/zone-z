# Opens the game in headless Chrome or Edge with one suite added, and prints what the suite reports.
# With -Picture it saves a screenshot and prints its path instead.
param(
  [Parameter(Mandatory)][string]$Suite, [string]$Query = '', [string]$Name = '',
  [switch]$Picture, [int]$W = 1600, [int]$H = 900, [switch]$Phone,
  [string]$Root = (Split-Path $PSScriptRoot), [int]$Seconds = 280)
$ErrorActionPreference = 'Stop'
$found = @($env:ZONEZ_BROWSER, "$env:ProgramFiles\Google\Chrome\Application\chrome.exe", "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
  "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe", "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe") | Where-Object { $_ -and (Test-Path $_) }
if (-not $found) { throw 'No Chrome or Edge found. Set ZONEZ_BROWSER to its path.' }
$work = Join-Path ([IO.Path]::GetTempPath()) 'zone-z-tests'
$null = New-Item -ItemType Directory -Force $work
if (-not $Name) { $Name = $Suite }
$id = "$Name-$([guid]::NewGuid().ToString('N').Substring(0, 8))"
function Get-Url($path) { ([Uri]$path).AbsoluteUri }

# Listens from the very start, so an error while the game loads is noticed too.
$listen = "<script>addEventListener('error', e => document.documentElement.setAttribute('data-error', (e.message + ' ' + (e.filename || '').split('/').pop() + ':' + e.lineno).replace(/[`"<>&]/g, '')));</script>"
$html = [IO.File]::ReadAllText("$Root\index.html").Replace('<head>', "<head><base href=`"$(Get-Url "$Root\")`">$listen")
$added = "$PSScriptRoot\shared.js", "$PSScriptRoot\suites\$Suite.js" | ForEach-Object { "<script src=`"$(Get-Url $_)`"></script>" }
$page = "$work\$id.html"
[IO.File]::WriteAllText($page, $html.Replace('</body>', "$added</body>"))
$do = if ($Picture) { 'shot' } else { 'sim' }
$url = "$(Get-Url $page)?do=$do&$Query"
$made = @($page)
if ($Phone) { # a headless window can't be this narrow, so put the page in a frame
  $wrap = "$work\$id-frame.html"
  [IO.File]::WriteAllText($wrap, "<body style='margin:0;background:#888'><iframe src='$url' style='border:0;width:390px;height:844px'></iframe>")
  $url = Get-Url $wrap; $W = 600; $H = 844; $made += $wrap
}
$budget = if ($Suite -eq 'sound') { 60000 } else { 1500 } # virtual milliseconds the page gets before it is read
$flags = '--headless=new', '--no-first-run', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files', '--hide-scrollbars',
  "--user-data-dir=`"$work\$id`"", "--window-size=$W,$H", "--virtual-time-budget=$budget"
$flags += if ($Picture) { "--screenshot=`"$work\$Name.png`"" } else { '--dump-dom' }
. "$PSScriptRoot\gentle.ps1"
Initialize-Limits # first, as it takes a moment and the browser has to be caught before it starts others
$p = Start-Process @($found)[0] -ArgumentList ($flags + "`"$url`"") -PassThru -NoNewWindow -RedirectStandardOutput "$work\$id.txt" -RedirectStandardError "$work\$id.err"
Limit-Process $p
if (-not $p.WaitForExit($Seconds * 1000)) { $p.Kill(); $p.WaitForExit(); "TIMEOUT $Name" }
if ($Picture) { "$work\$Name.png" }
else {
  $text = "$(Get-Content "$work\$id.txt" -Raw)"
  if ($text -match '(?s)<pre id="out"[^>]*>(.*?)</pre>') { $Matches[1] } else { 'no output' }
  if ($text -match '<html[^>]* data-error="([^"]*)"') { "ERROR $($Matches[1])" }
}
# The browser can hold on to its files for a moment after it closes.
$made += "$work\$id.txt", "$work\$id.err", "$work\$id"
for ($try = 0; $try -lt 20; $try++) {
  $made = @($made | Where-Object { Test-Path $_ })
  if (-not $made) { break }
  if ($try) { Start-Sleep -Milliseconds 250 }
  $made | ForEach-Object { Remove-Item $_ -Recurse -Force -ErrorAction SilentlyContinue }
}

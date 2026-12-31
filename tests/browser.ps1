# Shared by page.ps1 and many.ps1: finds the browser, makes test pages and opens them.
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\gentle.ps1"
$browser = @($env:ZONEZ_BROWSER, "$env:ProgramFiles\Google\Chrome\Application\chrome.exe", "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
  "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe", "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe") | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
if (-not $browser) { throw 'No Chrome or Edge found. Set ZONEZ_BROWSER to its path.' }
$work = Join-Path ([IO.Path]::GetTempPath()) 'zone-z-tests'
$null = New-Item -ItemType Directory -Force $work
function Get-Url($path) { ([Uri]$path).AbsoluteUri }
function Get-NewId($name) { "$name-$([guid]::NewGuid().ToString('N').Substring(0, 8))" }

# The files that hold rules and data, and need nothing from the rest of the game to load.
$logic = 'terrain', 'data', 'rules', 'forge', 'endless', 'save', 'locker'

# Writes a copy of the game with one suite added, and returns its path.
function New-TestPage($suite, $root) {
  # Listens from the very start, so an error while the game loads is noticed too.
  $listen = "<script>addEventListener('error', e => document.documentElement.setAttribute('data-error', (e.message + ' ' + (e.filename || '').split('/').pop() + ':' + e.lineno).replace(/[`"<>&]/g, '')));</script>"
  $html = [IO.File]::ReadAllText("$root\index.html")
  if ($suite -eq 'unit') { # just the rules: no page, and none of the other scripts
    $scripts = $logic | ForEach-Object { "<script src=`"js/$_.js`"></script>" }
    $html = "<!doctype html><html><head></head><body><script>const Z = window.Z = {};</script>$($scripts -join '')</body></html>"
    $shared = @()
  } else { $shared = @("$PSScriptRoot\shared.js") }
  $html = $html.Replace('<head>', "<head><base href=`"$(Get-Url "$root\")`">$listen")
  $added = $shared + "$PSScriptRoot\suites\$suite.js" | ForEach-Object {
    if (-not (Test-Path $_)) { throw "There is no $_" }
    "<script src=`"$(Get-Url $_)`"></script>"
  }
  $page = "$work\$(Get-NewId $suite).html"
  [IO.File]::WriteAllText($page, $html.Replace('</body>', "$added</body>"))
  $page
}

# Opens a page. The browser's files, and what it prints, go next to it under the name $id.
function Start-Browser($id, $url, $w, $h, $flags) {
  $flags = @('--headless=new', '--no-first-run', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files', '--hide-scrollbars',
    "--user-data-dir=`"$work\$id`"", "--window-size=$w,$h") + $flags + "`"$url`""
  Initialize-Limits
  $p = Start-Process $browser -ArgumentList $flags -PassThru -NoNewWindow -RedirectStandardOutput "$work\$id.txt" -RedirectStandardError "$work\$id.err"
  Limit-Process $p
  $p
}

# The browser can hold on to its files for a moment after it closes.
function Remove-TestFiles($files) {
  for ($try = 0; $try -lt 20; $try++) {
    $files = @($files | Where-Object { Test-Path $_ })
    if (-not $files) { break }
    if ($try) { Start-Sleep -Milliseconds 250 }
    $files | ForEach-Object { Remove-Item $_ -Recurse -Force -ErrorAction SilentlyContinue }
  }
}

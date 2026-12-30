# Opens the game in headless Chrome or Edge with one suite added, and prints what the suite reports.
# With -Picture it saves a screenshot and prints its path instead.
param(
  [Parameter(Mandatory)][string]$Suite, [string]$Query = '', [string]$Name = '',
  [switch]$Picture, [int]$W = 1600, [int]$H = 900, [switch]$Phone,
  [string]$Root = '', [int]$Seconds = 280)
if (-not $Name) { $Name = $Suite }
if (-not $Root) { $Root = Split-Path $PSScriptRoot } # not known yet while the settings are read
if (-not $Picture) { return (& "$PSScriptRoot\many.ps1" @(@{ Suite = $Suite; Query = $Query; Name = $Name; Root = $Root }) -W $W -H $H -Seconds $Seconds).Text }

. "$PSScriptRoot\browser.ps1"
$id = Get-NewId $Name; $page = New-TestPage $Suite $Root
$url = "$(Get-Url $page)?do=shot&$Query"
$files = $page, "$work\$id.txt", "$work\$id.err", "$work\$id"
if ($Phone) { # a headless window can't be this narrow, so put the page in a frame
  $wrap = "$work\$id-frame.html"
  [IO.File]::WriteAllText($wrap, "<body style='margin:0;background:#888'><iframe src='$url' style='border:0;width:390px;height:844px'></iframe>")
  $url = Get-Url $wrap; $W = 600; $H = 844; $files += $wrap
}
# The page gets 1.5 seconds of its own time, which pass as fast as it can draw them.
$p = Start-Browser $id $url $W $H @('--virtual-time-budget=1500', "--screenshot=`"$work\$Name.png`"")
if (-not $p.WaitForExit($Seconds * 1000)) { $p.Kill(); $p.WaitForExit(); "TIMEOUT $Name" }
"$work\$Name.png"
Remove-TestFiles $files

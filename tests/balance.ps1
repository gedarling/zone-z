# Flies whole endless runs with a simulated pilot, and sums up how far they get and how long bosses take.
# Half are on a phone-width field (12) and half on a wide one (22). `any` takes cards at random, `gun` prefers guns.
param([int]$N = 6, [int]$Max = 1200, [int]$From = 1, [ValidateSet('', 'save', 'spend')][string]$Shop = '')
# N: runs of each kind. Max: when to stop one, in seconds. From: the sector to start in.
# Shop: what credits go on. Nothing, only buying back in (save), or repairs, bombs and redeals too (spend).
$pages = foreach ($w in 12, 22) { foreach ($cards in 'any', 'gun') { foreach ($k in 1..$N) { @{ Suite = 'play'; Query = "endless=1&w=$w&pol=$cards&n=1&max=$Max&from=$From&shop=$Shop&k=$k"; Name = "$w $cards $k" } } } }
$runs = foreach ($r in & "$PSScriptRoot\many.ps1" $pages) {
  $read = $false
  foreach ($line in $r.Text -split "`n") {
    if ($line -match '^END (\w+) sector (\d+) t=(\d+) score (\d+) (\w*) (\w*).*boss\): ?(.*)') {
      $read = $true
      [pscustomobject]@{ Kind = $r.Name -replace ' \d+$'; End = $Matches[1]; Sector = [int]$Matches[2]; Time = [int]$Matches[3]; Theme = $Matches[5]; Boost = [int]([regex]::Match($line, 'boost (\d+)').Groups[1].Value); Fights = $Matches[7]; Backs = [regex]::Match($line, 'backs\[(.*?)\]').Groups[1].Value }
    }
  }
  if (-not $read) { Write-Warning "$($r.Name): $($r.Text)" }
}
if (-not $runs) { exit 1 }
function Get-Minutes($s) { [Math]::Round($s / 60, 1) }
$runs | Group-Object Kind | ForEach-Object { "$($_.Name): " + (($_.Group | Sort-Object Time | ForEach-Object { "s$($_.Sector)/$(Get-Minutes $_.Time)m$(if ($_.End -eq 'limit') { '+' })" }) -join '  ') }
$sorted = @($runs | Sort-Object Time); $mid = $sorted[[int][Math]::Floor($sorted.Count / 2)]
$where = ($runs | Where-Object End -eq 'down' | Group-Object Theme | Sort-Object Count -Descending | ForEach-Object { "$($_.Name) $($_.Count)" }) -join ', '
"Cannon boost at the end, by sector reached: " + (($runs | Sort-Object Sector | ForEach-Object { "s$($_.Sector) +$($_.Boost)" }) -join ', ')
"All $($sorted.Count): median sector $($mid.Sector), $(Get-Minutes $mid.Time) min. Shot down in: $where. A + means still flying at the limit."
if ($Shop) { 'Bought back in at, and when each ended: ' + (($runs | Sort-Object Time | ForEach-Object { "[$($_.Backs)] s$($_.Sector)@$($_.Time)" }) -join '  ') }
'Seconds each boss took, by sector:'
[regex]::Matches(($runs.Fights -join ' '), '(\w+)@(\d+):(\d+)\+(\d+)') | ForEach-Object { [pscustomobject]@{ Boss = $_.Groups[1].Value; Sector = [int]$_.Groups[2].Value; Time = [int]$_.Groups[4].Value } } |
  Group-Object Boss | ForEach-Object {
    $early = $_.Group | Where-Object Sector -le 3 | ForEach-Object Time | Sort-Object
    $late = $_.Group | Where-Object Sector -gt 3 | ForEach-Object Time | Sort-Object
    "  $($_.Name.PadRight(12)) 1-3: $($early -join ' ')   4+: $($late -join ' ')"
  }

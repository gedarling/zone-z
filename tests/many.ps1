# Runs several pages at once. Each entry is a hashtable of page.ps1 settings, with a Name.
param([Parameter(Mandatory)][hashtable[]]$Pages)
$most = [Math]::Max(2, [Math]::Min(4, [Math]::Floor([Environment]::ProcessorCount / 4)))
$jobs = foreach ($set in $Pages) {
  while (@(Get-Job -State Running).Count -ge $most) { Start-Sleep -Milliseconds 100 }
  Start-Job { param($script, $set) & $script @set } -ArgumentList "$PSScriptRoot\page.ps1", $set
}
$i = 0
foreach ($job in $jobs) {
  $text = try { @(Receive-Job $job -Wait -ErrorAction Stop) -join "`n" } catch { "ERROR $_" }
  Remove-Job $job -Force
  [pscustomobject]@{ Name = @($Pages)[$i++].Name; Text = $text }
}

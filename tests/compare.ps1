# Checks that the regular zones still play exactly as they did at an earlier commit.
# Flies each one with the same inputs and random numbers, and compares everything that happens.
param([string]$Ref = 'HEAD')
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$old = Join-Path ([IO.Path]::GetTempPath()) "zone-z-tests\old-$([guid]::NewGuid().ToString('N').Substring(0, 8))"
$null = New-Item -ItemType Directory -Force $old
git -C $root archive --format=zip -o "$old.zip" $Ref index.html css js
if ($LASTEXITCODE) { throw "Can't read $Ref" }
Expand-Archive "$old.zip" $old
$pages = foreach ($w in 12, 22) { foreach ($z in 0..6) { foreach ($from in $root, $old) { @{ Suite = 'levels'; Query = "z=$z&w=$w"; Name = "zone $($z + 1), width $($w * 2)"; Root = $from } } } }
$r = @(& "$PSScriptRoot\many.ps1" $pages); $changed = 0
for ($i = 0; $i -lt $r.Count; $i += 2) {
  $same = $r[$i].Text -ceq $r[$i + 1].Text -and $r[$i].Text -match '^SAME'
  "$(if ($same) { 'same   ' } else { $changed++; 'CHANGED' }) $($r[$i].Name)"
}
Remove-Item "$old.zip", $old -Recurse -Force
"$changed changed since $Ref"
exit [int]($changed -gt 0)

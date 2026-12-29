# Which app has the microphone, tried on a pretend list of Mote's own in the registry, never on the real one. powershell -File test/mic.ps1
$src = Get-Content -Raw -Encoding UTF8 (Join-Path $PSScriptRoot '../src/main/host/watch.ps1'); $err = $null; $tree = [Management.Automation.Language.Parser]::ParseInput($src, [ref]$null, [ref]$err); if ($err.Count) { "BAD  watch.ps1 does not read: $($err[0].Message)"; exit 1 }
$f = $tree.Find({ param($n) $n -is [Management.Automation.Language.FunctionDefinitionAst] -and $n.Name -eq 'Get-Holder' }, $true); . ([scriptblock]::Create($f.Extent.Text))
$script:said = @(); function Say($o) { $script:said += $o }; $good = 0; $bad = 0; function Ok($t, $v) { if ($v) { $script:good++; "ok   $t" } else { $script:bad++; "BAD  $t | $($script:said | ConvertTo-Json -Compress)" } }
$name = "Software\MoteTest$PID"; $micKey = [Microsoft.Win32.Registry]::CurrentUser.CreateSubKey($name); $np = $micKey.CreateSubKey('NonPackaged'); $holds = @{ mic = @{ key = $micKey; said = '' }; cam = @{ key = $micKey; said = '' } }; $ownExe = ''; $now = [DateTime]::UtcNow.AddMinutes(-3).ToFileTimeUtc()
function Put($n, $stop) { $k = $np.CreateSubKey($n); $k.SetValue('LastUsedTimeStart', [long]$now, 'QWord'); $k.SetValue('LastUsedTimeStop', [long]$stop, 'QWord'); $k.Close() }
try {
  $ex = "$env:windir\explorer.exe"; Get-Holder 'mic'; Ok 'nothing in use, nothing said' ($said.Count -eq 0)
  Put 'C:#Nowhere#NotRunning12345.exe' 0; Get-Holder 'mic'; Ok 'an app that crashed is left out' ($said.Count -eq 0)
  Put ($ex -replace '\\', '#') 0; Get-Holder 'mic'; Ok 'the app in use, with its name' ($said.Count -eq 1 -and $said[0].app -match 'Explorer'); Ok 'and since when' ([Math]::Abs([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() - $said[0].since - 180000) -lt 8000)
  Get-Holder 'mic'; Ok 'said only once' ($said.Count -eq 1); Put ($ex -replace '\\', '#') $now; Get-Holder 'mic'; Ok 'and when it ends' ($said.Count -eq 2 -and $null -eq $said[1].app)
  Put ($ex -replace '\\', '#') 0; $script:said = @(); Get-Holder 'cam'; Ok 'the camera is told apart' ($said.Count -eq 1 -and $said[0].t -eq 'cam'); $script:said = @(1, 2); Put ($ex -replace '\\', '#') $now
  $ownExe = $ex; Put ($ex -replace '\\', '#') 0; Get-Holder 'mic'; Ok 'Mote itself does not count' ($said.Count -eq 2)
  $sw = [Diagnostics.Stopwatch]::StartNew(); 1..20 | ForEach-Object { Get-Holder 'mic' }; "     one look takes $([Math]::Round($sw.ElapsedMilliseconds / 20, 1)) ms"
} finally { $np.Close(); $micKey.Close(); [Microsoft.Win32.Registry]::CurrentUser.DeleteSubKeyTree($name, $false) }
"DONE mic: $good good, $bad bad"; exit $bad

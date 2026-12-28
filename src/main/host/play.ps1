# Lists the playlists in Spotify's own window, or presses Play on one of them, the way a screen reader would. No account, no login, nothing leaves the computer, and the mouse and keyboard are never touched.
# -Do list | play. The name comes in MOTE_NAME (base64), so no character in it can do any harm. -Loose also takes a result on the page that is open, for an album that was searched for.
param([string]$Do = 'list', [int]$Wait = 0, [string]$App = 'Spotify', [switch]$Loose, [long]$Window = 0)
$ErrorActionPreference = 'Stop'; [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
$A = [Windows.Automation.AutomationElement]; $up = [Windows.Automation.TreeWalker]::ControlViewWalker; $isBtn = New-Object Windows.Automation.PropertyCondition($A::ControlTypeProperty, [Windows.Automation.ControlType]::Button)
$want = if ($env:MOTE_NAME) { [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($env:MOTE_NAME)).Trim() } else { '' }
# Letter by letter. The usual comparison ignores most emoji, so two playlists named only with emoji would look the same to it.
function Same($a, $b) { [string]::Equals([string]$a, [string]$b, [StringComparison]::Ordinal) }
function Starts($a, $b) { ([string]$a).StartsWith([string]$b, [StringComparison]::Ordinal) }
function Say($o) { [Console]::Out.WriteLine(($o | ConvertTo-Json -Compress -Depth 4)) }
function Look {
  $h = [IntPtr]$Window; if (-not $Window) { $p = Get-Process $App -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1; if (-not $p) { return $null }; $h = $p.MainWindowHandle }
  $grids = @{}; $l = foreach ($b in $A::FromHandle($h).FindAll('Descendants', $isBtn)) {
    $n = $b.Current.Name; if (-not $n -or $n.IndexOf(' ') -lt 1) { continue }; $e = $b; $grid = $false; $nav = $false
    for ($i = 0; $i -lt 14 -and ($e = $up.GetParent($e)); $i++) { $t = $e.Current.ControlType; if ($t -eq [Windows.Automation.ControlType]::DataGrid) { $grid = $true }; if ("$($e.Current.LocalizedControlType) $($e.Current.AriaRole)" -match 'navigation' -or $e.Current.Name -eq 'Main') { $nav = $true; break } }
    [pscustomobject]@{ name = $n; lib = ($grid -and $nav); el = $b }
  }; , @($l)
}
# The word in front of every name, "Play" in English, is found out by counting, so it works in any language that puts it first.
function Word($l) { @($l | Where-Object lib | ForEach-Object { ($_.name -split ' ', 2)[0] } | Group-Object | Sort-Object Count -Descending)[0].Name }
$end = (Get-Date).AddSeconds($Wait); $seen = $false; $last = -1
do {
  try { $l = Look } catch { $l = $null }
  if ($null -ne $l) {
    $seen = $true; $w = Word $l; if (-not $w) { $w = 'Play' }
    if ($Do -eq 'list') { $names = @($l | Where-Object { $_.lib -and (Starts $_.name "$w ") } | ForEach-Object { $_.name.Substring($w.Length + 1).Trim() }); $had = New-Object 'Collections.Generic.HashSet[string]' ([StringComparer]::Ordinal); $names = @($names | Where-Object { $_ -and $had.Add($_) }); if ($names.Count -and ($names.Count -eq $last -or $Wait -eq 0)) { Say @{ ok = $true; names = $names }; exit 0 }; $last = $names.Count }
    else {
      $hit = $l | Where-Object { Same $_.name.Trim() "$w $want" } | Sort-Object { -not $_.lib } | Select-Object -First 1
      if (-not $hit -and $Loose) { $hit = $l | Where-Object { -not $_.lib -and (Starts $_.name "$w ") -and $_.name.IndexOf($want, [StringComparison]::OrdinalIgnoreCase) -ge 0 } | Select-Object -First 1 }
      if ($hit) { $hit.el.GetCurrentPattern([Windows.Automation.InvokePattern]::Pattern).Invoke(); Say @{ ok = $true }; exit 0 }
      if ($l | Where-Object { $_.lib -and (Same ($_.name -split ' ', 2)[1].Trim() $want) -and -not (Starts $_.name "$w ") }) { Say @{ ok = $true; already = $true }; exit 0 }
    }
  }
  if ((Get-Date) -lt $end) { Start-Sleep -Milliseconds 600 }
} while ((Get-Date) -lt $end)
Say @{ ok = $false; why = $(if ($seen) { 'missing' } else { 'closed' }) }

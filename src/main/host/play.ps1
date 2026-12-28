# Lists the playlists in Spotify's own window, or presses Play on one of them, the way a screen reader would. No account, no login, nothing leaves the computer, and the mouse and keyboard are never touched.
# -Do list | play. Called by host.ps1, which hands the name over as plain data, so no character in it can do any harm. -Loose also takes a result on the page that is open, for an album that was searched for.
param([string]$Do = 'list', [string]$Name = '', [string]$App = 'Spotify', [switch]$Loose, [int]$Skip = 0, [long]$Window = 0)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
$A = [Windows.Automation.AutomationElement]; $up = [Windows.Automation.TreeWalker]::ControlViewWalker; $isBtn = New-Object Windows.Automation.PropertyCondition($A::ControlTypeProperty, [Windows.Automation.ControlType]::Button)
$want = $Name.Trim()
# Letter by letter. The usual comparison ignores most emoji, so two playlists named only with emoji would look the same to it.
function Same($a, $b) { [string]::Equals([string]$a, [string]$b, [StringComparison]::Ordinal) }
function Starts($a, $b) { ([string]$a).StartsWith([string]$b, [StringComparison]::Ordinal) }
# Everything is asked for in one go. Asking button by button took twelve seconds, this takes half a one.
$ask = New-Object Windows.Automation.CacheRequest; $ask.Add($A::NameProperty); $isGrid = New-Object Windows.Automation.PropertyCondition($A::ControlTypeProperty, [Windows.Automation.ControlType]::DataGrid)
function Names($root, $cond) { $on = $ask.Activate(); try { , @($root.FindAll('Descendants', $cond)) } finally { $on.Dispose() } }
function Look([switch]$All) {
  $h = [IntPtr]$Window; if (-not $Window) { $p = Get-Process $App -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1; if (-not $p) { return @{ closed = $true } }; $h = $p.MainWindowHandle }
  $root = $A::FromHandle($h); $lib = $null
  foreach ($g in (Names $root $isGrid)) { $e = $g; for ($i = 0; $i -lt 14 -and ($e = $up.GetParent($e)); $i++) { if ("$($e.Current.LocalizedControlType) $($e.Current.AriaRole)" -match 'navigation' -or $e.Current.Name -eq 'Main') { $lib = $g; break } }; if ($lib) { break } }
  $l = @(); if ($lib) { $l = @(Names $lib $isBtn | ForEach-Object { $_ } | Where-Object { "$($_.Cached.Name)".IndexOf(' ') -gt 0 } | ForEach-Object { [pscustomobject]@{ name = $_.Cached.Name; lib = $true; el = $_ } }) }
  if ($All) { $l += @(Names $root $isBtn | ForEach-Object { $_ } | Where-Object { "$($_.Cached.Name)".IndexOf(' ') -gt 0 } | ForEach-Object { [pscustomobject]@{ name = $_.Cached.Name; lib = $false; el = $_ } }) }
  @{ list = @($l) }
}
# The word in front of every name, "Play" in English, is found out by counting, so it works in any language that puts it first.
function Word($l) { @($l | Where-Object lib | ForEach-Object { ($_.name -split ' ', 2)[0] } | Group-Object | Sort-Object Count -Descending)[0].Name }
# One look. The waiting is done by Mote, so the helper is never held up.
try { $o = if ($Do -eq 'list') { Look } else { Look -All } } catch { return @{ ok = $false; why = 'loading' } }
if ($o.closed) { return @{ ok = $false; why = 'closed' } }; $l = @($o.list)
$w = Word $l; if (-not $w) { $w = 'Play' }
if ($Do -eq 'list') { $had = New-Object 'Collections.Generic.HashSet[string]' ([StringComparer]::Ordinal); $names = @($l | Where-Object { Starts $_.name "$w " } | ForEach-Object { $_.name.Substring($w.Length + 1).Trim() } | Where-Object { $_ -and $had.Add($_) }); return @{ ok = [bool]$names.Count; why = 'loading'; names = $names } }
$hit = $l | Where-Object { Same $_.name.Trim() "$w $want" } | Sort-Object { -not $_.lib } | Select-Object -Skip $Skip -First 1   # Skip: the one before was a song with the same name
if (-not $hit -and $Loose) { $hit = $l | Where-Object { -not $_.lib -and (Starts $_.name "$w ") -and $_.name.IndexOf($want, [StringComparison]::OrdinalIgnoreCase) -ge 0 } | Select-Object -First 1 }
if ($hit) { $hit.el.GetCurrentPattern([Windows.Automation.InvokePattern]::Pattern).Invoke(); return @{ ok = $true } }
if ($l | Where-Object { $_.lib -and (Same ($_.name -split ' ', 2)[1].Trim() $want) -and -not (Starts $_.name "$w ") }) { return @{ ok = $true; already = $true } }
@{ ok = $false; why = $(if (@($l | Where-Object lib).Count) { 'missing' } else { 'loading' }) }

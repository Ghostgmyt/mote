# Does Mote tell a big window from a full-screen app? Checks the rule on known windows, then on the ones open right now, only by looking. test/cover.ps1 [-Wait Spotify]
param([string]$Wait = '')
$src = [IO.File]::ReadAllText("$PSScriptRoot\..\src\main\host\watch.ps1"); Add-Type ([regex]::Match($src, "(?s)Add-Type @'\r?\n(.*?)\r?\n'@").Groups[1].Value)
Add-Type -Name F -Namespace Q -MemberDefinition '[DllImport("user32.dll")] public static extern System.IntPtr GetForegroundWindow(); [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();'; [void][Q.F]::SetProcessDPIAware()
$good = 0; $bad = 0; function Ok($t, $v) { if ($v) { $script:good++; "ok   $t" } else { $script:bad++; "BAD  $t" } }
function Box($l, $t, $r, $b) { $x = New-Object V+R; $x.L = $l; $x.T = $t; $x.Rt = $r; $x.B = $b; $x }
$m = Box 0 0 1920 1080; $cls = 'Chrome_WidgetWin_1'
Ok 'a window stretched to the whole screen is not full screen' (-not [V]::Full(0x16CF0000, $false, $cls, (Box 0 0 1920 1080), $m))
Ok 'nor is a maximised one, with the taskbar hidden' (-not [V]::Full(0x17CF0000, $true, $cls, (Box -9 -9 1929 1089), $m))
Ok 'nor a maximised one that draws its own title bar' (-not [V]::Full(0x17070000, $true, 'App', (Box -9 -9 1929 1089), $m))
Ok 'nor a big one that leaves the taskbar free' (-not [V]::Full(0x16CF0000, $false, $cls, (Box 0 0 1920 1032), $m))
Ok 'a game without a frame is' ([V]::Full(-1778384896, $false, 'UnrealWindow', (Box 0 0 1920 1080), $m))
Ok 'a film in the browser is' ([V]::Full(0x16030000, $false, $cls, (Box 0 0 1920 1080), $m))
Ok 'a Store app in full screen is' ([V]::Full(0x14CF0000, $false, 'ApplicationFrameWindow', (Box 0 0 1920 1080), $m))
Ok 'a maximised Store app is not' (-not [V]::Full(0x15CF0000, $true, 'ApplicationFrameWindow', (Box -9 -9 1929 1089), $m))
Ok 'a pointer that may go everywhere is not fenced in' (-not [V]::Fenced((Box 0 0 1920 1080), 0, 0, 1920, 1080))
Ok 'nor one on two screens' (-not [V]::Fenced((Box -1920 0 1920 1080), -1920, 0, 1920, 1080))
Ok 'a game that locks it in the middle is noticed' ([V]::Fenced((Box 960 540 961 541), 0, 0, 1920, 1080))
Ok 'and one that keeps it in a window' ([V]::Fenced((Box 200 100 1700 1000), 0, 0, 1920, 1080))
Ok 'typing in a maximised window, which hides the pointer, is not a game' (-not [V]::Game(0x17CF0000, $true, $cls, (Box -9 -9 1929 1089), $m, $false))
Ok 'a maximised game that locks the mouse is' ([V]::Game(0x17CF0000, $true, 'UnrealWindow', (Box -9 -9 1929 1089), $m, $true))
Ok 'a locked mouse in a smaller window is not' (-not [V]::Game(0x16CF0000, $false, $cls, (Box 200 100 1700 1000), $m, $true))
Ok 'a game without a frame is one, with the mouse free in its menu' ([V]::Game(-1778384896, $false, 'UnrealWindow', (Box 0 0 1920 1080), $m, $false))
# Whatever is in front now was taken for a game once. If it is a normal window, that must not stick.
$h = [Q.F]::GetForegroundWindow(); $was = [V]::Cover(0); [V].GetField('game', [Reflection.BindingFlags]'NonPublic,Static').SetValue($null, $h); $then = [V]::Cover(0); Ok "one mistake does not stick: $was, then $then" ($was -eq $then)
for ($i = 0; $i -lt 5; $i++) { $now = [V]::Cover(0); Start-Sleep -Milliseconds 120 }
Ok "right now: cover $now, mouse taken $([V]::Held)" ($now -in 0, 1, 2)
"DONE cover: $good good, $bad bad"
if ($Wait) { $end = (Get-Date).AddMinutes(9); while ((Get-Date) -lt $end) { $h = (Get-Process $Wait -ErrorAction SilentlyContinue | Where-Object MainWindowHandle -ne 0 | Select-Object -First 1).MainWindowHandle; $f = [Q.F]::GetForegroundWindow(); if ($h -and $f -eq $h) { "with $Wait in front Mote sees: $([V]::Cover(0))  (1 = opens, 2 = stays away)"; exit }; Start-Sleep -Milliseconds 400 }; "$Wait was never in front" }
exit $bad

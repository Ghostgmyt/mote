# Opens three throwaway windows in turn and asks the helper what it sees. Closes only what it opened.
param([string]$HostScript,[string]$Fx)
$i=New-Object Diagnostics.ProcessStartInfo 'powershell.exe',"-NoProfile -ExecutionPolicy Bypass -File `"$HostScript`""; $i.UseShellExecute=$false; $i.RedirectStandardInput=$true; $i.RedirectStandardOutput=$true; $i.CreateNoWindow=$true
$h=[Diagnostics.Process]::Start($i); $script:at=0; function Ask { $h.StandardInput.WriteLine("{`"id`":1,`"cmd`":`"ctx`",`"hwnd`":$script:at}"); ($h.StandardOutput.ReadLine() | ConvertFrom-Json).value }
function Wait-For($name,$test) { for($k=0;$k -lt 24;$k++){ Start-Sleep -Milliseconds 400; if($script:proc){ $g=Get-Process $script:proc -ErrorAction SilentlyContinue | Where-Object MainWindowHandle | Select-Object -First 1; if(-not $g){ continue }; $script:at=$g.MainWindowHandle.ToInt64() }; $c=Ask; if(& $test $c){ "ok   $name"; return } }; "FAIL $name (saw app '$($c.app)', $(@($c.files).Count) files, url: $([bool]$c.url))" }
[void](Ask)
foreach($t in @(@('Word','WINWORD','report.docx'),@('Excel','EXCEL','table.xlsx'),@('PowerPoint','POWERPNT','slides.pptx'))){
  if(Get-Process $t[1] -ErrorAction SilentlyContinue){ "skip $($t[0]) is already in use"; continue }
  $script:proc=$t[1]; Copy-Item "$Fx\$($t[2])" "$Fx\ctx-$($t[2])" -Force; $exe=(Get-ItemProperty "HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\$($t[1]).EXE")."(default)"; Start-Process $exe "`"$Fx\ctx-$($t[2])`""; $want="*ctx-$($t[2])"; Wait-For "sees the open $($t[0]) file" { param($c) $c.files -like $want }.GetNewClosure()
  Get-Process $t[1] -ErrorAction SilentlyContinue | ForEach-Object { [void]$_.CloseMainWindow(); if(-not $_.WaitForExit(5000)){ $_.Kill() } }
}
$script:proc=$null; $script:at=0; Start-Process explorer.exe "/select,`"$Fx\photo.png`""; Wait-For 'sees the selected file in a folder' { param($c) $c.files -like '*photo.png' }
foreach($s in @((New-Object -ComObject Shell.Application).Windows())){ try { if($s.Document.Folder.Self.Path -eq $Fx){ $s.Quit() } } catch {} }
$edge=@("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe","$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
if($edge){ $prof="$Fx\edge-profile"; Start-Process $edge "--user-data-dir=`"$prof`" --no-first-run --no-default-browser-check --new-window https://example.com/"; Wait-For 'sees the page in the browser' { param($c) $c.url -like '*example.com*' }
  Get-CimInstance Win32_Process -Filter "Name='msedge.exe'" | Where-Object { $_.CommandLine -like "*$prof*" } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue } }
$h.StandardInput.Close()

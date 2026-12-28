# How much memory a running Mote takes, part by part: the same number the Task Manager shows. ram.ps1 -Id <process id of Mote>
param([int]$Id, [string]$Say = '')
$all = @(Get-CimInstance Win32_Process | Select-Object ProcessId, ParentProcessId, Name, CommandLine, CreationDate); $born = @{}; foreach ($p in $all) { $born[[int]$p.ProcessId] = $p.CreationDate }; $ids = @($Id); do { $n = $ids.Count; $ids = @($all | Where-Object { $ids -contains $_.ProcessId -or ($ids -contains $_.ParentProcessId -and $_.CreationDate -ge $born[[int]$_.ParentProcessId]) } | ForEach-Object ProcessId) } while ($ids.Count -ne $n)
$mem = @{}; Get-CimInstance Win32_PerfRawData_PerfProc_Process | ForEach-Object { $mem[[int]$_.IDProcess] = $_.WorkingSetPrivate / 1MB }
$sum = 0; $o = foreach ($p in $all | Where-Object { $ids -contains $_.ProcessId -and $_.Name -ne 'conhost.exe' -and $_.ProcessId -ne $PID }) { $m = [math]::Round($mem[[int]$p.ProcessId]); $sum += $m; $k = if ($p.CommandLine -match '--type=([\w-]+)') { $matches[1] } elseif ($p.CommandLine -match '(\w+)\.ps1') { $matches[1] } elseif ($p.Name -match 'llama') { 'AI' } else { 'main' }; "$k $m" }
'{0}: {1} MB  ({2})' -f $Say, $sum, ($o -join ', ')

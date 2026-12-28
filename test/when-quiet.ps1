# Waits until the computer is quiet (nothing heavy running, no game open), at most two hours.
$end = (Get-Date).AddHours(2); $calm = 0
while ((Get-Date) -lt $end) { $a = @{}; Get-Process | ForEach-Object { $a[$_.Id] = $_.CPU }; Start-Sleep 8; $sum = 0; Get-Process | ForEach-Object { if ($a.ContainsKey($_.Id) -and $_.Id -ne 0) { $sum += ($_.CPU - $a[$_.Id]) } }; $load = $sum / 8 / [Environment]::ProcessorCount * 100; $game = Get-Process BloodStrike, FortniteClient-Win64-Shipping, Goals -ErrorAction SilentlyContinue; if ($load -lt 25 -and -not $game) { $calm++ } else { $calm = 0 }; if ($calm -ge 3) { "quiet at $(Get-Date -Format T)"; exit 0 }; Start-Sleep 45 }
'still busy'; exit 1

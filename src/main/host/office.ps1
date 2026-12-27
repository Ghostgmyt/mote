# One-off Office conversions, using the copy of Office already on this PC.
param([string]$In, [string]$Out, [string]$To)
$ErrorActionPreference = 'Stop'
# Reports which Office process we started, so the app can close that one, and only that one, if it gets stuck.
function Tell-Mine($name, $before) { $script:mine = @(Get-Process $name -ErrorAction SilentlyContinue | Where-Object { $before -notcontains $_.Id } | ForEach-Object { $_.Id })[0]; if ($script:mine) { [Console]::Out.WriteLine("PID=$script:mine"); [Console]::Out.Flush() } }
function Now-Running($name) { @(Get-Process $name -ErrorAction SilentlyContinue | ForEach-Object { $_.Id }) }
$ext = [IO.Path]::GetExtension($In).ToLower()
if ($ext -match '^\.(docx?|rtf|odt|docm)$') {
  $was = Now-Running WINWORD; $a = New-Object -ComObject Word.Application; Tell-Mine WINWORD $was
  try {
    $a.Visible = $false; $a.DisplayAlerts = 0; $a.AutomationSecurity = 3
    $d = $a.Documents.Open($In, $false, $true, $false, '?')   # a wrong password gives an error; no password would wait on a hidden prompt
    $d.ExportAsFixedFormat($Out, 17)
    $d.Close(0)
  } finally { $a.Quit([ref]0) }
} elseif ($ext -match '^\.(xlsx?|xlsm|ods|csv)$') {
  $was = Now-Running EXCEL; $a = New-Object -ComObject Excel.Application; Tell-Mine EXCEL $was
  try {
    $a.Visible = $false; $a.DisplayAlerts = $false; $a.AutomationSecurity = 3
    $d = $a.Workbooks.Open($In, 0, $true, [Type]::Missing, '?')
    if ($To -eq 'pdf') { $d.ExportAsFixedFormat(0, $Out) } else { $d.SaveAs($Out, 51) }
    $d.Close($false)
  } finally { $a.Quit() }
} elseif ($ext -match '^\.(pptx?|odp|pptm)$') {
  $was = Now-Running POWERPNT; $a = New-Object -ComObject PowerPoint.Application; Tell-Mine POWERPNT $was
  try {
    $a.AutomationSecurity = 3
    $d = $a.Presentations.Open($In, -1, 0, 0)
    $d.SaveAs($Out, 32); $d.Close()
  } finally { if ($a.Presentations.Count -eq 0) { $a.Quit() } }
} else { throw "Cannot convert $ext files" }

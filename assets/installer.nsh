; When Mote is removed, the pop-ups it had quieted come back, also if it was ended the hard way. Not while it is only being replaced by a newer one.
!macro customUnInstall
  ${ifNot} ${isUpdated}
    nsExec::Exec `powershell -NoProfile -NonInteractive -Command "try { $$h = (Get-Content -Raw -LiteralPath (Join-Path $$env:APPDATA 'Mote\settings.json') | ConvertFrom-Json).hushed; foreach ($$p in $$h.PSObject.Properties) { $$k = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Notifications\Settings\' + $$p.Name; if ($$null -eq $$p.Value) { Remove-ItemProperty -LiteralPath $$k -Name ShowBanner -ErrorAction SilentlyContinue } else { Set-ItemProperty -LiteralPath $$k -Name ShowBanner -Value ([int]$$p.Value) } } } catch {}"`
    Pop $0
  ${endIf}
!macroend

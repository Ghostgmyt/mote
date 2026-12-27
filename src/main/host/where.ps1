# Where this computer is, roughly, from Windows itself. Only runs when the person presses "Find me".
$ErrorActionPreference = 'Stop'; [Console]::OutputEncoding = New-Object Text.UTF8Encoding $false
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$as = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
function Await($op, $type) { $t = $as.MakeGenericMethod($type).Invoke($null, @($op)); if (-not $t.Wait(20000)) { throw 'slow' }; $t.Result }
[void][Windows.Devices.Geolocation.Geolocator, Windows.Devices.Geolocation, ContentType = WindowsRuntime]
$a = Await ([Windows.Devices.Geolocation.Geolocator]::RequestAccessAsync()) ([Windows.Devices.Geolocation.GeolocationAccessStatus]); if ("$a" -ne 'Allowed') { '{"no":true}'; exit }
$g = New-Object Windows.Devices.Geolocation.Geolocator; $g.DesiredAccuracyInMeters = 3000; $p = Await ($g.GetGeopositionAsync()) ([Windows.Devices.Geolocation.Geoposition]); $c = $p.Coordinate.Point.Position
@{ lat = [math]::Round($c.Latitude, 1); lon = [math]::Round($c.Longitude, 1); country = "$($p.CivicAddress.Country)" } | ConvertTo-Json -Compress

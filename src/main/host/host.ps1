# Long-lived helper. Reads one JSON command per line, writes one JSON reply per line.
param([int]$OwnPid = 0)
$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = New-Object System.Text.UTF8Encoding $false
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, System.Windows.Forms, System.Runtime.WindowsRuntime
# The real picture of an app, see-through where it should be, exactly as the Start menu shows it.
Add-Type -ReferencedAssemblies System.Drawing @'
using System; using System.IO; using System.Drawing; using System.Drawing.Imaging; using System.Runtime.InteropServices;
public static class Ico {
  [StructLayout(LayoutKind.Sequential)] public struct SZ { public int X,Y; }
  [ComImport, Guid("bcc18b79-ba16-442f-80c4-8a59c30c463b"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface F { [PreserveSig] int GetImage(SZ s, int f, out IntPtr b); }
  [DllImport("shell32.dll", CharSet=CharSet.Unicode, PreserveSig=false)] static extern void SHCreateItemFromParsingName(string p, IntPtr c, [MarshalAs(UnmanagedType.LPStruct)] Guid i, [MarshalAs(UnmanagedType.Interface)] out F o);
  [DllImport("gdi32.dll")] static extern bool DeleteObject(IntPtr h); [DllImport("user32.dll")] static extern IntPtr GetDC(IntPtr h); [DllImport("user32.dll")] static extern int ReleaseDC(IntPtr h, IntPtr d);
  [StructLayout(LayoutKind.Sequential)] struct BI { public int Size,W,H; public short P,Bits; public int C,I,XP,YP,U,Im; public int R; }
  [DllImport("gdi32.dll")] static extern int GetDIBits(IntPtr d, IntPtr b, uint s, uint n, [Out] byte[] p, ref BI i, uint u);
  public static string Get(string id, int n){ F f; SHCreateItemFromParsingName("shell:AppsFolder\\"+id,IntPtr.Zero,typeof(F).GUID,out f); IntPtr h; SZ z; z.X=n; z.Y=n; if(f.GetImage(z,4,out h)!=0||h==IntPtr.Zero) return null;
    try { var i=new BI(); i.Size=40; i.W=n; i.H=-n; i.P=1; i.Bits=32; var p=new byte[n*n*4]; IntPtr d=GetDC(IntPtr.Zero); try { if(GetDIBits(d,h,0,(uint)n,p,ref i,0)==0) return null; } finally { ReleaseDC(IntPtr.Zero,d); }
      // Some icons come with their see-through pixels already mixed in, others not. A colour stronger than its own opacity gives the second kind away. Read wrongly, the edge gets a pale fringe.
      var kind=PixelFormat.Format32bppPArgb; for(int q=0;q<p.Length;q+=4) if(p[q]>p[q+3]||p[q+1]>p[q+3]||p[q+2]>p[q+3]){ kind=PixelFormat.Format32bppArgb; break; }
      using(var b=new Bitmap(n,n,kind)){ var k=b.LockBits(new Rectangle(0,0,n,n),ImageLockMode.WriteOnly,kind); Marshal.Copy(p,0,k.Scan0,p.Length); b.UnlockBits(k); using(var m=new MemoryStream()){ b.Save(m,ImageFormat.Png); return Convert.ToBase64String(m.ToArray()); } } } finally { DeleteObject(h); } }
}
'@
Add-Type @'
using System; using System.Text; using System.Runtime.InteropServices;
public static class W {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern IntPtr GetWindow(IntPtr h, uint c);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern int GetWindowLong(IntPtr h, int i);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint p);
  [DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(IntPtr h, int a, out int v, int s);
  delegate bool Each(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr h, Each f, IntPtr l);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("oleacc.dll")] static extern int AccessibleObjectFromWindow(IntPtr h, uint id, ref Guid iid, [MarshalAs(UnmanagedType.IDispatch)] out object o);
  // The Office document shown in this exact window, or null.
  public static object Office(IntPtr top, string cls){ object found=null;
    EnumChildWindows(top,(h,l)=>{ var s=new StringBuilder(64); GetClassName(h,s,64); if(s.ToString()!=cls) return true;
      var iid=new Guid("00020400-0000-0000-C000-000000000046"); object o; if(AccessibleObjectFromWindow(h,0xFFFFFFF0,ref iid,out o)==0 && o!=null){ found=o; return false; } return true; },IntPtr.Zero); return found; }
  public static string Title(IntPtr h){ var s=new StringBuilder(512); GetWindowText(h,s,512); return s.ToString(); }
  public static uint Pid(IntPtr h){ uint p; GetWindowThreadProcessId(h, out p); return p; }
  public static bool Real(IntPtr h){
    if(!IsWindowVisible(h)||IsIconic(h)||Title(h).Length==0) return false;
    if((GetWindowLong(h,-20)&0x80)!=0) return false;
    int c=0; DwmGetWindowAttribute(h,14,out c,4); return c==0; }
}
'@


Add-Type @'
using System; using System.Collections.Generic; using System.Runtime.InteropServices;
// Volume and output devices. The switch uses the same system interface as the Windows volume flyout.
public static class Au {
  [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class Enumr {}
  [Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IEnum { int EnumAudioEndpoints(int flow,int mask,out ICol c); int GetDefaultAudioEndpoint(int flow,int role,out IDev d); }
  [Guid("0BD7A1BE-7A1A-44DB-8397-CC5392387B5E"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface ICol { int GetCount(out uint n); int Item(uint i,out IDev d); }
  [Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IDev { int Activate(ref Guid g,int ctx,IntPtr p,[MarshalAs(UnmanagedType.IUnknown)] out object o); int OpenPropertyStore(int m,out IStore s); int GetId([MarshalAs(UnmanagedType.LPWStr)] out string id); }
  [StructLayout(LayoutKind.Sequential)] struct Key { public Guid g; public int id; }
  [StructLayout(LayoutKind.Explicit)] struct Var { [FieldOffset(0)] public ushort vt; [FieldOffset(8)] public IntPtr p; [FieldOffset(16)] public IntPtr q; }
  [Guid("886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IStore { int GetCount(out int n); int GetAt(int i,out Key k); int GetValue(ref Key k,out Var v); }
  [Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IVol { int a(IntPtr x); int b(IntPtr x); int c(out uint n); int d(float f,ref Guid g); int SetMasterVolumeLevelScalar(float f,ref Guid g); int e(out float f); int GetMasterVolumeLevelScalar(out float f); int h(uint n,float f,ref Guid g); int i(uint n,float f,ref Guid g); int j(uint n,out float f); int k(uint n,out float f); int SetMute([MarshalAs(UnmanagedType.Bool)] bool m,ref Guid g); int GetMute([MarshalAs(UnmanagedType.Bool)] out bool m); }
  [ComImport, Guid("870AF99C-171D-4F9E-AF0D-E63DF40C2BC9")] class Pol {}
  [Guid("F8679F50-850A-41CF-9C72-430F290290C8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IPol { int a(); int b(); int c(); int d(); int e(); int f(); int g(); int h(); int i(); int j(); int SetDefaultEndpoint([MarshalAs(UnmanagedType.LPWStr)] string id,int role); }
  static IEnum E(){ return (IEnum)new Enumr(); }
  static IVol V(){ IDev d; if(E().GetDefaultAudioEndpoint(0,1,out d)!=0) throw new Exception("No sound output"); var g=typeof(IVol).GUID; object o; Marshal.ThrowExceptionForHR(d.Activate(ref g,23,IntPtr.Zero,out o)); return (IVol)o; }
  public static float Get(){ float f; V().GetMasterVolumeLevelScalar(out f); return f; } public static bool Mute(){ bool m; V().GetMute(out m); return m; }
  public static void Set(float f){ var g=Guid.Empty; var v=V(); v.SetMasterVolumeLevelScalar(Math.Max(0,Math.Min(1,f)),ref g); if(f>0) v.SetMute(false,ref g); }
  public static List<string[]> Outs(){ var l=new List<string[]>(); string def=""; IDev d; if(E().GetDefaultAudioEndpoint(0,1,out d)==0) d.GetId(out def); ICol c; E().EnumAudioEndpoints(0,1,out c); uint n; c.GetCount(out n);
    for(uint i=0;i<n;i++){ c.Item(i,out d); string id; d.GetId(out id); IStore s; d.OpenPropertyStore(0,out s); var k=new Key{g=new Guid("A45C254E-DF1C-4EFD-8020-67D146A850E0"),id=14}; Var v; s.GetValue(ref k,out v); l.Add(new[]{id,Marshal.PtrToStringUni(v.p),id==def?"1":""}); } return l; }
  public static void Use(string id){ var p=(IPol)new Pol(); for(int r=0;r<3;r++) Marshal.ThrowExceptionForHR(p.SetDefaultEndpoint(id,r)); }
}
'@

function Find-Window {
  $h = [W]::GetForegroundWindow()
  $first = $true
  for ($i = 0; $i -lt 400 -and $h -ne [IntPtr]::Zero; $i++) {
    $p = [W]::Pid($h)
    if ($p -ne $OwnPid -and [W]::Real($h)) { return @{ h = $h; pid = $p; front = $first } }
    $first = $false
    $h = [W]::GetWindow($h, 2)
  }
  return $null
}

function Get-Selection($front) {
  # UI Automation only: never sends keystrokes, so it is safe in terminals and forms.
  if (-not $front) { return $null }
  try {
    $f = [System.Windows.Automation.AutomationElement]::FocusedElement
    if ($f.Current.IsPassword) { return $null }
    $tp = $null
    if ($f.TryGetCurrentPattern([System.Windows.Automation.TextPattern]::Pattern, [ref]$tp)) {
      $t = ($tp.GetSelection() | ForEach-Object { $_.GetText(20000) }) -join "`n"
      if ($t.Trim().Length -gt 1) { return $t }
    }
  } catch {}
  return $null
}

function Get-Url($h) {
  try {
    $root = [System.Windows.Automation.AutomationElement]::FromHandle($h)
    $c = New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ControlTypeProperty, [System.Windows.Automation.ControlType]::Edit)
    $e = $root.FindFirst([System.Windows.Automation.TreeScope]::Descendants, $c)
    if (-not $e) { return $null }
    $vp = $null
    if ($e.TryGetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern, [ref]$vp)) {
      $u = $vp.Current.Value
      if ($u -and $u -notmatch '\s' -and $u -match '\.') { if ($u -notmatch '^[a-z]+:') { $u = "https://$u" }; if ($u -match '^https?:') { return $u } }
    }
  } catch {}
  return $null
}

function Get-Context($at) {
  # $at is only used by the tests, to look at one given window.
  if ($at) { $w = @{ h = [IntPtr][int64]$at; pid = [W]::Pid([IntPtr][int64]$at); front = $false } } else { $w = Find-Window }
  if (-not $w) { return @{ app = $null } }
  $name = (Get-Process -Id $w.pid).ProcessName
  $r = @{ app = $name; title = [W]::Title($w.h); hwnd = $w.h.ToInt64(); files = @(); url = $null; selection = (Get-Selection $w.front) }
  try {
    switch -Regex ($name) {
      '^WINWORD$'  { $o = [W]::Office($w.h, '_WwG'); if ($o) { $f = $o.Document } else { $f = [Runtime.InteropServices.Marshal]::GetActiveObject('Word.Application').ActiveDocument }; if ($f.Path) { $r.files = @($f.FullName) } }
      '^EXCEL$'    { $o = [W]::Office($w.h, 'EXCEL7'); if ($o) { $f = $o.Parent } else { $f = [Runtime.InteropServices.Marshal]::GetActiveObject('Excel.Application').ActiveWorkbook }; if ($f.Path) { $r.files = @($f.FullName) } }
      '^POWERPNT$' { $o = [W]::Office($w.h, 'paneClassDC'); if ($o) { $f = $o.Presentation } else { $f = [Runtime.InteropServices.Marshal]::GetActiveObject('PowerPoint.Application').ActivePresentation }; if ($f.Path) { $r.files = @($f.FullName) } }
      '^explorer$' {
        foreach ($s in (New-Object -ComObject Shell.Application).Windows()) {
          if ($s.HWND -eq $w.h.ToInt64()) { $r.files = @($s.Document.SelectedItems() | Select-Object -First 50 | ForEach-Object { $_.Path }) }
        }
      }
      '^(chrome|msedge|brave|firefox|opera|vivaldi|arc)$' { $r.url = Get-Url $w.h }
    }
  } catch {}
  $r.files = @($r.files | Where-Object { $_ -and (Test-Path -LiteralPath $_) })
  return $r
}

$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
function Await($op, $type) { $t = $asTask.MakeGenericMethod($type).Invoke($null, @($op)); $t.Wait(); $t.Result }

function Get-Ocr($path) {
  [void][Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
  [void][Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics, ContentType = WindowsRuntime]
  [void][Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
  $file = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync($path)) ([Windows.Storage.StorageFile])
  $stream = Await ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
  try {
    $dec = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
    $bmp = Await ($dec.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
    $best = ''; $bestScore = -1
    foreach ($lang in [Windows.Media.Ocr.OcrEngine]::AvailableRecognizerLanguages) {
      $eng = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($lang)
      $res = Await ($eng.RecognizeAsync($bmp)) ([Windows.Media.Ocr.OcrResult])
      $rtl = $lang.LayoutDirection -eq 'Rtl'
      $text = ($res.Lines | ForEach-Object { $_.Text }) -join "`n"
      # Score by letters in the script the engine is meant for, so Arabic pages pick Arabic.
      if ($rtl) { $score = 1.2 * [regex]::Matches($text, '[\u0590-\u08FF]').Count } else { $score = [regex]::Matches($text, '[^\W\d_\u0590-\u08FF]').Count + 0.5 * [regex]::Matches($text, '\d').Count }
      if ($score -gt $bestScore) { $best = $text; $bestScore = $score }
    }
    return $best
  } finally { $stream.Dispose() }
}

function Use-Media($m) {
  [void][Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
  if (-not $script:mm) { $script:mm = Await ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]) }
  $s = $script:mm.GetCurrentSession(); if (-not $s) { throw 'Nothing is playing' }
  switch ($m.do) {
    'toggle' { Await ($s.TryTogglePlayPauseAsync()) ([bool]) } 'next' { Await ($s.TrySkipNextAsync()) ([bool]) } 'prev' { Await ($s.TrySkipPreviousAsync()) ([bool]) }
    'seek' { Await ($s.TryChangePlaybackPositionAsync([int64]([double]$m.to * 1e7))) ([bool]) } }
}
# What was put in the Recycle Bin lately. Names are compared in the bin itself, so the language of Windows does not matter.
function Get-Binned($max) {
  $bin = (New-Object -ComObject Shell.Application).Namespace(10); $o = @()
  foreach ($i in $bin.Items()) { $d = $i.ExtendedProperty('System.Recycle.DateDeleted'); $from = $i.ExtendedProperty('System.Recycle.DeletedFrom'); if ($d) { $o += @{ id = $i.Path; name = $i.Name; from = $from; at = ([DateTimeOffset]([DateTime]::SpecifyKind($d, 'Utc'))).ToUnixTimeMilliseconds(); folder = $i.IsFolder } } }
  return @($o | Sort-Object { -$_.at } | Select-Object -First $max)
}
function Restore-Binned($id) {
  $bin = (New-Object -ComObject Shell.Application).Namespace(10)
  foreach ($i in $bin.Items()) { if ($i.Path -eq $id) {
      $from = $i.ExtendedProperty('System.Recycle.DeletedFrom'); $leaf = $i.Name; $ext = [IO.Path]::GetExtension($i.Path); if ($ext -and -not $leaf.EndsWith($ext, 'OrdinalIgnoreCase')) { $leaf += $ext }
      $to = Join-Path $from $leaf; if (Test-Path -LiteralPath $to) { throw 'EXISTS' }; if (-not (Test-Path -LiteralPath $from)) { [void](New-Item -ItemType Directory -Force -Path $from) }
      # The bin keeps each item as $R (the content) and $I (where it came from).
      Move-Item -LiteralPath $i.Path -Destination $to; $info = Join-Path (Split-Path $id) ('$I' + (Split-Path $id -Leaf).Substring(2)); if (Test-Path -LiteralPath $info) { Remove-Item -LiteralPath $info -Force }
      return $to } }
  throw 'GONE'
}
# Outlook, only if it is already open: starting it would be slow and could ask questions.
function Get-Outlook($days) {
  try { $ol = [Runtime.InteropServices.Marshal]::GetActiveObject('Outlook.Application') } catch { throw 'CLOSED' }
  $f = $ol.GetNamespace('MAPI').GetDefaultFolder(9).Items; $f.Sort('[Start]'); $f.IncludeRecurrences = $true; $o = @(); $t0 = Get-Date; $t1 = $t0.AddDays($days)
  $c = [Globalization.CultureInfo]::CurrentCulture; $q = "[End] > '$($t0.ToString('g', $c))' AND [Start] < '$($t1.ToString('g', $c))'"
  $r = $f.Restrict($q); $n = 0; $e = $r.GetFirst(); while ($e -and $n -lt 60) { $n++; $bd = "$($e.Body)"; $o += @{ id = "$($e.EntryID)$($e.Start.Ticks)"; title = $e.Subject; start = ([DateTimeOffset]$e.Start).ToUnixTimeMilliseconds(); end = ([DateTimeOffset]$e.End).ToUnixTimeMilliseconds(); allDay = $e.AllDayEvent; where = "$($e.Location)"; body = $bd.Substring(0, [math]::Min(4000, $bd.Length)) }; $e = $r.GetNext() }
  return @($o)
}

Add-Type -ReferencedAssemblies System.Drawing @'
using System; using System.Drawing; using System.Drawing.Drawing2D; using System.Drawing.Imaging; using System.Runtime.InteropServices;
/// What lies right behind the small island, as 24 by 4 dots. Stretched out again it is a soft blur, so the island looks like frosted glass for almost no work. Mote's own window is left out of it by Windows.
public static class Peep { public static string Get(int x,int y,int w,int h){ using(var a=new Bitmap(w,h,PixelFormat.Format24bppRgb)) using(var b=new Bitmap(24,4,PixelFormat.Format24bppRgb)){ using(var g=Graphics.FromImage(a)) g.CopyFromScreen(x,y,0,0,new Size(w,h)); using(var g=Graphics.FromImage(b)){ g.InterpolationMode=InterpolationMode.HighQualityBilinear; g.PixelOffsetMode=PixelOffsetMode.HighQuality; g.DrawImage(a,new Rectangle(0,0,24,4)); }
  var k=b.LockBits(new Rectangle(0,0,24,4),ImageLockMode.ReadOnly,PixelFormat.Format24bppRgb); var o=new byte[288]; for(int r=0;r<4;r++) Marshal.Copy(new IntPtr(k.Scan0.ToInt64()+r*k.Stride),o,r*72,72); b.UnlockBits(k); return Convert.ToBase64String(o); } } }
'@
while ($null -ne ($line = [Console]::In.ReadLine())) {
  if (-not $line.Trim()) { continue }
  $m = $line | ConvertFrom-Json
  try {
    $v = switch ($m.cmd) {
      'ping'  { 'pong' }
      'ctx'   { Get-Context $m.hwnd }
      'ocr'   { @{ text = (Get-Ocr $m.path) } }
      'clipfiles' { @{ list = @(Get-Clipboard -Format FileDropList | ForEach-Object { $_.FullName }) } }
      'copyfiles' { Set-Clipboard -LiteralPath @($m.files); 'ok' }
      'paste' { [void][W]::SetForegroundWindow([IntPtr][int64]$m.hwnd); Start-Sleep -Milliseconds 120
                if ([W]::GetForegroundWindow().ToInt64() -ne [int64]$m.hwnd) { throw 'Could not switch back to that window' }
                [System.Windows.Forms.SendKeys]::SendWait('^v'); 'ok' }
      'apps'  { @{ list = @(Get-StartApps | ForEach-Object { @{ name = $_.Name; id = $_.AppID } }) } }
      'appicon' { @{ png = [Ico]::Get($m.key, 96) } }
      'peep' { @{ dots = [Peep]::Get([int]$m.x, [int]$m.y, [int]$m.w, [int]$m.h) } }
      'tunes' { & (Join-Path $PSScriptRoot 'play.ps1') -Do "$($m.do)" -Name "$($m.name)" -Loose:([bool]$m.loose) -Skip ([int]$m.skip) -Window ([long]$m.window) }
      'media' { Use-Media $m }
      'vol'   { if ($null -ne $m.to) { [Au]::Set([float]$m.to) }; @{ level = [Au]::Get(); mute = [Au]::Mute() } }
      'outs'  { @{ list = @([Au]::Outs() | ForEach-Object { @{ id = $_[0]; name = $_[1]; on = [bool]$_[2] } }) } }
      'useout' { [Au]::Use($m.key); 'ok' }
      'binned' { @{ list = @(Get-Binned $m.max) } }
      'unbin' { @{ path = (Restore-Binned $m.key) } }
      'outlook' { @{ list = @(Get-Outlook $m.days) } }
      default { throw "Unknown command $($m.cmd)" }
    }
    $o = @{ id = $m.id; ok = $true; value = $v }
  } catch { $o = @{ id = $m.id; ok = $false; error = $_.Exception.Message } }
  [Console]::Out.WriteLine(($o | ConvertTo-Json -Compress -Depth 5)); [Console]::Out.Flush()
}

# Long-lived watcher. Writes one JSON line when something changes: a copy, the song, a closed app, what covers the top of the screen, a file drag, an alert.
# -Alerts: off, or on. When off, notifications are never read.
param([int]$OwnPid = 0, [string]$Alerts = 'off')
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
Add-Type -AssemblyName System.Runtime.WindowsRuntime
Add-Type @'
using System; using System.IO; using Microsoft.Win32; using Microsoft.Win32.SafeHandles; using System.Text; using System.Collections.Generic; using System.Runtime.InteropServices; using System.Threading; using System.Diagnostics;
public static class V {
  public struct R { public int L,T,Rt,B; } public struct P { public int X,Y; }
  [StructLayout(LayoutKind.Sequential)] struct MI { public int Size; public R Mon; public R Work; public uint F; }
  [StructLayout(LayoutKind.Sequential)] struct GTI { public int Size; public int Flags; public IntPtr a,b,c,d,e,f; public R r; }
  [DllImport("user32.dll")] public static extern uint GetClipboardSequenceNumber();
  [DllImport("user32.dll")] static extern bool IsClipboardFormatAvailable(uint f);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern uint RegisterClipboardFormat(string s);
  [DllImport("user32.dll")] static extern bool OpenClipboard(IntPtr h);
  [DllImport("user32.dll")] static extern bool CloseClipboard();
  [DllImport("user32.dll")] static extern IntPtr GetClipboardData(uint f);
  [DllImport("kernel32.dll")] static extern IntPtr GlobalLock(IntPtr h);
  [DllImport("kernel32.dll")] static extern bool GlobalUnlock(IntPtr h);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out R r);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsZoomed(IntPtr h);
  [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h, int i);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint p);
  [DllImport("user32.dll")] static extern IntPtr MonitorFromPoint(P p, uint f);
  [DllImport("user32.dll")] static extern bool GetMonitorInfo(IntPtr m, ref MI i);
  [DllImport("user32.dll")] static extern bool GetCursorPos(out P p);
  [StructLayout(LayoutKind.Sequential)] struct CI { public int Size; public int Flags; public IntPtr C; public P At; }
  [DllImport("user32.dll")] static extern bool GetCursorInfo(ref CI i);
  [DllImport("user32.dll")] static extern bool GetClipCursor(out R r);
  [DllImport("user32.dll")] static extern int GetSystemMetrics(int i);
  [DllImport("user32.dll")] static extern short GetAsyncKeyState(int k);
  [DllImport("user32.dll")] static extern bool GetGUIThreadInfo(uint t, ref GTI g);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern IntPtr FindWindowEx(IntPtr p, IntPtr a, string c, string w);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out int v, int s);
  [DllImport("shell32.dll")] static extern int SHQueryUserNotificationState(out int s);
  [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(uint a, bool i, uint p);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
  [DllImport("kernel32.dll", CharSet=CharSet.Unicode)] static extern bool QueryFullProcessImageName(IntPtr h, uint f, StringBuilder s, ref uint n);
  [DllImport("kernel32.dll", CharSet=CharSet.Unicode)] static extern int GetApplicationUserModelId(IntPtr h, ref uint n, StringBuilder s);
  delegate bool Each(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(Each f, IntPtr l);
  static readonly object gate = new object();
  public static void Say(string s){ lock(gate){ Console.Out.WriteLine(s); Console.Out.Flush(); } }
  static uint F(string s){ return RegisterClipboardFormat(s); }
  // Password managers mark what they copy. Anything marked is never read.
  public static bool Secret(){
    if(IsClipboardFormatAvailable(F("ExcludeClipboardContentFromMonitorProcessing")) || IsClipboardFormatAvailable(F("Clipboard Viewer Ignore"))) return true;
    uint f=F("CanIncludeInClipboardHistory"); if(!IsClipboardFormatAvailable(f)) return false;
    for(int i=0;i<5;i++){ if(OpenClipboard(IntPtr.Zero)){ try { IntPtr h=GetClipboardData(f); if(h==IntPtr.Zero) return true; IntPtr p=GlobalLock(h); if(p==IntPtr.Zero) return true; int v=Marshal.ReadInt32(p); GlobalUnlock(h); return v==0; } finally { CloseClipboard(); } } Thread.Sleep(20); }
    return true; }
  static string Cls(IntPtr h){ var s=new StringBuilder(80); GetClassName(h,s,80); return s.ToString(); }
  static string Title(IntPtr h){ var s=new StringBuilder(300); GetWindowText(h,s,300); return s.ToString(); }
  static bool Seen(IntPtr h){ if(!IsWindowVisible(h)||IsIconic(h)) return false; int c=0; DwmGetWindowAttribute(h,14,out c,4); return c==0; }
  static bool Desk(string c){ return c=="Progman"||c=="WorkerW"||c=="Shell_TrayWnd"||c=="Shell_SecondaryTrayWnd"||c=="Windows.UI.Core.CoreWindow"||c=="XamlExplorerHostIslandWindow"; }
  static string face=""; static uint faceOf=0;
  /// The name of the app in front, for the bar beside the island. Never the title of its window, which can hold private things.
  public static string Front(uint own){ IntPtr f=GetForegroundWindow(); if(f==IntPtr.Zero) return face; uint p; GetWindowThreadProcessId(f,out p); if(p==own||p==faceOf) return face; string c=Cls(f); if(Desk(c)){ faceOf=0; return face=""; }
    if(c=="ApplicationFrameWindow"){ faceOf=0; return face=Title(f); } IntPtr ph=OpenProcess(0x1000,false,p); if(ph==IntPtr.Zero) return face; try { var s=new StringBuilder(1024); uint n=1024; if(!QueryFullProcessImageName(ph,0,s,ref n)) return face; string d=""; try { d=FileVersionInfo.GetVersionInfo(s.ToString()).FileDescription; } catch {} if(string.IsNullOrWhiteSpace(d)) d=System.IO.Path.GetFileNameWithoutExtension(s.ToString()); faceOf=p; return face=d.Trim(); } finally { CloseHandle(ph); } }
  // Full screen means the window gave up its frame to cover everything, as games and films do. A normal window that somebody stretched or maximised to the size of the screen still has its title bar or its edges to pull, however big it is. Store apps keep their frame in full screen, so for those the size decides.
  public static bool Full(int style, bool zoomed, string cls, R r, R m){ if(r.L>m.L||r.T>m.T||r.Rt<m.Rt||r.B<m.B) return false; if(cls=="ApplicationFrameWindow") return !zoomed; return (style&0xC00000)!=0xC00000 && (style&0x40000)==0; }
  static bool Whole(R r, R m){ return r.L<=m.L&&r.T<=m.T&&r.Rt>=m.Rt&&r.B>=m.B; }
  // A game takes the mouse for itself: it hides the pointer, or fences it in. Then the pointer is not somebody reaching for Mote. A pointer that is hidden for a blink, while typing for instance, does not count.
  // Hidden alone says little: Windows also hides the pointer while somebody types. Only a pointer that is locked in makes a normal window a game.
  public static bool Held, Locked; static int hid; static IntPtr game=IntPtr.Zero;
  static void Mouse(){ var i=new CI(); i.Size=Marshal.SizeOf(typeof(CI)); hid=GetCursorInfo(ref i)&&i.Flags==0?hid+1:0; R c; int x=GetSystemMetrics(76), y=GetSystemMetrics(77); bool fenced=GetClipCursor(out c)&&Fenced(c,x,y,x+GetSystemMetrics(78),y+GetSystemMetrics(79)); Held=(hid>=3||fenced)&&GetAsyncKeyState(1)==0||Held&&(hid>0||fenced); Locked=fenced&&(GetAsyncKeyState(1)==0||Locked); }
  public static bool Game(int style, bool zoomed, string cls, R r, R m, bool locked){ return Full(style,zoomed,cls,r,m) || (locked && Whole(r,m)); }
  public static bool Fenced(R c,int l,int t,int r,int b){ return c.L>l+2||c.T>t+2||c.Rt<r-2||c.B<b-2; }
  // 0: the top middle of the main screen is free, 1: a window is there, 2: a full-screen app is in front.
  // Grip: that window is not maximised, so its resize handle lies along the very top of the screen.
  public static bool Grip;
  public static int Cover(uint own){ Grip=false;
    P o; o.X=0;o.Y=0; var m=new MI(); m.Size=Marshal.SizeOf(typeof(MI)); GetMonitorInfo(MonitorFromPoint(o,1),ref m); int mid=(m.Mon.L+m.Mon.Rt)/2, st=0;
    Mouse(); SHQueryUserNotificationState(out st); if(st==3||st==4) return 2;
    IntPtr f=GetForegroundWindow(); R r; if(f!=IntPtr.Zero && GetWindowRect(f,out r) && !Desk(Cls(f))){ uint p; GetWindowThreadProcessId(f,out p); if(p==own) Held=Locked=false; else if(Game(GetWindowLong(f,-16),IsZoomed(f),Cls(f),r,m.Mon,Locked)){ game=f; return 2; } }
    // Something small can take the front for a moment while the game still fills the screen: a message, the volume, a launcher. The game is then still the first window under the top edge.
    int res=0; EnumWindows((h,l)=>{ if(!Seen(h)) return true; uint p; GetWindowThreadProcessId(h,out p); if(p==own) return true; if((GetWindowLong(h,-20)&0x20)!=0) return true; if(Title(h).Length==0) return true; string c=Cls(h); if(Desk(c)) return true;
      R q; GetWindowRect(h,out q); if(h==game && Game(GetWindowLong(h,-16),IsZoomed(h),c,q,m.Mon,Locked)){ res=2; return false; } if(q.T<m.Mon.T+34 && q.B>m.Mon.T+8 && q.L<mid+110 && q.Rt>mid-110){ res=1; Grip=!IsZoomed(h)&&(GetWindowLong(h,-16)&0x40000)!=0&&q.T>=m.Mon.T-10&&q.T<=m.Mon.T+4; return false; } return true; },IntPtr.Zero); return res; }
  // Headphones and speakers that are connected right now, over Bluetooth or USB: name -> what it is. Windows keeps the list itself. A phone that plays through the computer, and the socket in a game controller, are no headphones.
  public static Dictionary<string,int> Ears(){ var d=new Dictionary<string,int>(); using(var all=Registry.LocalMachine.OpenSubKey(@"SOFTWARE\Microsoft\Windows\CurrentVersion\MMDevices\Audio\Render")){ if(all==null) return d; foreach(var g in all.GetSubKeyNames()) using(var k=all.OpenSubKey(g)){ object st=k==null?null:k.GetValue("DeviceState"); if(!(st is int)||(int)st!=1) continue; using(var p=k.OpenSubKey("Properties")){ if(p==null) continue;
      string by=p.GetValue("{a45c254e-df1c-4efd-8020-67d146a850e0},24") as string, name=p.GetValue("{b3f8fa53-0004-438e-9003-51a46e139bfc},6") as string; object f=p.GetValue("{1da5d803-d492-4edd-8c23-e0c0ffee7f0e},0"); int form=f is int?(int)f:-1; if(by==null||name==null) continue; if(Ear(by,form,name)) { name=Bare(name); if(!d.ContainsKey(name)||form!=1) d[name]=form; } } } } return d; }
  public static bool Ear(string by,int form,string name){ bool head=form==3||form==5; if(by=="BTHENUM"||by=="BTHLEENUM"||by=="BTHLE") return head||form==1; if(by=="BTHHFENUM") return head; return by=="USB"&&head&&name.IndexOf("controller",StringComparison.OrdinalIgnoreCase)<0&&name.IndexOf("dualsense",StringComparison.OrdinalIgnoreCase)<0; }
  public static string Bare(string n){ foreach(var x in new[]{" Hands-Free"," Stereo"}){ int i=n.IndexOf(x,StringComparison.OrdinalIgnoreCase); if(i>0) n=n.Substring(0,i); } return n.Trim(); }
  // A drive counts when it hangs on USB or is a memory card. So a drive from the net or the cloud, that also gets a letter, stays quiet. Nothing on it is read.
  [DllImport("kernel32.dll")] public static extern uint GetLogicalDrives();
  [DllImport("kernel32.dll", CharSet=CharSet.Unicode, SetLastError=true)] static extern SafeFileHandle CreateFile(string n, uint a, uint s, IntPtr x, uint c, uint f, IntPtr t);
  [DllImport("kernel32.dll", SetLastError=true)] static extern bool DeviceIoControl(SafeFileHandle h, uint c, byte[] i, int il, byte[] o, int ol, out int n, IntPtr x);
  public static int Bus(char l){ using(var h=CreateFile(@"\\.\"+l+":",0,3,IntPtr.Zero,3,0,IntPtr.Zero)){ if(h.IsInvalid) return -1; var o=new byte[1024]; int n; return DeviceIoControl(h,0x2D1400,new byte[12],12,o,o.Length,out n,IntPtr.Zero)&&n>=32?BitConverter.ToInt32(o,28):-1; } }
  public static bool Plugged(int bus){ return bus==7||bus==4||bus==12||bus==13; }
  // Every app with a normal window: "exe|id" -> title
  public static Dictionary<string,string> Apps(uint own){ var d=new Dictionary<string,string>(); EnumWindows((h,l)=>{ if(!IsWindowVisible(h)) return true; string t=Title(h); if(t.Length==0) return true; if((GetWindowLong(h,-20)&0x80)!=0) return true; int c=0; DwmGetWindowAttribute(h,14,out c,4); if(c==1||c==4) return true; // hidden by the app itself
      uint p; GetWindowThreadProcessId(h,out p); if(p==own) return true; string cl=Cls(h); if(Desk(cl)||cl=="ApplicationFrameWindow"||cl=="CabinetWClass") return true;
      IntPtr ph=OpenProcess(0x1000,false,p); if(ph==IntPtr.Zero) return true; try { var s=new StringBuilder(1024); uint n=1024; if(!QueryFullProcessImageName(ph,0,s,ref n)) return true; var a=new StringBuilder(256); uint an=256; string id=GetApplicationUserModelId(ph,ref an,a)==0?a.ToString():""; string k=s.ToString()+"|"+id; if(!d.ContainsKey(k)) d[k]=t; } finally { CloseHandle(ph); } return true; },IntPtr.Zero); return d; }
  // Notices something being dragged. Every drag between windows is held by a hidden helper window of this class from start to end. The little picture under the pointer is no proof: Windows hides it over title bars and toolbars. Moving a window does not count.
  static bool Dragging(){ var g=new GTI(); g.Size=Marshal.SizeOf(typeof(GTI)); bool ok=GetGUIThreadInfo(0,ref g); if(ok&&(g.Flags&2)!=0) return false; if(ok&&g.c!=IntPtr.Zero&&Cls(g.c)=="CLIPBRDWNDCLASS") return true; for(IntPtr w=IntPtr.Zero;(w=FindWindowEx(IntPtr.Zero,w,"SysDragImage",null))!=IntPtr.Zero;) if(IsWindowVisible(w)) return true; return false; }
  // Says 1 when it is carried into the upper part of the screen, 2 when it is close to the island, 0 when it is let go.
  public static void WatchDrag(){ var t=new Thread(()=>{ int said=0; bool was=false; while(true){ Thread.Sleep(45); try {
      bool down=GetAsyncKeyState(1)!=0; if(down&&!was){ P z; GetCursorPos(out z); var y=new MI(); y.Size=Marshal.SizeOf(typeof(MI)); GetMonitorInfo(MonitorFromPoint(z,2),ref y); if(z.Y<y.Mon.T+6&&Math.Abs(z.X-(y.Mon.L+y.Mon.Rt)/2)<(y.Mon.Rt-y.Mon.L)/5) Say("{\"t\":\"press\"}"); } was=down; if(!down){ if(said!=0){ said=0; Say("{\"t\":\"drag\",\"on\":0}"); } continue; } if(said==2) continue;
      P c; GetCursorPos(out c); var m=new MI(); m.Size=Marshal.SizeOf(typeof(MI)); GetMonitorInfo(MonitorFromPoint(c,2),ref m); int mid=(m.Mon.L+m.Mon.Rt)/2, wide=m.Mon.Rt-m.Mon.L, tall=m.Mon.B-m.Mon.T; bool near=c.Y<m.Mon.T+170&&Math.Abs(c.X-mid)<wide*3/10, high=c.Y<m.Mon.T+tall*6/10;
      if(!near&&(!high||said==1)) continue; if(!Dragging()) continue; said=near?2:1; Say("{\"t\":\"drag\",\"on\":"+said+"}"); } catch {} } }); t.IsBackground=true; t.Start(); }
}
'@
$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
function Await($op, $type) { $t = $asTask.MakeGenericMethod($type).Invoke($null, @($op)); if (-not $t.Wait(4000)) { throw 'slow' }; $t.Result }
[void][Windows.Storage.Streams.IInputStream, Windows.Storage.Streams, ContentType = WindowsRuntime]
[void][Windows.Storage.Streams.IRandomAccessStreamWithContentType, Windows.Storage.Streams, ContentType = WindowsRuntime]
$asStream = [System.IO.WindowsRuntimeStreamExtensions].GetMethod('AsStreamForRead', [type[]]@([Windows.Storage.Streams.IInputStream]))
function Say($o) { [V]::Say(($o | ConvertTo-Json -Compress -Depth 5)) }

[void][Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
$props = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties]
$mm = $null; try { $mm = Await ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]) } catch {}
$lastSong = ''; $lastKey = ''
function Get-Song {
  $s = $null; if ($mm) { $s = $mm.GetCurrentSession() }
  if (-not $s) { if ($script:lastKey -ne 'none') { $script:lastKey = 'none'; $script:lastSong = ''; Say @{ t = 'media'; on = $false } }; return }
  $i = $s.GetPlaybackInfo(); $tl = $s.GetTimelineProperties(); $p = Await ($s.TryGetMediaPropertiesAsync()) $props
  if (-not $p.Title) { return }
  $song = "$($s.SourceAppUserModelId)|$($p.Title)|$($p.Artist)|$($p.AlbumTitle)"; $playing = "$($i.PlaybackStatus)" -eq 'Playing'
  $pos = $tl.Position.TotalSeconds; $dur = $tl.EndTime.TotalSeconds - $tl.StartTime.TotalSeconds; $at = $tl.LastUpdatedTime.ToUnixTimeMilliseconds(); $c = $i.Controls
  $key = "$song|$playing|$([math]::Round($pos))|$([math]::Round($dur))|$($null -ne $p.Thumbnail)"
  if ($key -eq $script:lastKey) { return }
  $o = @{ t = 'media'; on = $true; song = $song; title = $p.Title; artist = $p.Artist; album = $p.AlbumTitle; app = $s.SourceAppUserModelId; playing = $playing; pos = $pos; dur = $dur; at = $at; next = $c.IsNextEnabled; prev = $c.IsPreviousEnabled; seek = $c.IsPlaybackPositionEnabled }
  if ($p.Thumbnail -and ($song -ne $script:lastSong)) {
    try { $st = Await ($p.Thumbnail.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType]); $n = $asStream.Invoke($null, @($st)); $ms = New-Object IO.MemoryStream; $n.CopyTo($ms); if ($ms.Length -lt 4MB) { $o.art = [Convert]::ToBase64String($ms.ToArray()) }; $n.Dispose(); $script:lastSong = $song } catch {}
  } elseif (-not $p.Thumbnail) { $script:lastSong = '' }
  $script:lastKey = $key; Say $o
}

$seen = $null
function Get-Alerts {
  $list = Await ($nl.GetNotificationsAsync([Windows.UI.Notifications.NotificationKinds]::Toast)) ([System.Collections.Generic.IReadOnlyList[Windows.UI.Notifications.UserNotification]])
  $ids = @{}
  foreach ($u in $list) {
    $ids[$u.Id] = 1; if ($null -eq $script:seen -or $script:seen.ContainsKey($u.Id)) { continue }
    try { $b = $u.Notification.Visual.GetBinding('ToastGeneric'); $x = @($b.GetTextElements() | ForEach-Object { $_.Text }); if ($x.Count) { Say @{ t = 'alert'; id = $u.Id; app = $u.AppInfo.DisplayInfo.DisplayName; aumid = $u.AppInfo.AppUserModelId; text = $x } } } catch {}
  }
  $script:seen = $ids
}
$nl = $null
if ($Alerts -eq 'on') {
  try {
    [void][Windows.UI.Notifications.Management.UserNotificationListener, Windows.UI.Notifications, ContentType = WindowsRuntime]
    [void][Windows.UI.Notifications.UserNotification, Windows.UI.Notifications, ContentType = WindowsRuntime]
    $nl = [Windows.UI.Notifications.Management.UserNotificationListener]::Current; $a = "$($nl.GetAccessStatus())"
    $set = (Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\PushNotifications' -ErrorAction SilentlyContinue).ToastEnabled
    Say @{ t = 'alerts'; access = $a; muted = ($set -eq 0) }; if ($a -ne 'Allowed') { $nl = $null }
  } catch { Say @{ t = 'alerts'; access = 'Unavailable' } }
}

# Which app is using the microphone, and which one the camera. Windows keeps this list itself, for Settings, Privacy. Nothing is ever listened to or looked at.
$holds = @{}; foreach ($w in @('mic', 'microphone'), @('cam', 'webcam')) { $k = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey("Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\$($w[1])"); if ($k) { $holds[$w[0]] = @{ key = $k; said = '' } } }
$ownExe = ''; try { $ownExe = (Get-Process -Id $OwnPid).Path } catch {}
function Get-Holder($what) {
  $h = $holds[$what]; if (-not $h) { return }; $root = $h.key; $best = $null
  foreach ($p in '', 'NonPackaged') {
    $k = if ($p) { $root.OpenSubKey($p) } else { $root }; if (-not $k) { continue }
    foreach ($name in $k.GetSubKeyNames()) {
      if ($name -eq 'NonPackaged') { continue }; $s = $k.OpenSubKey($name); if (-not $s) { continue }; $a = $s.GetValue('LastUsedTimeStart'); $z = $s.GetValue('LastUsedTimeStop'); $s.Close()
      if ($null -eq $z -or $z -ne 0 -or -not $a) { continue }; $exe = if ($p) { $name -replace '#', '\' } else { '' }; if ($exe -and $exe -eq $ownExe) { continue }
      # An app that crashed stays on the list for ever, so it also has to be running.
      if ($exe) { if (-not @(Get-Process -Name ([IO.Path]::GetFileNameWithoutExtension($exe)) -ErrorAction SilentlyContinue).Count) { continue } } else { $fam = ($name -split '_')[0]; if (-not @(Get-Process | Where-Object { $_.Path -like "*\WindowsApps\$($fam)_*" }).Count) { continue } }
      if (-not $best -or $a -gt $best.a) { $best = @{ a = $a; exe = $exe; name = $name } }
    }
  }
  $key = if ($best) { "$($best.name)|$($best.a)" } else { '' }; if ($key -eq $h.said) { return }; $h.said = $key
  if (-not $best) { Say @{ t = $what; app = $null }; return }
  $nm = ''; if ($best.exe) { try { $nm = [Diagnostics.FileVersionInfo]::GetVersionInfo($best.exe).FileDescription } catch {}; if (-not $nm) { $nm = [IO.Path]::GetFileNameWithoutExtension($best.exe) } } else { $nm = (($best.name -split '_')[0] -split '\.')[-1] -creplace '(?<=[a-z])(?=[A-Z])', ' ' }
  Say @{ t = $what; app = $nm; exe = $best.exe; fam = $(if ($best.exe) { '' } else { $best.name }); since = [DateTimeOffset]::FromFileTime($best.a).ToUnixTimeMilliseconds() }
}

$ears = $null
function Get-Ears { $now = [V]::Ears(); if ($null -ne $script:ears) { foreach ($k in $now.Keys) { if (-not $script:ears.ContainsKey($k)) { Say @{ t = 'ears'; name = $k; speaker = ($now[$k] -eq 1) } } } }; $script:ears = $now }
# A stick needs a moment before it can be read, so a new letter is looked at a few times. One that stays locked says nothing.
$letters = [V]::GetLogicalDrives(); $fresh = @{}
function Get-Drives {
  $now = [V]::GetLogicalDrives(); for ($i = 2; $i -lt 26; $i++) { $b = [uint32]1 -shl $i; $l = [string][char](65 + $i); if (($now -band $b) -and -not ($script:letters -band $b)) { $script:fresh[$l] = 0 } elseif (-not ($now -band $b)) { $script:fresh.Remove($l) } }; $script:letters = $now
  foreach ($l in @($script:fresh.Keys)) {
    $d = New-Object IO.DriveInfo $l; if (-not $d.IsReady) { if (++$script:fresh[$l] -ge 12) { $script:fresh.Remove($l) }; continue }; $script:fresh.Remove($l)
    if ([V]::Plugged([V]::Bus($l[0]))) { Say @{ t = 'drive'; path = "$($l):\"; name = $d.VolumeLabel; free = $d.AvailableFreeSpace; size = $d.TotalSize } }
  }
}
[V]::WatchDrag(); $front = $null
$clip = [V]::GetClipboardSequenceNumber(); $cover = -1; $free = 0; $held = $false; $apps = $null; $gone = @{}; $n = 0
Say @{ t = 'ready' }
while ($true) {
  Start-Sleep -Milliseconds 350; $n++
  if ($n % 8 -eq 0 -and $OwnPid -and -not (Get-Process -Id $OwnPid -ErrorAction SilentlyContinue)) { exit }
  try { $c = [V]::GetClipboardSequenceNumber(); if ($c -ne $clip) { $clip = $c; Start-Sleep -Milliseconds 60; Say @{ t = 'clip'; secret = [V]::Secret() } } } catch {}
  # Getting out of the way is immediate. Coming back waits for a second look, because games change windows while they load.
  try { $k = [V]::Cover([uint32]$OwnPid); $g = [V]::Grip; $h = [V]::Held; if ($k -eq 2) { $free = 0 } elseif ($cover -eq 2 -and ++$free -lt 3) { $k = 2; $g = $grip }
    if ($k -ne $cover -or $g -ne $grip -or $h -ne $held) { $cover = $k; $grip = $g; $held = $h; Say @{ t = 'cover'; level = $k; grip = $g; held = $h } } } catch {}
  try { $w = [V]::Front([uint32]$OwnPid); if ($w -ne $front) { $front = $w; Say @{ t = 'front'; app = $w } } } catch {}
  if ($cover -ne 2 -or $n % 3 -eq 0) { try { Get-Song } catch {} }   # quickly, so a pause made elsewhere shows at once; slower while a game is on
  if ($nl -and $n % 5 -eq 0) { try { Get-Alerts } catch {} }
  if ($n % 9 -eq 0) { try { Get-Holder 'mic' } catch {} } elseif ($n % 9 -eq 4) { try { Get-Holder 'cam' } catch {} }
  if ($n % 6 -eq 1) { try { Get-Ears } catch {} } elseif ($n % 6 -eq 4) { try { Get-Drives } catch {} }
  if ($n % 4 -eq 0) {
    try {
      $now = [V]::Apps([uint32]$OwnPid)
      if ($apps) { foreach ($k in $apps.Keys) { if (-not $now.ContainsKey($k) -and -not $gone.ContainsKey($k)) { $gone[$k] = @{ n = 0; title = $apps[$k] } } } }
      # Wait one more look before calling it closed: a splash screen going away is not a closed app.
      foreach ($k in @($gone.Keys)) { if ($now.ContainsKey($k)) { $gone.Remove($k) } elseif (++$gone[$k].n -ge 2) { $exe, $id = $k -split '\|', 2; $nm = ''; try { $nm = [Diagnostics.FileVersionInfo]::GetVersionInfo($exe).FileDescription } catch {}; if (-not $nm) { $nm = [IO.Path]::GetFileNameWithoutExtension($exe) }; Say @{ t = 'closed'; exe = $exe; id = $id; name = $nm; title = $gone[$k].title }; $gone.Remove($k) } }
      $apps = $now
    } catch {}
  }
}

# Keeps a strip at the top of the main screen free, the way a Mac's menu bar does: maximised windows begin just below it, so the island never covers their tabs.
# It is the same thing the taskbar does, asked for through Windows' own door. When Mote closes, for whatever reason, the strip is given back.
param([int]$Height = 32, [int]$OwnPid = 0)
$ErrorActionPreference = 'Stop'
Add-Type -ReferencedAssemblies System.Windows.Forms -TypeDefinition @'
using System; using System.Diagnostics; using System.Runtime.InteropServices; using System.Windows.Forms;
public class Room : NativeWindow {
  [StructLayout(LayoutKind.Sequential)] struct R { public int L,T,Rt,B; }
  [StructLayout(LayoutKind.Sequential)] struct ABD { public int Size; public IntPtr H; public uint Msg; public uint Edge; public R Rc; public IntPtr P; }
  [DllImport("shell32.dll")] static extern UIntPtr SHAppBarMessage(uint m, ref ABD d);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern uint RegisterWindowMessage(string s);
  [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr v);
  [DllImport("user32.dll")] static extern uint GetDpiForSystem();
  [DllImport("user32.dll")] static extern int GetSystemMetrics(int i);
  uint msg, born; bool on; int want; Timer t; Process owner;
  ABD D(){ var d=new ABD(); d.Size=Marshal.SizeOf(typeof(ABD)); d.H=Handle; d.Msg=msg; d.Edge=1; return d; }
  void Put(){ var d=D(); int h=(int)Math.Round(want*GetDpiForSystem()/96.0,MidpointRounding.AwayFromZero); d.Rc.L=0; d.Rc.T=0; d.Rc.Rt=GetSystemMetrics(0); d.Rc.B=h; SHAppBarMessage(2,ref d); d.Rc.B=d.Rc.T+h; SHAppBarMessage(3,ref d); Console.Out.WriteLine("strip "+d.Rc.T+" to "+d.Rc.B); Console.Out.Flush(); }
  public Room(int h, int pid){ want=h; CreateHandle(new CreateParams{ Caption="Mote room", Style=unchecked((int)0x80000000), ExStyle=0x80|0x08000000 }); msg=RegisterWindowMessage("MoteRoom"); born=RegisterWindowMessage("TaskbarCreated"); var d=D(); SHAppBarMessage(0,ref d); on=true; Put();
    try { if(pid!=0) owner=Process.GetProcessById(pid); } catch { End(); return; }
    t=new Timer{ Interval=700 }; t.Tick+=(s,e)=>{ if(owner!=null && owner.HasExited) End(); }; t.Start();
    var r=new System.Threading.Thread(()=>{ try { while(Console.In.ReadLine()!=null){} } catch {} Quit=true; }); r.IsBackground=true; r.Start(); var q=new Timer{ Interval=150 }; q.Tick+=(s,e)=>{ if(Quit) End(); }; q.Start(); }
  static volatile bool Quit;
  void End(){ if(on){ on=false; var d=D(); SHAppBarMessage(1,ref d); } Application.ExitThread(); }
  void Again(int ms){ var a=new Timer{ Interval=ms }; a.Tick+=(s,e)=>{ a.Stop(); if(on){ var d=D(); SHAppBarMessage(0,ref d); Put(); } }; a.Start(); }
  protected override void WndProc(ref Message m){ if(on && m.Msg==(int)born){ Again(300); Again(2500); } if(on && m.Msg==(int)msg && m.WParam.ToInt32()==1) Put(); else if(on && (m.Msg==0x7E||m.Msg==0x2E0)) Put(); base.WndProc(ref m); }
  public static void Go(int h,int pid){ SetProcessDpiAwarenessContext(new IntPtr(-4)); var r=new Room(h,pid); if(r.on) Application.Run(); r.End(); }
}
'@
[Room]::Go($Height, $OwnPid)

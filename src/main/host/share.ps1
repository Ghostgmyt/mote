# Opens the real Windows share panel for some files: Nearby Sharing, Phone Link, mail and any app that accepts files.
param([Parameter(Mandatory = $true)][string]$List)
$ErrorActionPreference = 'Stop'
$files = @(Get-Content -LiteralPath $List -Encoding UTF8 | Where-Object { $_ }); Remove-Item -LiteralPath $List -Force
$fw = [Runtime.InteropServices.RuntimeEnvironment]::GetRuntimeDirectory(); $wm = "$env:windir\System32\WinMetadata"
$refs = @('System.dll', 'System.Core.dll', 'System.Windows.Forms.dll', 'System.Drawing.dll', "$fw\System.Runtime.WindowsRuntime.dll", "$fw\System.Runtime.dll", "$fw\System.Runtime.InteropServices.WindowsRuntime.dll", "$fw\System.Threading.Tasks.dll", "$wm\Windows.ApplicationModel.winmd", "$wm\Windows.Foundation.winmd", "$wm\Windows.Storage.winmd")
$code = @'
using System; using System.Collections.Generic; using System.Runtime.InteropServices; using System.Runtime.InteropServices.WindowsRuntime; using System.Windows.Forms; using Windows.ApplicationModel.DataTransfer; using Windows.Storage;
[ComImport, Guid("3A3DCD6C-3EAB-43DC-BCDE-45671CE800C8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] public interface IShare { IntPtr GetForWindow(IntPtr h, ref Guid id); void ShowShareUIForWindow(IntPtr h); }
public class Sheet : Form {
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
  readonly string[] files; int calm; bool asked;
  public Sheet(string[] f) { files = f; FormBorderStyle = FormBorderStyle.None; ShowInTaskbar = false; Opacity = 0.01; StartPosition = FormStartPosition.Manual; var s = Screen.PrimaryScreen.Bounds; SetBounds(s.X + s.Width / 2 - 260, s.Y + 60, 520, 40); TopMost = true; }
  protected override void OnShown(EventArgs e) { base.OnShown(e); try {
      var items = new List<IStorageItem>(); foreach (var f in files) { var op = StorageFile.GetFileFromPathAsync(f); while (op.Status == Windows.Foundation.AsyncStatus.Started) { System.Threading.Thread.Sleep(5); Application.DoEvents(); } items.Add(op.GetResults()); } SetForegroundWindow(Handle);
      var it = (IShare)WindowsRuntimeMarshal.GetActivationFactory(typeof(DataTransferManager)); var id = new Guid("A5CAEE9B-8708-49D1-8D36-67D25A8DA00C"); var p = it.GetForWindow(Handle, ref id); var m = (DataTransferManager)Marshal.GetObjectForIUnknown(p); Marshal.Release(p);
      m.DataRequested += (a, b) => { asked = true; b.Request.Data.Properties.Title = items.Count > 1 ? items.Count + " files" : items[0].Name; b.Request.Data.SetStorageItems(items); };
      it.ShowShareUIForWindow(Handle); Console.WriteLine("SHOWN"); var t = new Timer { Interval = 1000 }; int n = 0; t.Tick += (a, b) => { n++; if (asked && n == 2) Console.WriteLine("ASKED"); if (ContainsFocus || n < 3) calm = asked ? calm + 1 : 0; else calm = 0; if (calm > 20 || n > 900) Close(); }; t.Start();
    } catch (Exception x) { Console.WriteLine("ERR " + x.Message); Close(); } }
}
'@
$o = New-Object System.CodeDom.Compiler.CompilerParameters; $o.GenerateInMemory = $true; $o.ReferencedAssemblies.AddRange([string[]]$refs)
$r = (New-Object Microsoft.CSharp.CSharpCodeProvider).CompileAssemblyFromSource($o, $code); if ($r.Errors.HasErrors) { "ERR " + ($r.Errors | Where-Object { -not $_.IsWarning } | Select-Object -First 3 | ForEach-Object { "$($_.Line): $($_.ErrorText)" }) -join ' | '; exit 1 }
Add-Type -AssemblyName System.Windows.Forms; $Sheet = $r.CompiledAssembly.GetType('Sheet')
[System.Windows.Forms.Application]::Run([Activator]::CreateInstance($Sheet, [object[]](, [string[]]$files)))

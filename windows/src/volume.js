// Windows' own volume, for the alarm: a computer left on mute must still wake the user. Afterwards everything goes back.
const { execFile } = require('child_process');

const CS = `
using System; using System.Runtime.InteropServices;
[Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IVol { int a(); int b(); int GetChannelCount(out int n); int c(float v, ref Guid g); int SetScalar(float v, ref Guid g); int d(out float v); int GetScalar(out float v); int e(int c, float v, ref Guid g); int f(int c, float v, ref Guid g); int h(int c, out float v); int i(int c, out float v); int SetMute([MarshalAs(UnmanagedType.Bool)] bool m, ref Guid g); int GetMute([MarshalAs(UnmanagedType.Bool)] out bool m); }
[Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IDev { int Activate(ref Guid id, int ctx, IntPtr p, [MarshalAs(UnmanagedType.IUnknown)] out object o); int OpenPropertyStore(int m, out IntPtr p); int GetId([MarshalAs(UnmanagedType.LPWStr)] out string id); }
[Guid("0BD7A1BE-7A1A-44DB-8397-CC5392387B5E"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IDevs { int GetCount(out int n); int Item(int i, out IDev d); }
[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IEnum { int EnumAudioEndpoints(int flow, int state, out IDevs d); }
[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] public class MMEnum { }
public static class Vol {
  public static string Run(float want, string back) {
    IDevs l; int n; string res = ""; Guid none = Guid.Empty;
    Marshal.ThrowExceptionForHR(((IEnum)(object)new MMEnum()).EnumAudioEndpoints(0, 1, out l)); l.GetCount(out n);
    for (int i = 0; i < n; i++) {
      IDev d; l.Item(i, out d); string id; d.GetId(out id);
      object o; Guid g = typeof(IVol).GUID; if (d.Activate(ref g, 23, IntPtr.Zero, out o) != 0) continue;
      IVol v = (IVol)o; float s; bool m; v.GetScalar(out s); v.GetMute(out m);
      res += id + "|" + s.ToString(System.Globalization.CultureInfo.InvariantCulture) + "|" + (m ? 1 : 0) + ";";
      if (back == "") { v.SetScalar(want, ref none); v.SetMute(false, ref none); }
      else foreach (string p in back.Split(';')) { string[] q = p.Split('|'); if (q.Length == 3 && q[0] == id) { v.SetScalar(float.Parse(q[1], System.Globalization.CultureInfo.InvariantCulture), ref none); v.SetMute(q[2] == "1", ref none); } }
    }
    return "OK " + res;
  }
}`;
const PS = `$ErrorActionPreference='Stop'\nAdd-Type -TypeDefinition @'\n${CS}\n'@\n[Vol]::Run([float]::Parse($env:MC_VOL,[Globalization.CultureInfo]::InvariantCulture),[string]$env:MC_BACK)`;

function run(want, back) {
  if (process.platform !== 'win32') return Promise.resolve('');
  return new Promise(ok => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(PS, 'utf16le').toString('base64')],
    { windowsHide: true, timeout: 30000, env: { ...process.env, MC_VOL: String(want), MC_BACK: back } },
    (e, out, err) => { const m = /OK (.*)/.exec(out || ''); if (!m) console.error('volume', e && e.message.slice(-300), String(err).slice(0, 1500)); ok(m ? m[1].trim() : null); }));
}
/** Unmutes and sets every active speaker to pct (0-100). Resolves to what to give restore(), or null if it failed. */
exports.raise = pct => run(Math.max(0.05, Math.min(1, pct / 100)), '');
exports.restore = back => back ? run(1, back) : Promise.resolve();

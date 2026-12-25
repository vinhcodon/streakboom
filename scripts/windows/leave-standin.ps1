# T3a: the stand-in for "another program" in duo-fadeend.ps1. A small window of the test's own, of the window class StreakboomLeaveStandIn, shown without
# taking the foreground, with no input sent or read. Its handle is written to -HwndFile; then it waits until it is stopped. The test build's
# `boxleave:<hwnd>` gives it the foreground (the box may give the foreground, being in front), so that the box's blur runs as when a person goes to another
# program, while no window of anyone else is touched. The test build refuses any window of another class.
param([Parameter(Mandatory = $true)][string]$HwndFile)
$ErrorActionPreference = "Stop"
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class StandIn {
    delegate IntPtr WndProc(IntPtr h, uint m, IntPtr w, IntPtr l);
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    struct WNDCLASS { public uint style; public WndProc proc; public int cls; public int wnd; public IntPtr inst; public IntPtr icon; public IntPtr cursor; public IntPtr brush; public string menu; public string name; }
    [StructLayout(LayoutKind.Sequential)] struct MSG { public IntPtr h; public uint m; public IntPtr w; public IntPtr l; public uint t; public int x; public int y; }
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern ushort RegisterClassW(ref WNDCLASS c);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr CreateWindowExW(uint ex, string cls, string name, uint style, int x, int y, int w, int h, IntPtr parent, IntPtr menu, IntPtr inst, IntPtr p);
    [DllImport("user32.dll")] static extern IntPtr DefWindowProcW(IntPtr h, uint m, IntPtr w, IntPtr l);
    [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int cmd);
    [DllImport("user32.dll")] static extern int GetMessageW(out MSG m, IntPtr h, uint a, uint b);
    [DllImport("user32.dll")] static extern bool TranslateMessage(ref MSG m);
    [DllImport("user32.dll")] static extern IntPtr DispatchMessageW(ref MSG m);
    [DllImport("kernel32.dll")] static extern IntPtr GetModuleHandleW(IntPtr n);
    static WndProc keep = (h, m, w, l) => DefWindowProcW(h, m, w, l); // kept alive for the window's life
    public static IntPtr Make() {
        WNDCLASS c = new WNDCLASS { proc = keep, inst = GetModuleHandleW(IntPtr.Zero), brush = (IntPtr)6, name = "StreakboomLeaveStandIn" }; // COLOR_WINDOW + 1
        if (RegisterClassW(ref c) == 0) throw new Exception("RegisterClass failed");
        // WS_POPUP | WS_BORDER; WS_EX_TOOLWINDOW (not on the taskbar); a small box at the top left of the main screen
        IntPtr h = CreateWindowExW(0x80, "StreakboomLeaveStandIn", "Streakboom test stand-in", 0x80000000 | 0x00800000, 8, 8, 200, 40, IntPtr.Zero, IntPtr.Zero, c.inst, IntPtr.Zero);
        if (h == IntPtr.Zero) throw new Exception("CreateWindow failed");
        ShowWindow(h, 4); // SW_SHOWNOACTIVATE: it does not take the foreground by itself
        return h;
    }
    public static void Loop() { MSG m; while (GetMessageW(out m, IntPtr.Zero, 0, 0) > 0) { TranslateMessage(ref m); DispatchMessageW(ref m); } }
}
'@
$h = [StandIn]::Make()
Set-Content -Path $HwndFile -Value ([int64]$h) -Encoding ascii
[StandIn]::Loop()

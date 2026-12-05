# A4 dry run only: a stand-in for the chat box's field, in a process of its own (the harness posts letters to it and reads it back with WM_GETTEXT).
# A small window shown without the foreground, with one plain Win32 EDIT field;
# "<window handle> <field handle>" is written to -HwndFile. No input is sent or read here.
param([Parameter(Mandatory = $true)][string]$HwndFile)
$ErrorActionPreference = "Stop"
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class A4FakeBox {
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
    static WndProc keep = (h, m, w, l) => DefWindowProcW(h, m, w, l);
    public static IntPtr Edit;
    public static IntPtr Make() {
        WNDCLASS c = new WNDCLASS { proc = keep, inst = GetModuleHandleW(IntPtr.Zero), brush = (IntPtr)6, name = "StreakboomA4DryBox" };
        if (RegisterClassW(ref c) == 0) throw new Exception("RegisterClass failed");
        // WS_POPUP | WS_BORDER; WS_EX_TOOLWINDOW
        IntPtr h = CreateWindowExW(0x80, "StreakboomA4DryBox", "A4 dry box", 0x80000000 | 0x00800000, 8, 200, 560, 40, IntPtr.Zero, IntPtr.Zero, c.inst, IntPtr.Zero);
        if (h == IntPtr.Zero) throw new Exception("CreateWindow failed");
        // WS_CHILD | WS_VISIBLE | ES_AUTOHSCROLL
        Edit = CreateWindowExW(0, "EDIT", "", 0x40000000 | 0x10000000 | 0x0080, 4, 4, 550, 30, h, IntPtr.Zero, c.inst, IntPtr.Zero);
        if (Edit == IntPtr.Zero) throw new Exception("the field was not made");
        ShowWindow(h, 4); // SW_SHOWNOACTIVATE
        return h;
    }
    public static void Loop() { MSG m; while (GetMessageW(out m, IntPtr.Zero, 0, 0) > 0) { TranslateMessage(ref m); DispatchMessageW(ref m); } }
}
'@
$h = [A4FakeBox]::Make()
Set-Content -Path $HwndFile -Value ("{0} {1}" -f [int64]$h, [int64][A4FakeBox]::Edit) -Encoding ascii
[A4FakeBox]::Loop()

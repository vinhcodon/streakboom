# The kind mapping of lib\proc-sample.ps1 (C1 on #9), offline: made-up command lines, then the real read on one hidden PowerShell process this test
# starts itself (no window, no Streakboom, no other program's command line), posing as a WebView2 renderer by name only.
# Run: powershell -NoProfile -ExecutionPolicy Bypass -File scripts\windows\test-proc-kind.ps1
$ErrorActionPreference = "Stop"
. (Join-Path (Split-Path -Parent $MyInvocation.MyCommand.Path) "lib\proc-sample.ps1")
$fails = 0
function Check($got, $want, $what) { if ($got -eq $want) { "ok   $what" } else { "FAIL $what (got $got, want $want)"; $script:fails++ } }
$wv = "msedgewebview2.exe"
Check (ConvertTo-ProcKind "streakboom.exe" $null $true) "main" "the root is main, without its command line"
Check (ConvertTo-ProcKind $wv '"C:\x\msedgewebview2.exe" --embedded-browser-webview=1 --webview-exe-name=streakboom.exe' $false) "browser" "no --type: the browser process"
Check (ConvertTo-ProcKind $wv '"C:\x\msedgewebview2.exe" --type=renderer --lang=en' $false) "renderer" "--type=renderer"
Check (ConvertTo-ProcKind $wv 'x --type=gpu-process --field-trial-handle=1' $false) "gpu" "--type=gpu-process"
Check (ConvertTo-ProcKind $wv 'x --type=utility --utility-sub-type=network.mojom.NetworkService' $false) "utility" "--type=utility"
Check (ConvertTo-ProcKind $wv 'x --type=crashpad-handler --database=y' $false) "crashpad" "--type=crashpad-handler"
Check (ConvertTo-ProcKind $wv 'x --type=ppapi' $false) "other" "another --type is other"
Check (ConvertTo-ProcKind $wv 'x --webview-type=renderer --no-type' $false) "browser" "a flag that only contains 'type=' is not --type"
Check (ConvertTo-ProcKind $wv $null $false) "unknown" "a command line that could not be read is unknown, never another kind"
Check (ConvertTo-ProcKind $wv "" $false) "unknown" "an empty command line is unknown"
Check (ConvertTo-ProcKind "powershell.exe" $null $false) "other" "a non-WebView2 member is other, its command line never read"

# the real read: Get-ProcKind on our own child, named as a WebView2 process; then the same after it ended (unknown); nothing but the kind is kept
$child = Start-Process powershell -WindowStyle Hidden -PassThru -ArgumentList '-NoProfile', '-Command', '"Start-Sleep 30; # --type=renderer"'
try {
  Start-Sleep -Milliseconds 500
  $c = Get-CimInstance Win32_Process -Filter "ProcessId=$($child.Id)" -Property ProcessId, Name, CreationDate
  $pose = [pscustomobject]@{ ProcessId = $c.ProcessId; Name = "msedgewebview2.exe"; CreationDate = $c.CreationDate }
  $key = "$($c.ProcessId)@$($c.CreationDate.ToUniversalTime().Ticks)"
  Check (Get-ProcKind $pose $key $false) "renderer" "the real command line of a live member is read and mapped"
  Check $script:ProcKind[$key] "renderer" "only the kind is cached"
  $pose2 = [pscustomobject]@{ ProcessId = $c.ProcessId; Name = "msedgewebview2.exe"; CreationDate = $c.CreationDate.AddSeconds(-5) }
  Check (Get-ProcKind $pose2 "$($c.ProcessId)@reused" $false) "unknown" "a pid whose creation time differs (reused) is unknown"
} finally { Stop-Process -Id $child.Id -ErrorAction SilentlyContinue }
Start-Sleep -Milliseconds 300
Check (Get-ProcKind $pose "$($c.ProcessId)@ended" $false) "unknown" "a process that ended before the read is unknown"
Check (@($script:ProcKind.Values | Where-Object { $_ -notin @("main", "browser", "renderer", "gpu", "utility", "crashpad", "other", "unknown") }).Count) 0 "the cache holds kinds only, no command line"
""
if ($fails) { "$fails check(s) FAILED"; exit 1 } else { "all checks passed"; exit 0 }

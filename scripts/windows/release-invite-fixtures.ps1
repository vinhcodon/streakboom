# Offline fixtures of the invitation step's order of checks (Codex on #29, 2026-12-25), for release-check-dry.ps1. It loads the given copy of
# lib/release-invite.ps1, replaces its screen reads and inputs ($script:InviteIO) with fakes, and prints one line per fixture: "fixture <name> ok" or
# "fixture <name> bad: <why>". No window is read, nothing is typed or clicked. The dry suite also runs it on copies with one check removed, where the
# matching fixture must turn bad.
param([Parameter(Mandatory = $true)][string]$Lib)
$ErrorActionPreference = "Stop"
. $Lib
$OWN = 500; $FOREIGN = 999
$SECRET = "SECRET-TEXT-OF-ANOTHER-PROGRAM"

function New-Fake([hashtable]$Plan) {
  # $Plan: focusAfter (element focused once the typing is done: own, own2 or foreign), fgAfter (window in front then: 100 own or 200 foreign),
  # flipOn ("wait": during the read-back wait; "read": during the read), pidAt (list of owners returned by successive PidAt calls)
  $st = @{ log = (New-Object System.Collections.Generic.List[string]); flipped = $false; pidAtCalls = 0; moved = $false }
  $script:InviteIO = @{
    ForegroundWindow = { if ($st.flipped) { $Plan.fgAfter } else { 100 } }.GetNewClosure()
    WindowPid        = { param($h) if ($h -in @(100, 101)) { 500 } else { 999 } }
    OwnWindows       = { param($p) @([pscustomobject]@{ h = 100; title = "Streakboom chat" }, [pscustomobject]@{ h = 101; title = "Streakboom" }) }
    Focused          = { if ($st.flipped) { $Plan.focusAfter } else { "own" } }.GetNewClosure()
    ElementInfo      = { param($e) if (-not $e) { $null } elseif ($e -like "own*") { [pscustomobject]@{ pid = 500; text = $true; password = $false; keyLike = $false } } else { [pscustomobject]@{ pid = 999; text = $true; password = $false; keyLike = $false } } }
    SameElement      = { param($a, $b) $a -eq $b }
    Read             = { param($e) $st.log.Add("read:$e"); if ($Plan.flipOn -eq "read") { $st.flipped = $true }; if ($e -like "own*") { "call Paws" } else { $SECRET } }.GetNewClosure()
    Key              = { param($c) $st.log.Add("key") }.GetNewClosure()
    Enter            = { $st.log.Add("enter") }.GetNewClosure()
    PidAt            = { if ($Plan.ownAfterMove) { if ($st.moved) { 500 } else { 999 } } else { $i = $st.pidAtCalls; $st.pidAtCalls++; $o = @($Plan.pidAt); if ($i -lt $o.Count) { $o[$i] } else { $o[-1] } } }.GetNewClosure()
    Move             = { param($x, $y) $st.log.Add("move"); $st.moved = $true }.GetNewClosure()
    Click            = { param($x, $y) $st.log.Add("click") }.GetNewClosure()
    Sleep            = { param($ms) if ($ms -eq 200 -and $Plan.flipOn -eq "wait") { $st.flipped = $true } }.GetNewClosure()
  }
  $st
}
function Out-Fixture([string]$Name, [string[]]$Bad) { if ($Bad.Count) { "fixture $Name bad: " + ($Bad -join "; ") } else { "fixture $Name ok" } }

# control: everything stays the program's: one read, one Enter
$st = New-Fake @{ focusAfter = "own"; fgAfter = 100; flipOn = ""; pidAt = @(500) }
$r = Send-OwnText $OWN ([IntPtr]::Zero) "call Paws" 0
Out-Fixture "control" @($(if ($r) { "stopped: $r" }), $(if (@($st.log | Where-Object { $_ -eq "enter" }).Count -ne 1) { "Enter not sent once" }) | Where-Object { $_ })

# focus lost to another program during the read-back wait: nothing read, nothing of it in the result, no Enter
$st = New-Fake @{ focusAfter = "foreign"; fgAfter = 200; flipOn = "wait"; pidAt = @(500) }
$r = Send-OwnText $OWN ([IntPtr]::Zero) "call Paws" 0
Out-Fixture "readback-focus-lost" @(
  $(if (-not $r) { "went on to Enter" }),
  $(if (@($st.log | Where-Object { $_ -like "read:*" }).Count) { "read an element after the focus was lost" }),
  $(if ($st.log -contains "enter") { "Enter sent" }),
  $(if ("$r" -match [regex]::Escape($SECRET)) { "the other program's text is in the result" }) | Where-Object { $_ })

# the focus moves to another field of the program during the read: no Enter (the element read is not the one focused at Enter)
$st = New-Fake @{ focusAfter = "own2"; fgAfter = 100; flipOn = "read"; pidAt = @(500) }
$r = Send-OwnText $OWN ([IntPtr]::Zero) "call Paws" 0
Out-Fixture "readback-focus-moved" @($(if (-not $r) { "went on to Enter" }), $(if ($st.log -contains "enter") { "Enter sent" }) | Where-Object { $_ })

# the window in front turns to another program's during the read, the focused element unchanged: no Enter
$st = New-Fake @{ focusAfter = "own"; fgAfter = 200; flipOn = "read"; pidAt = @(500) }
$r = Send-OwnText $OWN ([IntPtr]::Zero) "call Paws" 0
Out-Fixture "readback-front-lost" @($(if (-not $r) { "went on to Enter" }), $(if ($st.log -contains "enter") { "Enter sent" }) | Where-Object { $_ })

# the chat message expects the chat's own window: another window of the program in front stops it, though it is the program's
$st = New-Fake @{ focusAfter = "own"; fgAfter = 101; flipOn = "wait"; pidAt = @(500) }
$r = Send-OwnText $OWN ([IntPtr]::Zero) "call Paws" 0 -Window 100
Out-Fixture "expected-window" @($(if (-not $r) { "went on to Enter" }), $(if ($st.log -contains "enter") { "Enter sent" }), $(if (@($st.log | Where-Object { $_ -like "read:*" }).Count) { "read after the window changed" }) | Where-Object { $_ })

# the window under the point changes owner between the two clicks: one click only
$st = New-Fake @{ focusAfter = "own"; fgAfter = 100; flipOn = ""; pidAt = @(500, 500, 999) } # the wait, the check before the first click, the check before the second
$r = Invoke-OwnDoubleClick $OWN 10 10
Out-Fixture "click-target-changed" @($(if (-not $r) { "no refusal" }), $(if (@($st.log | Where-Object { $_ -eq "click" }).Count -ne 1) { "clicks: $(@($st.log | Where-Object { $_ -eq 'click' }).Count)" }) | Where-Object { $_ })

# the window lets the pointer through until the pointer is over it (Peak's hit test): the pointer is moved first, then both clicks land
$st = New-Fake @{ focusAfter = "own"; fgAfter = 100; flipOn = ""; ownAfterMove = $true }
$r = Invoke-OwnDoubleClick $OWN 10 10
Out-Fixture "click-through-until-hover" @($(if ($r) { "refused: $r" }), $(if (($st.log -join ",") -ne "move,click,click") { "sequence: $($st.log -join ',')" }) | Where-Object { $_ })

# the point never becomes the program's: nothing is clicked
$st = New-Fake @{ focusAfter = "own"; fgAfter = 100; flipOn = ""; pidAt = @(999) }
$r = Invoke-OwnDoubleClick $OWN 10 10
Out-Fixture "click-never-own" @($(if (-not $r) { "no refusal" }), $(if (@($st.log | Where-Object { $_ -eq "click" }).Count) { "clicked" }) | Where-Object { $_ })

# right after the double click Peak's main window (101, "Streakboom") is in front with its page focused, a Document that passes as a text field; the
# bubble (102, "Streakboom bubble") comes in front a few polls later. The invitation must be bound to the bubble by its title, and typed there.
$st = @{ log = (New-Object System.Collections.Generic.List[string]); polls = 0 }
$script:InviteIO = @{
  ForegroundWindow = { $st.polls++; if ($st.polls -gt 6) { 102 } else { 101 } }.GetNewClosure()
  WindowPid        = { param($h) if ($h -in @(101, 102)) { 500 } else { 999 } }
  OwnWindows       = { param($p) @([pscustomobject]@{ h = 101; title = "Streakboom" }, [pscustomobject]@{ h = 102; title = "Streakboom bubble" }) }
  Focused          = { "own" }
  ElementInfo      = { param($e) [pscustomobject]@{ pid = 500; text = $true; password = $false; keyLike = $false } }
  SameElement      = { param($a, $b) $a -eq $b }
  Read             = { param($e) "call Paws" }
  Key              = { param($c) $st.log.Add("key") }.GetNewClosure()
  Enter            = { $st.log.Add("enter") }.GetNewClosure()
  Sleep            = { param($ms) }
}
$w = Get-OwnInputWindow $OWN ([IntPtr]::Zero) "Streakboom bubble" 40
$r = if ($w) { Send-OwnText $OWN ([IntPtr]::Zero) "call Paws" 0 -Window $w.h } else { "no window" }
Out-Fixture "input-is-the-bubble" @($(if (-not $w -or $w.h -ne 102) { "bound to window $($w.h), not the bubble" }), $(if ($r) { "stopped: $r" }), $(if (@($st.log | Where-Object { $_ -eq "enter" }).Count -ne 1) { "Enter not sent once" }) | Where-Object { $_ })

# the network line (ADR-0206): the chat's field tells whether a key is stored; with one, Peak's network line in that language must follow the message
$T = @{ en = [pscustomobject]@{ network = "I can't reach the internet right now."; say = "Say something" + [char]0x2026; noBrain = "No brain connected: commands only" }
        vi = [pscustomobject]@{ network = "Gi" + [char]0x1edd + " m" + [char]0xec + "nh kh" + [char]0xf4 + "ng k" + [char]0x1ebf + "t n" + [char]0x1ed1 + "i " + [char]0x111 + "" + [char]0x1b0 + [char]0x1ee3 + "c internet."; say = "N" + [char]0xf3 + "i g" + [char]0xec + " " + [char]0x111 + [char]0xf3 + " " + [char]0x111 + "i" + [char]0x2026; noBrain = "Ch" + [char]0x1b0 + "a c" + [char]0xf3 + " b" + [char]0x1ed9 + " n" + [char]0xe3 + "o" } }
$msg = "hello, both of you"
$head = "call Paws`nPaws came in`n"
$netCases = [ordered]@{
  "net-pass"        = @(($head + "$msg`nPeak`n$($T.en.network)`nIn this chat: Peak, Paws`n$($T.en.say)`nSend"), "pass")
  "net-missing"     = @(($head + "$msg`nIn this chat: Peak, Paws`n$($T.en.say)`nSend"), "FAIL")
  "net-before-only" = @(($head + "$($T.en.network)`n$msg`nIn this chat: Peak, Paws`n$($T.en.say)`nSend"), "FAIL")
  "net-nokey"       = @(($head + "$msg`nIn this chat: Peak, Paws`n$($T.en.noBrain)`nSend"), "VOID")
  "net-neither"     = @(($head + "$msg`nSend"), "VOID")
  "net-vi"          = @(($head + "$msg`nPeak`n$($T.vi.network)`n$($T.vi.say)`nSend"), "pass")
  "net-other-lang"  = @(($head + "$msg`nPeak`n$($T.vi.network)`n$($T.en.say)`nSend"), "FAIL")
}
foreach ($k in $netCases.Keys) {
  $nl = Test-NetworkLine $netCases[$k][0] $msg $T
  $extra = if ($k -eq "net-nokey" -and $nl[1] -notmatch "no key is stored") { "not told apart as no key: $($nl[1])" } else { "" }
  Out-Fixture $k @($(if ($nl[0] -ne $netCases[$k][1]) { "got $($nl[0]), wanted $($netCases[$k][1])" }), $extra | Where-Object { $_ })
}

# the guard's refusals say nothing read from the element (a key field's name is not printed)
$script:InviteIO.ElementInfo = { param($e) [pscustomobject]@{ pid = 500; text = $true; password = $false; keyLike = $true } }
$script:InviteIO.Focused = { "own" }; $script:InviteIO.ForegroundWindow = { 100 }
$script:InviteIO.OwnWindows = { param($p) @([pscustomobject]@{ h = 100; title = "Streakboom chat" }) }; $script:InviteIO.WindowPid = { param($h) if ($h -eq 100) { 500 } else { 999 } }
$r = Test-InputSafe $OWN ([IntPtr]::Zero)
Out-Fixture "keyfield-no-name" @($(if ($r -notmatch "password or key field") { "not refused as a key field: $r" }), $(if ($r -match "'") { "a quoted name in the refusal" }) | Where-Object { $_ })

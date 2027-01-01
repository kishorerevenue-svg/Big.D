# Habit AI - PC helper (the home brain link, version 3: no SSH, no open ports).
# Version 3 (11 Dec): also READS PUBLIC WEB PAGES for Habit's shelf (some government sites, like India Code, don't open
# from the cloud server but do from a home connection) - only public http/https addresses, never this PC's own network.
# It also updates itself: every 30 minutes it checks for a newer helper and restarts into it.
# Version 4 (12 Dec): tells the server this PC's graphics card and memory (only the names and sizes), so Claude can
# choose a bigger free brain that fits this PC - nothing for the owner to look up.
# Version 5 (14 Dec): can take a NEW habit-gemma by itself when the server asks — it downloads the brain file from the
# Habit server (resumable; the Hugging Face token never comes to this PC) into C:\habit, keeps the old brain as
# habit-gemma-old, and makes the new one with Ollama. Habit keeps answering with its other brains meanwhile.
# It asks the Habit server "any work for me?" over normal HTTPS, runs the work on this PC's Ollama brain
# (http://127.0.0.1:11434), and sends the answer back. Keep this window open; you can minimise it.
# Version 9 (1 Jan): a brain job runs in the BACKGROUND and the helper keeps checking in with the server meanwhile
# (saying "busy"), so a slow or stuck answer never makes the PC look switched off; a job stuck past 6 minutes is stopped.
# The pairing key is kept only on this PC, in %APPDATA%\habit-home.key.

$ErrorActionPreference = "Stop"
$Server  = "https://bigdai.tech"
$Ollama  = "http://127.0.0.1:11434"
$KeyFile = Join-Path $env:APPDATA "habit-home.key"
$HelperVersion = 10
$SelfUrl = "https://raw.githubusercontent.com/kishorerevenue-svg/Big.D/main/pc/habit-helper.ps1"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$Host.UI.RawUI.WindowTitle = "Habit home brain - keep this window open"

Add-Type -TypeDefinition @"
using System; using System.Net;
public class HabitClient : WebClient {
    public int TimeoutMs = 180000;
    protected override WebRequest GetWebRequest(Uri u) { var r = base.GetWebRequest(u); r.Timeout = TimeoutMs; return r; }
}
"@

# a click inside this window must not pause it (Windows "QuickEdit" freezes a console while text is selected)
try {
    Add-Type -Namespace Habit -Name Con -MemberDefinition @"
[DllImport("kernel32.dll")] public static extern IntPtr GetStdHandle(int h);
[DllImport("kernel32.dll")] public static extern bool GetConsoleMode(IntPtr h, out uint m);
[DllImport("kernel32.dll")] public static extern bool SetConsoleMode(IntPtr h, uint m);
"@
    $h = [Habit.Con]::GetStdHandle(-10); $m = 0
    if ([Habit.Con]::GetConsoleMode($h, [ref]$m)) { [void][Habit.Con]::SetConsoleMode($h, (($m -bor 0x80) -band (-bnot 0x40))) }
} catch { }

function New-Client([int]$ms) { $c = New-Object HabitClient; $c.TimeoutMs = $ms; $c.Encoding = [Text.Encoding]::UTF8; return $c }
function Say([string]$t) { Write-Host ("[" + (Get-Date -Format "HH:mm:ss") + "] " + $t) }

# a public web page for Habit's shelf: only http/https, only public internet addresses (never 10.x, 192.168.x, this PC...)
function Read-Page([byte[]]$job) {
    $req = [Text.Encoding]::UTF8.GetString($job) | ConvertFrom-Json
    $u = [Uri]$req.url
    if ($u.Scheme -ne "http" -and $u.Scheme -ne "https") { throw "only web pages" }
    foreach ($ip in [Net.Dns]::GetHostAddresses($u.Host)) {
        $b = $ip.GetAddressBytes()
        if ([Net.IPAddress]::IsLoopback($ip)) { throw "not a public address" }
        if ($ip.AddressFamily -eq [Net.Sockets.AddressFamily]::InterNetwork) {
            if ($b[0] -eq 10 -or $b[0] -eq 127 -or $b[0] -eq 0 -or ($b[0] -eq 192 -and $b[1] -eq 168) -or ($b[0] -eq 172 -and $b[1] -ge 16 -and $b[1] -le 31) -or ($b[0] -eq 169 -and $b[1] -eq 254) -or ($b[0] -eq 100 -and $b[1] -ge 64 -and $b[1] -le 127)) { throw "not a public address" }
        } elseif ($ip.IsIPv6LinkLocal -or $ip.IsIPv6SiteLocal -or (($b[0] -band 0xfe) -eq 0xfc)) { throw "not a public address" }
    }
    $w = New-Client 90000
    $w.Headers.Add("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36")
    $w.Headers.Add("Accept-Language", "en-IN,en;q=0.9,te;q=0.8")
    $data = $w.DownloadData($u)
    if ($data.Length -gt 40MB) { throw "the page is too big" }
    $type = "" + $w.ResponseHeaders["Content-Type"]
    $o = @{ status = 200; type = $type; url = $u.AbsoluteUri; b64 = [Convert]::ToBase64String($data) } | ConvertTo-Json -Compress
    return [Text.Encoding]::UTF8.GetBytes($o)
}

# this PC's graphics card and memory (sizes only), sent with each request so the server knows what brain fits
$PcGpu = ""; $PcRam = ""
try { $q = & nvidia-smi --query-gpu=name,memory.total --format=csv,noheader 2>$null; if ($q) { $PcGpu = ("" + ($q | Select-Object -First 1)).Trim() } } catch { }
if (-not $PcGpu) { try { $v = Get-CimInstance Win32_VideoController | Select-Object -First 1; $PcGpu = ("" + $v.Name + ", " + [math]::Round($v.AdapterRAM / 1GB, 1) + " GB (Windows count)") } catch { } }
try { $PcRam = "" + [math]::Round((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory / 1GB) + " GB" } catch { }
$PcGpu = ($PcGpu -replace '[^\x20-\x7E]', '')

# a newer helper on GitHub? take it and restart (the start window runs it again in 10 s)
$lastCheck = Get-Date
# 🎓 a new brain for this PC (version 5): runs in the background, so the window keeps answering meanwhile
$global:ModelJob = $null
function Start-ModelUpdate([string]$key) {
    if ($global:ModelJob -and $global:ModelJob.State -eq "Running") { return '{"ok":true,"already":true}' }
    $global:ModelJob = Start-Job -ArgumentList $Server, $key -ScriptBlock {
        param($Server, $key)
        $ErrorActionPreference = "Stop"
        [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
        $dir = "C:\habit"; New-Item -ItemType Directory -Force -Path $dir | Out-Null
        $gguf = Join-Path $dir "habit-gemma-new.gguf"
        $log = Join-Path $dir "update.log"
        function L([string]$t) { Add-Content -Path $log -Value ((Get-Date -Format "dd-MM HH:mm:ss") + " " + $t); Write-Output $t }
        # a file left from an EARLIER finished update is not part of this one (Ollama keeps its own copy)
        if ((Test-Path $log) -and ((Get-Content $log -Tail 1) -match "Done:") -and (Test-Path $gguf)) { Remove-Item $gguf -Force -ErrorAction SilentlyContinue }
        L "Getting the new brain from the Habit server..."
        $total = -1; $tries = 0
        # (v7) straight from Hugging Face's file servers with a short-lived signed link the server gives (much faster);
        # the link carries no key or token; if it runs out, ask for a new one; no link -> through the Habit server
        $global:WantBytes = 0
        function DirectLink {
            try { $w = New-Object Net.WebClient; $w.Headers.Add("X-Home-Key", $key); $j = $w.DownloadString("$Server/api/home/model?direct=1") | ConvertFrom-Json; $global:WantBytes = [long]$j.bytes; return [string]$j.url } catch { return "" }
        }
        $direct = DirectLink
        # (v10, 1 Jan night) a half-downloaded file of ANOTHER copy (the 3.6 GB Q6) was continued with the new copy's bytes
        # and Ollama refused the mix: the half file is kept only when it belongs to the same copy (same size asked for)
        $wantFile = Join-Path $dir "habit-gemma-new.want"
        $was = ""; if (Test-Path $wantFile) { $was = (Get-Content $wantFile -Raw).Trim() }
        if ((Test-Path $gguf) -and ($global:WantBytes -le 0 -or $was -ne [string]$global:WantBytes)) { Remove-Item $gguf -Force -ErrorAction SilentlyContinue; L "  (an unfinished file of another copy was removed)" }
        if ($global:WantBytes -gt 0) { Set-Content -Path $wantFile -Value ([string]$global:WantBytes) }
        if ($direct) { L "  (straight from the Hugging Face file servers)" }
        while ($true) {
            $have = 0; if (Test-Path $gguf) { $have = (Get-Item $gguf).Length }
            if ($total -gt 0 -and $have -ge $total) { break }
            try {
                if ($direct) { $rq = [Net.HttpWebRequest]::Create($direct) }
                else { $rq = [Net.HttpWebRequest]::Create("$Server/api/home/model"); $rq.Headers.Add("X-Home-Key", $key) }
                $rq.Timeout = 60000; $rq.ReadWriteTimeout = 120000
                if ($have -gt 0) { $rq.AddRange([long]$have) }
                $rs = $rq.GetResponse()
                $len = $rs.ContentLength
                if ($rs.StatusCode -eq 206) { $total = $have + $len } else { $total = $len; $have = 0 }
                $in = $rs.GetResponseStream()
                $fs = New-Object IO.FileStream($gguf, $(if ($have -gt 0) { [IO.FileMode]::Append } else { [IO.FileMode]::Create }))
                $b = New-Object byte[] 1048576; $n = 0; $last = Get-Date
                while (($n = $in.Read($b, 0, $b.Length)) -gt 0) {
                    $fs.Write($b, 0, $n); $have += $n
                    if (((Get-Date) - $last).TotalSeconds -ge 30) { $last = Get-Date; L ("  " + [int]($have / 1MB) + " of " + [int]($total / 1MB) + " MB") }
                }
                $fs.Close(); $rs.Close()
            } catch {
                try { $fs.Close() } catch { }
                if ($direct -and $_.Exception.Message -match "\((40[0-9]|41[0-9])\)") { L "  the direct link ran out; asking for a new one"; $direct = DirectLink; $tries++; if ($tries -gt 30) { L "Gave up for now."; return }; continue }
                if ($_.Exception.Message -match "\((40[0-9]|41[0-9])\)") { L ("  the server says not now (" + $_.Exception.Message + "). Stopped; Claude will ask again."); return }
                $tries++; L ("  the download stopped (" + $_.Exception.Message + "); trying again in 20 s")
                if ($tries -gt 30) { L "Gave up for now."; return }
                Start-Sleep -Seconds 20
            }
        }
        if ($global:WantBytes -gt 0 -and (Get-Item $gguf).Length -ne $global:WantBytes) { L ("The file came out " + (Get-Item $gguf).Length + " bytes, not " + $global:WantBytes + " - removed; Claude will ask again."); Remove-Item $gguf -Force -ErrorAction SilentlyContinue; return }
        L ("Downloaded " + [int]((Get-Item $gguf).Length / 1MB) + " MB. Making it ready in Ollama...")
        $mf = ""
        try { $w = New-Object Net.WebClient; $w.Headers.Add("X-Home-Key", $key); $w.Encoding = [Text.Encoding]::UTF8; $mf = $w.DownloadString("$Server/api/home/model?f=modelfile") } catch { }
        $rest = ($mf -split "`n" | Where-Object { $_ -notmatch '^\s*FROM\b' }) -join "`n"
        $mfPath = Join-Path $dir "Modelfile.new"
        [IO.File]::WriteAllText($mfPath, ("FROM " + $gguf + "`n" + $rest), (New-Object Text.UTF8Encoding $false))
        $ErrorActionPreference = "Continue"    # (Windows PowerShell stops on a program's progress lines otherwise)
        $ol = "ollama"; $alt = Join-Path $env:LOCALAPPDATA "Programs\Ollama\ollama.exe"; if (Test-Path $alt) { $ol = $alt }
        # (v10) made under a new name FIRST: only when Ollama accepts it is the current brain kept as -old and replaced
        # (before, a failed make had already copied over the working -old one)
        $o = & $ol create habit-gemma-new -f $mfPath 2>&1 | Out-String
        if ($LASTEXITCODE -ne 0) { L ("Ollama couldn't make it: " + $o.Trim()); & $ol rm habit-gemma-new 2>&1 | Out-Null; Remove-Item $gguf -Force -ErrorAction SilentlyContinue; return }
        & $ol cp habit-gemma habit-gemma-old 2>&1 | Out-Null
        & $ol cp habit-gemma-new habit-gemma 2>&1 | Out-Null
        & $ol rm habit-gemma-new 2>&1 | Out-Null
        L "Done: the new habit-gemma is ready (the old one is kept as habit-gemma-old)."
    }
    return '{"ok":true,"started":true}'
}
# (v8) when a graphics card arrives, the server asks for the bigger brain that fits it (gpt-oss / qwen from Ollama's own
# library); it downloads in the background, the window keeps answering meanwhile
$global:PullJob = $null
function Start-Pull([byte[]]$body) {
    $m = ""; try { $m = [string](([Text.Encoding]::UTF8.GetString($body)) | ConvertFrom-Json).model } catch { }
    if ($m -notmatch '^[a-z0-9][a-z0-9._:\-]{1,60}$') { return '{"ok":false,"error":"bad model name"}' }
    if ($global:PullJob -and $global:PullJob.State -eq "Running") { return '{"ok":true,"already":true}' }
    $global:PullJob = Start-Job -ArgumentList $m -ScriptBlock {
        param($m)
        $ErrorActionPreference = "Continue"
        $log = "C:\habit\pull.log"; New-Item -ItemType Directory -Force -Path "C:\habit" | Out-Null
        Add-Content $log ((Get-Date -Format "dd-MM HH:mm:ss") + " Getting " + $m + " (Ollama's library)...")
        $ol = "ollama"; $alt = Join-Path $env:LOCALAPPDATA "Programs\Ollama\ollama.exe"; if (Test-Path $alt) { $ol = $alt }
        & $ol pull $m 2>&1 | Out-Null
        if ($LASTEXITCODE -eq 0) { Add-Content $log ((Get-Date -Format "dd-MM HH:mm:ss") + " Done: " + $m + " is ready.") }
        else { Add-Content $log ((Get-Date -Format "dd-MM HH:mm:ss") + " Couldn't get " + $m + " (code " + $LASTEXITCODE + ").") }
    }
    return '{"ok":true,"started":true}'
}
function Get-Pull {
    $state = "none"; if ($global:PullJob) { $state = "" + $global:PullJob.State }
    $tail = ""; $lg = "C:\habit\pull.log"; if (Test-Path $lg) { $tail = ((Get-Content $lg -Tail 6) -join "`n") }
    return (@{ state = $state; log = $tail } | ConvertTo-Json -Compress)
}
function Get-ModelUpdate {
    $state = "none"; if ($global:ModelJob) { $state = "" + $global:ModelJob.State }
    $tail = ""; $lg = "C:\habit\update.log"; if (Test-Path $lg) { $tail = ((Get-Content $lg -Tail 8) -join "`n") }
    return (@{ state = $state; log = $tail } | ConvertTo-Json -Compress)
}

function Update-Self {
    try {
        $t = (New-Client 20000).DownloadString($SelfUrl)
        $m = [regex]::Match($t, '\$HelperVersion = (\d+)')
        if ($m.Success -and [int]$m.Groups[1].Value -gt $HelperVersion -and $PSCommandPath) {
            [IO.File]::WriteAllText($PSCommandPath, $t, (New-Object Text.UTF8Encoding $true))
            Say ("A newer helper (version " + $m.Groups[1].Value + ") is ready - restarting into it.")
            exit 0
        }
    } catch { }
}

function Pair {
    Write-Host ""
    Write-Host "Pair this PC (only once):" -ForegroundColor Yellow
    Write-Host "  1. On this PC, open  bigdai.tech/teach  >  Home PC brain  >  Pair this PC"
    Write-Host "  2. Type the 6-digit code here and press Enter."
    while ($true) {
        $code = (Read-Host "Code").Trim()
        if ($code -notmatch '^\d{6}$') { Write-Host "Type the 6 numbers only." -ForegroundColor Red; continue }
        try {
            $c = New-Client 20000
            $c.Headers.Add("Content-Type", "application/json")
            $r = $c.UploadString("$Server/api/home/pair", "POST", ('{"code":"' + $code + '","name":"' + $env:COMPUTERNAME + '"}'))
            $key = ($r | ConvertFrom-Json).key
            if (-not $key) { throw "no key" }
            Set-Content -Path $KeyFile -Value $key -NoNewline
            Write-Host "Paired." -ForegroundColor Green
            return
        } catch {
            Write-Host "That didn't work (wrong or old code?). Make a new code on the teach page and try again." -ForegroundColor Red
        }
    }
}

if (-not (Test-Path $KeyFile)) { Pair }
$key = (Get-Content $KeyFile -Raw).Trim()
Write-Host ""
Write-Host "Habit home brain link is ON. Keep this window open (you can minimise it)." -ForegroundColor Green
# (v7) a brain download cut by a restart (or a helper update) carries on by itself
try {
    $lg = "C:\habit\update.log"
    if ((Test-Path "C:\habit\habit-gemma-new.gguf") -and (Test-Path $lg)) {
        $lastLine = (Get-Content $lg -Tail 1)
        if ($lastLine -notmatch "Done:|Gave up|not now|couldn't make") { Write-Host "Carrying on the new brain's download..."; Start-ModelUpdate $key | Out-Null }
    }
} catch { }
$quiet = 0
$first = $true
$global:BrainJob = $null; $global:BrainJobAt = $null

# (v9) one brain job at a time, in the background: it asks Ollama and sends the answer to the server itself
function Start-BrainJob([string]$id, [string]$path, [string]$method, [byte[]]$body, [string]$key) {
    $global:BrainJobAt = Get-Date
    $global:BrainJob = Start-Job -ArgumentList $Server, $Ollama, $key, $id, $path, $method, $body -ScriptBlock {
        param($Server, $Ollama, $key, $id, $path, $method, $body)
        [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
        $status = 200; $out = [byte[]]@()
        try {
            if ($method -eq "GET") { $r = Invoke-WebRequest -UseBasicParsing -Uri ($Ollama + $path) -TimeoutSec 330 }
            else { $r = Invoke-WebRequest -UseBasicParsing -Uri ($Ollama + $path) -Method POST -Body $body -ContentType "application/json" -TimeoutSec 330 }
            $status = [int]$r.StatusCode; $out = $r.RawContentStream.ToArray()
        } catch {
            $resp = $_.Exception.Response
            if ($resp) { $status = [int]$resp.StatusCode; try { $ms = New-Object IO.MemoryStream; $resp.GetResponseStream().CopyTo($ms); $out = $ms.ToArray() } catch { } }
            else { $status = 502; $out = [Text.Encoding]::UTF8.GetBytes('{"error":"Ollama on the PC did not answer"}') }
        }
        try { Invoke-WebRequest -UseBasicParsing -Uri ($Server + "/api/home/done?id=" + $id) -Method POST -Body $out -ContentType "application/json" -Headers @{ "X-Home-Key" = $key; "X-Status" = "$status" } -TimeoutSec 60 | Out-Null } catch { }
        return $status
    }
}
function Brain-Busy {
    if (-not $global:BrainJob) { return $false }
    if ($global:BrainJob.State -eq "Running") {
        if (((Get-Date) - $global:BrainJobAt).TotalSeconds -gt 360) { Say "A brain answer took over 6 minutes - stopped it."; Stop-Job $global:BrainJob -ErrorAction SilentlyContinue; Remove-Job $global:BrainJob -Force -ErrorAction SilentlyContinue; $global:BrainJob = $null; return $false }
        return $true
    }
    Say ("answered a brain job in " + [int]((Get-Date) - $global:BrainJobAt).TotalSeconds + " s")
    Remove-Job $global:BrainJob -Force -ErrorAction SilentlyContinue; $global:BrainJob = $null
    return $false
}

while ($true) {
    try {
        # what this PC's brain has (also tells the server "I'm here"); empty if Ollama isn't running
        $tags = [byte[]]@()
        try { $tags = (New-Client 5000).DownloadData("$Ollama/api/tags") }
        catch { if ($quiet % 20 -eq 0) { Say "Ollama isn't answering on this PC. Start the Ollama app (Start > Ollama)." }; $quiet++ }

        $c = New-Client 40000
        $c.Headers.Add("X-Home-Key", $key)
        $c.Headers.Add("X-PC-Name", $env:COMPUTERNAME)
        $c.Headers.Add("X-Helper-Version", "$HelperVersion")
        if (Brain-Busy) { $c.Headers.Add("X-Busy", "1") }
        if ($PcGpu) { $c.Headers.Add("X-PC-GPU", $PcGpu) }
        if ($PcRam) { $c.Headers.Add("X-PC-RAM", $PcRam) }
        if (((Get-Date) - $lastCheck).TotalMinutes -ge 30) { $lastCheck = Get-Date; Update-Self }
        $c.Headers.Add("Content-Type", "application/json")
        $job = $c.UploadData("$Server/api/home/next", "POST", $tags)
        if ($first) { Say "Connected to the Habit server."; $first = $false }
        $id = $c.ResponseHeaders["X-Job-Id"]
        if (-not $id) { continue }                                   # no work right now (the server waited 25 s)

        $path = $c.ResponseHeaders["X-Job-Path"]; $method = $c.ResponseHeaders["X-Job-Method"]
        $status = 200; $out = [byte[]]@()
        $t0 = Get-Date
        if ($path -eq "/habit/model") { $out = [Text.Encoding]::UTF8.GetBytes((Start-ModelUpdate $key)) }
        elseif ($path -eq "/habit/model-status") { $out = [Text.Encoding]::UTF8.GetBytes((Get-ModelUpdate)) }
        elseif ($path -eq "/habit/pull") { $out = [Text.Encoding]::UTF8.GetBytes((Start-Pull $job)) }
        elseif ($path -eq "/habit/pull-status") { $out = [Text.Encoding]::UTF8.GetBytes((Get-Pull)) }
        elseif ($path -eq "/habit/read") {
            try { $out = Read-Page $job } catch { $status = 502; $out = [Text.Encoding]::UTF8.GetBytes((@{ error = ("" + $_.Exception.Message) } | ConvertTo-Json -Compress)) }
        } elseif (-not (Brain-Busy)) {
            Start-BrainJob $id $path $method $job $key      # (v9) in the background: it sends its own answer
            continue
        } else { try {
            $o = New-Client 300000
            $o.Headers.Add("Content-Type", "application/json")
            if ($method -eq "GET") { $out = $o.DownloadData("$Ollama$path") } else { $out = $o.UploadData("$Ollama$path", "POST", $job) }
        } catch [System.Net.WebException] {
            $resp = $_.Exception.Response
            if ($resp) {
                $status = [int]$resp.StatusCode
                $ms = New-Object IO.MemoryStream; $resp.GetResponseStream().CopyTo($ms); $out = $ms.ToArray()
            } else {
                $status = 502; $out = [Text.Encoding]::UTF8.GetBytes('{"error":"Ollama on the PC did not answer"}')
            }
        } }
        Say ("answered " + $path + " in " + [int]((Get-Date) - $t0).TotalSeconds + " s")

        $d = New-Client 30000
        $d.Headers.Add("X-Home-Key", $key)
        $d.Headers.Add("X-Status", "$status")
        $d.Headers.Add("Content-Type", "application/json")
        [void]$d.UploadData("$Server/api/home/done?id=$id", "POST", $out)
    } catch [System.Net.WebException] {
        $resp = $_.Exception.Response
        if ($resp -and [int]$resp.StatusCode -eq 401) {
            Say "The server asks to pair this PC again."
            Remove-Item $KeyFile -ErrorAction SilentlyContinue
            Pair
            $key = (Get-Content $KeyFile -Raw).Trim()
        } else {
            Say "No connection to the server; trying again in 10 s."
            Start-Sleep -Seconds 10
        }
    } catch {
        Say ("Problem: " + $_.Exception.Message + " - trying again in 10 s.")
        Start-Sleep -Seconds 10
    }
}

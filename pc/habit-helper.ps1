# Habit AI - PC helper (the home brain link, version 3: no SSH, no open ports).
# Version 3 (11 Dec): also READS PUBLIC WEB PAGES for Habit's shelf (some government sites, like India Code, don't open
# from the cloud server but do from a home connection) - only public http/https addresses, never this PC's own network.
# It also updates itself: every 30 minutes it checks for a newer helper and restarts into it.
# Version 4 (12 Dec): tells the server this PC's graphics card and memory (only the names and sizes), so Claude can
# choose a bigger free brain that fits this PC - nothing for the owner to look up.
# It asks the Habit server "any work for me?" over normal HTTPS, runs the work on this PC's Ollama brain
# (http://127.0.0.1:11434), and sends the answer back. Keep this window open; you can minimise it.
# The pairing key is kept only on this PC, in %APPDATA%\habit-home.key.

$ErrorActionPreference = "Stop"
$Server  = "https://bigdai.tech"
$Ollama  = "http://127.0.0.1:11434"
$KeyFile = Join-Path $env:APPDATA "habit-home.key"
$HelperVersion = 4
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
$quiet = 0
$first = $true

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
        if ($path -eq "/habit/read") {
            try { $out = Read-Page $job } catch { $status = 502; $out = [Text.Encoding]::UTF8.GetBytes((@{ error = ("" + $_.Exception.Message) } | ConvertTo-Json -Compress)) }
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

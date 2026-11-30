# Habit AI - PC helper (the home brain link, version 2: no SSH, no open ports).
# It asks the Habit server "any work for me?" over normal HTTPS, runs the work on this PC's Ollama brain
# (http://127.0.0.1:11434), and sends the answer back. Keep this window open; you can minimise it.
# The pairing key is kept only on this PC, in %APPDATA%\habit-home.key.

$ErrorActionPreference = "Stop"
$Server  = "https://bigdai.tech"
$Ollama  = "http://127.0.0.1:11434"
$KeyFile = Join-Path $env:APPDATA "habit-home.key"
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
        $c.Headers.Add("Content-Type", "application/json")
        $job = $c.UploadData("$Server/api/home/next", "POST", $tags)
        if ($first) { Say "Connected to the Habit server."; $first = $false }
        $id = $c.ResponseHeaders["X-Job-Id"]
        if (-not $id) { continue }                                   # no work right now (the server waited 25 s)

        $path = $c.ResponseHeaders["X-Job-Path"]; $method = $c.ResponseHeaders["X-Job-Method"]
        $status = 200; $out = [byte[]]@()
        $t0 = Get-Date
        try {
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
        }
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

# Chạy bởi Windows Task Scheduler: đồng bộ sách mới EWA, tải audio/bìa/từ điển mới
# và tự push catalog lên GitHub để web (và APK khi có mạng) nhận sách mới.
# Log: data/appewa-full/logs/sync-YYYYMMDD-HHmmss.log (giữ 60 file gần nhất).
$ErrorActionPreference = "Continue"
# Log có tiếng Việt: đọc/ghi UTF-8 thay vì codepage ANSI của Task Scheduler.
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
$OutputEncoding = [System.Text.Encoding]::UTF8
$root = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $root

$logDir = Join-Path $root "data\appewa-full\logs"
New-Item -ItemType Directory -Force -Path $logDir | Out-Null
$log = Join-Path $logDir ("sync-{0}.log" -f (Get-Date -Format "yyyyMMdd-HHmmss"))

$node = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $node) { $node = "C:\Program Files\nodejs\node.exe" }
if (-not (Test-Path -LiteralPath $node)) {
	$msg = "[{0}] ERROR: Khong tim thay Node.js (node.exe)." -f (Get-Date -Format "s")
	Write-Error $msg
	Add-Content -LiteralPath $log -Value $msg -Encoding UTF8
	exit 1
}

& $node "scripts\appewa-sync.mjs" --push *>&1 | ForEach-Object {
	$_
	$_ | Out-File -FilePath $log -Append -Encoding utf8
}
$code = $LASTEXITCODE
Add-Content -LiteralPath $log -Value ("[{0}] exit={1}" -f (Get-Date -Format "s"), $code) -Encoding UTF8

Get-ChildItem -LiteralPath $logDir -Filter "sync-*.log" |
	Sort-Object LastWriteTime -Descending |
	Select-Object -Skip 60 |
	Remove-Item -Force -ErrorAction SilentlyContinue

exit $code

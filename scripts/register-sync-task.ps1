# Đăng ký lịch chạy tự động (Windows Task Scheduler) cho đồng bộ sách mới EWA.
# Chạy 1 lần: powershell -ExecutionPolicy Bypass -File scripts\register-sync-task.ps1
# Đổi giờ chạy: sửa -At bên dưới rồi chạy lại (dùng -Force nên ghi đè task cũ).
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$taskName = "LinguaFlow - EWA sync"
$runner = Join-Path $root "scripts\appewa-sync-scheduled.ps1"
$powershell = Join-Path $env:SystemRoot "System32\WindowsPowerShell\v1.0\powershell.exe"

if (-not (Test-Path -LiteralPath $runner)) {
	throw "Không tìm thấy $runner"
}

$action = New-ScheduledTaskAction `
	-Execute $powershell `
	-Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$runner`"" `
	-WorkingDirectory $root
$trigger = New-ScheduledTaskTrigger -Daily -At "21:00"
$settings = New-ScheduledTaskSettingsSet `
	-StartWhenAvailable `
	-AllowStartIfOnBatteries `
	-DontStopIfGoingOnBatteries `
	-ExecutionTimeLimit (New-TimeSpan -Hours 6)

Register-ScheduledTask `
	-TaskName $taskName `
	-Action $action `
	-Trigger $trigger `
	-Settings $settings `
	-Description "Tự động lấy sách + audio mới từ EWA về LinguaFlow, push catalog lên GitHub Pages. Log: data/appewa-full/logs" `
	-Force | Out-Null

Get-ScheduledTask -TaskName $taskName | Select-Object TaskName, State |
	Format-List
Write-Output "Đã đăng ký lịch chạy hằng ngày lúc 21:00 (task: $taskName)."
Write-Output "Chạy thử ngay: Start-ScheduledTask -TaskName '$taskName'"

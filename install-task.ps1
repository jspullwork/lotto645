# 매주 추천 번호 텔레그램 알림을 Windows 작업 스케줄러에 등록
# 월~금 매일 지정 시각과 로그온 시 실행 (꺼져 있어 놓친 실행은 켜질 때 실행)
# 실제 발송은 스크립트가 한 주에 한 번만 함
# 사용법: powershell -ExecutionPolicy Bypass -File install-task.ps1 [-At 11:00]
#   삭제: Unregister-ScheduledTask -TaskName "Lotto645 주간 추천 알림" -Confirm:$false
param([string]$At = '11:00')

$name = 'Lotto645 주간 추천 알림'
$dir = $PSScriptRoot
$node = (Get-Command node -ErrorAction Stop).Source

# conhost --headless: 실행할 때 콘솔 창이 뜨지 않게 함
$action = New-ScheduledTaskAction -Execute "$env:SystemRoot\System32\conhost.exe" `
  -Argument "--headless `"$node`" `"$dir\weekly-notify.mjs`"" -WorkingDirectory $dir
$triggers = @(
  (New-ScheduledTaskTrigger -Weekly -DaysOfWeek Monday, Tuesday, Wednesday, Thursday, Friday -At $At),
  (New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME)
)
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
  -ExecutionTimeLimit (New-TimeSpan -Minutes 10)

Register-ScheduledTask -TaskName $name -Action $action -Trigger $triggers -Settings $settings `
  -Description '월~금 중 PC가 켜져 있을 때 주 1회 로또 추천 번호를 텔레그램으로 보냄' -Force | Out-Null
Write-Host "등록 완료: '$name' (월~금 $At, 로그온 시)"

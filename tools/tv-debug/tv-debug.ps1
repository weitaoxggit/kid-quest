# 电视无线调试工具（ADB over Wi-Fi）
# 用途：同一局域网内，通过 adb 无线连接 Android 电视/智慧屏（鸿蒙 ≤4 的 Android 兼容层），
#      完成安装/截图/按键/日志/WebView 调试。
# 安全约束：仅允许连接【局域网私有 IPv4】（10/8、172.16-31/12、192.168/16），
#          拒绝环回/公网/保留地址；本工具不请求任何 URL，只驱动 adb。
#
# 用法（在 PC 上）：
#   powershell -File tools/tv-debug/tv-debug.ps1 help
#   powershell -File tools/tv-debug/tv-debug.ps1 devices
#   powershell -File tools/tv-debug/tv-debug.ps1 connect -Ip 192.168.1.50
#   powershell -File tools/tv-debug/tv-debug.ps1 install -Apk build/out/0.1.0/KidQuest-tv-debug.apk
#   powershell -File tools/tv-debug/tv-debug.ps1 screenshot -Out tv.png
#   powershell -File tools/tv-debug/tv-debug.ps1 key -KeyCode KEYCODE_DPAD_RIGHT
#   powershell -File tools/tv-debug/tv-debug.ps1 logs -Lines 200
#   powershell -File tools/tv-debug/tv-debug.ps1 webview      # chrome://inspect
#   powershell -File tools/tv-debug/tv-debug.ps1 pair -Ip 192.168.1.50 -Port 37000 -Code 123456
#   powershell -File tools/tv-debug/tv-debug.ps1 disconnect

param(
    [Parameter(Position = 0)]
    [string]$Action = 'help',
    [string]$Ip = '',
    [int]$Port = 5555,
    [string]$Apk = '',
    [string]$Out = 'tv-screenshot.png',
    [string]$Code = '',
    [string]$KeyCode = 'KEYCODE_DPAD_CENTER',
    [int]$Lines = 200
)

$ErrorActionPreference = 'Stop'
$Root = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent

function Find-Adb {
    $candidates = @(
        (Join-Path $Root '_drafts\tools\sdk\platform-tools\adb.exe'),
        $env:ADB,
        (Get-Command adb -ErrorAction SilentlyContinue).Source
    )
    foreach ($c in $candidates) {
        if ($c -and (Test-Path $c)) { return $c }
    }
    return $null
}
$Adb = Find-Adb

function Show-Help {
    Write-Host "电视无线调试工具（ADB over Wi-Fi）"
    Write-Host ""
    Write-Host "命令："
    Write-Host "  help                                 显示帮助"
    Write-Host "  devices                              列出已连接设备"
    Write-Host "  connect -Ip 电视IP [-Port 5555]      连接电视（需电视已开启网络调试）"
    Write-Host "  pair -Ip 电视IP -Port 配对端口 -Code 配对码    Android 11+ 无线调试配对"
    Write-Host "  install -Apk 路径                    安装/覆盖安装 APK"
    Write-Host "  screenshot [-Out tv.png]             截屏到 PC"
    Write-Host "  key -KeyCode KEYCODE_DPAD_RIGHT      发送按键（遥控模拟）"
    Write-Host "  logs [-Lines 200]                    导出最近日志（logcat）"
    Write-Host "  webview                              提示用 chrome://inspect 调试 H5（debug 包）"
    Write-Host "  disconnect                           断开所有无线设备"
    Write-Host ""
    Write-Host "常用遥控键码：KEYCODE_DPAD_UP/DOWN/LEFT/RIGHT/CENTER、KEYCODE_BACK、KEYCODE_HOME"
    Write-Host "镜像操作：winget install Genymobile.scrcpy，然后 scrcpy --tcpip=电视IP"
}

function Assert-Adb {
    if (-not $Adb) {
        Write-Host "未找到 adb。可安装 platform-tools，或把 adb 放入 PATH；本项目工具链路径：_drafts/tools/sdk/platform-tools/adb.exe" -ForegroundColor Red
        exit 1
    }
}

function Assert-PrivateIp([string]$ip) {
    if ($ip -notmatch '^\d{1,3}(\.\d{1,3}){3}$') { throw "IP 格式不合法：$ip" }
    $p = $ip.Split('.') | ForEach-Object { [int]$_ }
    foreach ($n in $p) { if ($n -lt 0 -or $n -gt 255) { throw "IP 不合法：$ip" } }
    if ($p[0] -eq 127 -or $p[0] -eq 0) { throw "拒绝环回/保留地址：$ip" }
    $isPrivate = ($p[0] -eq 10) -or
        ($p[0] -eq 192 -and $p[1] -eq 168) -or
        ($p[0] -eq 172 -and $p[1] -ge 16 -and $p[1] -le 31)
    if (-not $isPrivate) { throw "仅允许局域网私有地址（10/172.16-31/192.168）：$ip" }
}

Assert-Adb

switch ($Action.ToLower()) {
    'help' { Show-Help }
    'devices' {
        & $Adb devices -l
    }
    'connect' {
        Assert-PrivateIp $Ip
        & $Adb connect "$Ip`:$Port"
        & $Adb devices -l
    }
    'pair' {
        Assert-PrivateIp $Ip
        if (-not $Code) { throw "需要 -Code 配对码（电视：开发者选项 → 无线调试 → 使用配对码配对）" }
        & $Adb pair "$Ip`:$Port" $Code
    }
    'install' {
        if (-not $Apk) { throw "需要 -Apk 路径" }
        if (-not (Test-Path $Apk)) { throw "APK 不存在：$Apk" }
        $full = (Resolve-Path $Apk).Path
        & $Adb install -r $full
    }
    'screenshot' {
        $full = [System.IO.Path]::GetFullPath((Join-Path (Get-Location) $Out))
        # 二进制输出必须交给 cmd 重定向，PowerShell 直接重定向会损坏 PNG
        $cmdLine = "`"$Adb`" exec-out screencap -p > `"$full`""
        cmd.exe /c $cmdLine
        if (Test-Path $full) {
            Write-Host "截图已保存：$full"
        } else {
            Write-Host "截图失败（设备是否连接？adb devices 查看）" -ForegroundColor Red
        }
    }
    'key' {
        & $Adb shell input keyevent $KeyCode
        Write-Host "已发送按键：$KeyCode"
    }
    'logs' {
        & $Adb logcat -d -t $Lines
    }
    'webview' {
        $pidText = (& $Adb shell pidof com.kidquest.app 2>$null | Out-String).Trim()
        if (-not $pidText) {
            Write-Host "未获取到 com.kidquest.app 进程（应用未运行或设备未连接）" -ForegroundColor Yellow
        } else {
            $appPid = $pidText.Split("`n")[0].Trim()
            & $Adb forward tcp:9222 "localabstract:webview_devtools_remote_$appPid"
            Write-Host "已转发 WebView 调试端口（PID=$appPid）。"
        }
        Write-Host "在 Chrome/Edge 打开 chrome://inspect 即可查看页面与 Console（仅 debug 包开启）。"
    }
    'disconnect' {
        & $Adb disconnect
    }
    default {
        Show-Help
        exit 1
    }
}

# 宝贝闯关 一键构建器 - PowerShell WinForms GUI
# 参考 WaLiAPI build/launcher-gui.ps1 的方案：
#   勾选构建内容（可多选）→ 调用 build/build.ps1 → 子进程输出重定向到日志文件，
#   UI 定时器增量读取日志（不依赖 PowerShell 事件订阅），结束后明确提示成功/失败。
# 自检：powershell -NoProfile -ExecutionPolicy Bypass -File build/launcher-gui.ps1 -SelfTest
#   （不弹窗：校验勾选→参数映射，并真实执行 build.ps1 -Help）

param([switch]$SelfTest, [string]$Snap)

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

# 隐藏宿主控制台窗口
$signature = @'
[DllImport("kernel32.dll")] public static extern IntPtr GetConsoleWindow();
[DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
'@
Add-Type -MemberDefinition $signature -Name ConsoleUtil -Namespace Win32 | Out-Null
[Win32.ConsoleUtil]::ShowWindow([Win32.ConsoleUtil]::GetConsoleWindow(), 0) | Out-Null

$env:NO_COLOR = "1"

# ===== 配置 =====
$Root      = Split-Path $PSScriptRoot -Parent
$BuildPs1  = Join-Path $PSScriptRoot "build.ps1"
$LogFile   = Join-Path $PSScriptRoot ".launcher_build.log"
$OutDir    = Join-Path $PSScriptRoot "out"

foreach ($p in @($BuildPs1, (Join-Path $Root "games\pinyin-td"))) {
    if (-not (Test-Path $p)) {
        [System.Windows.Forms.MessageBox]::Show("未找到：`n$p`n`n仓库挪动位置后请确认目录结构。", "宝贝闯关 构建器") | Out-Null
        exit 1
    }
}

$Version = ""
try { $Version = (Get-Content (Join-Path $Root "package.json") -Raw -Encoding UTF8 | ConvertFrom-Json).version } catch {}

# ===== 状态 =====
$script:Proc          = $null
$script:Finished      = $true
$script:StopRequested = $false
$script:StartAt       = $null
$script:RunMode       = "build"
$script:Offset        = 0
$script:TailBuf       = ""

# ===== 主题 =====
$FontUI    = New-Object System.Drawing.Font("Microsoft YaHei UI", 9.5)
$FontBold  = New-Object System.Drawing.Font("Microsoft YaHei UI", 9.75, [System.Drawing.FontStyle]::Bold)
$FontBig   = New-Object System.Drawing.Font("Microsoft YaHei UI", 11.5, [System.Drawing.FontStyle]::Bold)
$FontTitle = New-Object System.Drawing.Font("Microsoft YaHei UI", 15, [System.Drawing.FontStyle]::Bold)
$FontLog   = New-Object System.Drawing.Font("Consolas", 9)
$C_BG      = [System.Drawing.Color]::FromArgb(245, 246, 248)
$C_Card    = [System.Drawing.Color]::White
$C_Dark    = [System.Drawing.Color]::FromArgb(24, 26, 38)
$C_Accent  = [System.Drawing.Color]::FromArgb(34, 197, 94)
$C_Green   = [System.Drawing.Color]::FromArgb(16, 124, 16)
$C_Red     = [System.Drawing.Color]::FromArgb(209, 52, 56)
$C_Amber   = [System.Drawing.Color]::FromArgb(201, 138, 4)
$C_Text    = [System.Drawing.Color]::FromArgb(51, 51, 51)
$C_Sub     = [System.Drawing.Color]::FromArgb(120, 120, 120)

# ===== 界面 =====
$form = New-Object System.Windows.Forms.Form
$form.Text = "宝贝闯关 一键构建器" + $(if ($Version) { "  v$Version" })
$form.Size = New-Object System.Drawing.Size(760, 860)
$form.MinimumSize = New-Object System.Drawing.Size(680, 720)
$form.StartPosition = "CenterScreen"
$form.BackColor = $C_BG
$form.Font = $FontUI

# 标题栏
$titlePanel = New-Object System.Windows.Forms.Panel
$titlePanel.Dock = "Top"
$titlePanel.Height = 52
$titlePanel.BackColor = $C_Dark
$titleLabel = New-Object System.Windows.Forms.Label
$titleLabel.Text = "宝贝闯关 一键构建器"
$titleLabel.AutoSize = $true
$titleLabel.ForeColor = "White"
$titleLabel.Font = $FontTitle
$titleLabel.Location = New-Object System.Drawing.Point(18, 9)
$titlePanel.Controls.Add($titleLabel)
if ($Version) {
    $verLabel = New-Object System.Windows.Forms.Label
    $verLabel.Text = "v$Version"
    $verLabel.AutoSize = $true
    $verLabel.ForeColor = [System.Drawing.Color]::FromArgb(160, 175, 210)
    $verLabel.Font = $FontUI
    $verLabel.Location = New-Object System.Drawing.Point(300, 18)
    $titlePanel.Controls.Add($verLabel)
}

# 构建内容
$grpTargets = New-Object System.Windows.Forms.GroupBox
$grpTargets.Text = "构建内容（可多选）"
$grpTargets.Dock = "Top"
$grpTargets.Height = 224
$grpTargets.BackColor = $C_Card
$grpTargets.ForeColor = $C_Text
$grpTargets.Font = $FontBold

function New-TargetCheck([string]$text, [int]$y, [bool]$checked) {
    $cb = New-Object System.Windows.Forms.CheckBox
    $cb.Text = $text
    $cb.AutoSize = $true
    $cb.Font = $FontUI
    $cb.ForeColor = $C_Text
    $cb.Location = New-Object System.Drawing.Point(14, $y)
    $cb.Checked = $checked
    $grpTargets.Controls.Add($cb)
    return $cb
}

$cbGame      = New-TargetCheck "构建游戏（Web 产物：大厅 + 三个小游戏）" 24 $true
$cbDesktop   = New-TargetCheck "打包 Windows 免安装版（electron-packager，输出 KidQuest.exe）" 52 $true
$cbInstaller = New-TargetCheck "打包 Windows 安装版（Inno Setup，输出 KidQuest-Setup-<版本>.exe）" 80 $true
$cbTests     = New-TargetCheck "运行测试（31 单测 + 鼠标/遥控双流程冒烟，约 3 分钟）" 108 $true
$cbTv        = New-TargetCheck "打包 TV APK（Android，需 JDK17 + SDK34；见 docs/TV适配与安装指南.md）" 136 $false

$skipCheck = New-Object System.Windows.Forms.CheckBox
$skipCheck.Text = "跳过依赖安装（依赖已就绪时更快）"
$skipCheck.AutoSize = $true
$skipCheck.Font = $FontUI
$skipCheck.ForeColor = $C_Sub
$skipCheck.Location = New-Object System.Drawing.Point(14, 166)
$grpTargets.Controls.Add($skipCheck)

$tipTargets = New-Object System.Windows.Forms.Label
$tipTargets.Text = "提示：免安装版首次需联网下载 Electron（约 110MB，走国内镜像）；安装版用本机 Inno Setup 6 离线编译。"
$tipTargets.AutoSize = $true
$tipTargets.Font = New-Object System.Drawing.Font("Microsoft YaHei UI", 8.25)
$tipTargets.ForeColor = $C_Sub
$tipTargets.Location = New-Object System.Drawing.Point(14, 194)
$grpTargets.Controls.Add($tipTargets)

# 主按钮
$btnStart = New-Object System.Windows.Forms.Button
$btnStart.Text = "▶  开 始 构 建"
$btnStart.Dock = "Top"
$btnStart.Height = 48
$btnStart.BackColor = $C_Accent
$btnStart.ForeColor = "White"
$btnStart.FlatStyle = "Flat"
$btnStart.FlatAppearance.BorderSize = 0
$btnStart.Font = $FontBig
$btnStart.Cursor = "Hand"

# 次要按钮行
$ctrlPanel = New-Object System.Windows.Forms.Panel
$ctrlPanel.Dock = "Top"
$ctrlPanel.Height = 46
$ctrlPanel.BackColor = $C_BG

function New-SecondaryButton($text, $x, $w) {
    $b = New-Object System.Windows.Forms.Button
    $b.Text = $text
    $b.Size = New-Object System.Drawing.Size($w, 32)
    $b.Location = New-Object System.Drawing.Point($x, 7)
    $b.FlatStyle = "Flat"
    $b.FlatAppearance.BorderColor = [System.Drawing.Color]::FromArgb(200, 205, 212)
    $b.BackColor = $C_Card
    $b.Font = $FontUI
    $b.Cursor = "Hand"
    $ctrlPanel.Controls.Add($b)
    return $b
}
$btnStop  = New-SecondaryButton "停 止" 14 84
$btnStop.ForeColor = $C_Red
$btnStop.Enabled = $false
$btnOpen  = New-SecondaryButton "打开产物目录" 106 120
$btnClear = New-SecondaryButton "清空日志" 234 96
$btnClean = New-SecondaryButton "清理缓存" 338 110
$btnClean.ForeColor = $C_Amber

$statusLabel = New-Object System.Windows.Forms.Label
$statusLabel.Text = "● 空闲"
$statusLabel.AutoSize = $true
$statusLabel.ForeColor = $C_Sub
$statusLabel.Font = $FontBold
$statusLabel.Location = New-Object System.Drawing.Point(560, 14)
$ctrlPanel.Controls.Add($statusLabel)

# 进度条
$progress = New-Object System.Windows.Forms.ProgressBar
$progress.Dock = "Top"
$progress.Height = 6
$progress.Style = "Marquee"
$progress.MarqueeAnimationSpeed = 30
$progress.Visible = $false

# 日志区
$logGroup = New-Object System.Windows.Forms.GroupBox
$logGroup.Text = "日志"
$logGroup.Dock = "Fill"
$logGroup.BackColor = $C_Card
$logGroup.ForeColor = $C_Text
$logGroup.Font = $FontBold
$logGroup.Padding = New-Object System.Windows.Forms.Padding(6, 2, 6, 6)
$form.Controls.Add($logGroup)

$logBox = New-Object System.Windows.Forms.TextBox
$logBox.Multiline = $true
$logBox.ReadOnly = $true
$logBox.ScrollBars = "Vertical"
$logBox.Dock = "Fill"
$logBox.Font = $FontLog
$logBox.BorderStyle = "FixedSingle"
$logBox.BackColor = [System.Drawing.Color]::FromArgb(28, 30, 34)
$logBox.ForeColor = [System.Drawing.Color]::FromArgb(212, 212, 212)
$logGroup.Controls.Add($logBox)

# Dock 布局按"从后往前"停靠：按界面自下而上顺序加入
foreach ($c in @($progress, $ctrlPanel, $btnStart, $grpTargets, $titlePanel)) {
    $form.Controls.Add($c)
}

function Add-Log([string]$msg) {
    $logBox.AppendText("[$(Get-Date -Format HH:mm:ss)] $msg`r`n")
    $logBox.SelectionStart = $logBox.TextLength
    $logBox.ScrollToCaret()
}
function Set-Status([string]$text, [System.Drawing.Color]$color) {
    $statusLabel.Text = $text
    $statusLabel.ForeColor = $color
}
function Set-Building([bool]$building) {
    $btnStart.Enabled = -not $building
    $btnStop.Enabled = $building
    $btnClean.Enabled = -not $building
    $cbGame.Enabled = -not $building
    $cbDesktop.Enabled = -not $building
    $cbInstaller.Enabled = -not $building
    $cbTests.Enabled = -not $building
    $cbTv.Enabled = -not $building
    $skipCheck.Enabled = -not $building
    $progress.Visible = $building
}

# ===== 勾选 → 命令行 =====
function Get-BuildArgs {
    $t = @()
    if ($cbGame.Checked)      { $t += "game" }
    if ($cbDesktop.Checked)   { $t += "desktop" }
    if ($cbInstaller.Checked) { $t += "installer" }
    if ($cbTests.Checked)     { $t += "test" }
    if ($cbTv.Checked)        { $t += "tv" }
    if ($t.Count -eq 0) { return "" }
    $a = "-Targets `"$($t -join ',')`""
    if ($skipCheck.Checked) { $a += " -SkipInstall" }
    return $a
}

# ===== 进程与日志 =====
function Invoke-BuildProcess([string]$argLine) {
    $script:Proc = $null
    try {
        $wrapper = Join-Path $PSScriptRoot ".run-build.cmd"
        $content = "@echo off`r`nchcp 65001 >nul`r`npowershell -NoProfile -ExecutionPolicy Bypass -File ""$BuildPs1"" $argLine >> ""$LogFile"" 2>&1`r`n"
        [System.IO.File]::WriteAllText($wrapper, $content, [System.Text.UTF8Encoding]::new($false))

        $psi = New-Object System.Diagnostics.ProcessStartInfo
        $psi.FileName = "cmd.exe"
        $psi.Arguments = "/c `"$wrapper`""
        $psi.WorkingDirectory = $Root
        $psi.UseShellExecute = $false
        $psi.CreateNoWindow = $true
        $script:Proc = [System.Diagnostics.Process]::Start($psi)
        $null = $script:Proc.Handle
        return $true
    } catch {
        Add-Log "启动构建失败: $_"
        return $false
    }
}

function Read-Tail {
    if (-not (Test-Path $LogFile)) { return }
    $offset = $script:Offset
    $fs = $null; $sr = $null; $text = ""
    try {
        $fs = [System.IO.File]::Open($LogFile, [System.IO.FileMode]::Open, [System.IO.FileAccess]::Read, [System.IO.FileShare]::ReadWrite)
        $null = $fs.Seek($offset, [System.IO.SeekOrigin]::Begin)
        $sr = New-Object System.IO.StreamReader($fs, [System.Text.Encoding]::UTF8, $false)
        $text = $sr.ReadToEnd()
        $script:Offset = $fs.Position
    } catch { return }
    finally { if ($sr) { $sr.Dispose() }; if ($fs) { $fs.Dispose() } }
    if ($text.Length -eq 0) { return }

    $raw = ($script:TailBuf + $text) -replace "`r`n", "`n"
    $raw = $raw.Replace("`r", "`n")
    if (-not $raw.EndsWith("`n")) {
        $idx = $raw.LastIndexOf("`n")
        if ($idx -lt 0) { $script:TailBuf = $raw; return }
        $script:TailBuf = $raw.Substring($idx + 1)
        $raw = $raw.Substring(0, $idx + 1)
    } else { $script:TailBuf = "" }
    foreach ($line in $raw.TrimEnd("`n").Split("`n")) {
        if ($line.Trim().Length -gt 0) { Add-Log $line }
    }
}

function Start-Run([string]$argLine, [string]$mode, [string]$statusText, [System.Drawing.Color]$statusColor, [string[]]$headLines) {
    Remove-Item $LogFile -ErrorAction SilentlyContinue
    $script:Offset = 0
    $script:TailBuf = ""
    $script:Finished = $false
    $script:StopRequested = $false
    $script:StartAt = Get-Date
    $script:RunMode = $mode

    if (-not (Invoke-BuildProcess $argLine)) {
        Set-Status "● 启动失败" $C_Red
        Set-Building $false
        return
    }
    Add-Log "────────────────────────────────────────"
    foreach ($line in $headLines) { Add-Log $line }
    Add-Log "进程 PID=$($script:Proc.Id)。结束后这里会明确提示成功或失败。"
    Set-Status $statusText $statusColor
    Set-Building $true
}

function Start-Build {
    $argLine = Get-BuildArgs
    if ([string]::IsNullOrWhiteSpace($argLine)) {
        Add-Log "未勾选任何构建内容，请至少勾选一项。"
        Set-Status "● 未选择" $C_Amber
        return
    }
    Start-Run $argLine "build" "● 构建中..." $C_Green @("开始构建: build.ps1 $argLine")
}

function Start-Clean {
    $r = [System.Windows.Forms.MessageBox]::Show(
        "将删除构建产物以释放磁盘空间：`n`n  · build\out（KidQuest.exe / KidQuest-Setup.exe / APK）`n  · games\pinyin-td\dist（Web 产物）`n`nnode_modules 与源码不受影响；下次构建会重建以上内容。`n`n确认清理吗？",
        "清理构建缓存",
        [System.Windows.Forms.MessageBoxButtons]::OKCancel,
        [System.Windows.Forms.MessageBoxIcon]::Warning)
    if ($r -ne [System.Windows.Forms.DialogResult]::OK) { return }
    Start-Run "-Clean" "clean" "● 清理中..." $C_Amber @("开始清理: build.ps1 -Clean")
}

function Stop-Build {
    if ($script:Proc -and -not $script:Proc.HasExited) {
        $script:StopRequested = $true
        & taskkill /F /T /PID $script:Proc.Id | Out-Null
        Add-Log "已请求中止构建进程树 PID=$($script:Proc.Id)"
    }
}

# UI 定时器：增量读日志 + 检测退出
$timer = New-Object System.Windows.Forms.Timer
$timer.Interval = 200
$timer.Add_Tick({
    Read-Tail
    if ($script:Proc -and -not $script:Finished -and $script:Proc.HasExited) {
        if ($script:TailBuf) { Add-Log $script:TailBuf; $script:TailBuf = "" }
        $script:Finished = $true
        Set-Building $false
        $null = $script:Proc.WaitForExit(3000)
        $rc = $script:Proc.ExitCode
        $elapsed = ""
        if ($script:StartAt) {
            $d = (Get-Date) - $script:StartAt
            $elapsed = "，耗时 $([int]$d.TotalMinutes) 分 $($d.Seconds) 秒"
        }
        if ("$rc" -eq "") {
            try {
                if (Select-String -Path $LogFile -Pattern "全部构建步骤执行完毕" -SimpleMatch -Quiet) { $rc = 0 }
            } catch {}
        }
        if ($script:RunMode -eq "clean") {
            if ($script:StopRequested) {
                Add-Log "[中止] 已手动中止清理$elapsed。"
                Set-Status "● 已中止" $C_Amber
            } elseif ($rc -eq 0) {
                Add-Log "████████████  清理完成  ████████████"
                Add-Log "[完成] 已清理构建产物$elapsed（node_modules 与源码保留）。"
                Set-Status "● 清理完成 ✓$elapsed" $C_Green
            } else {
                Add-Log "[失败] 清理失败，退出码=$rc$elapsed。"
                Set-Status "● 清理失败 ($rc)$elapsed" $C_Red
            }
        } elseif ($script:StopRequested) {
            Add-Log "[中止] 已手动中止构建$elapsed。"
            Set-Status "● 已中止" $C_Amber
        } elseif ($rc -eq 0) {
            Add-Log "████████████  构建成功  ████████████"
            Add-Log "[完成] 全部完成$elapsed！产物在 build\out\$Version\ ，可点击[打开产物目录]查看。"
            Add-Log "   免安装版：双击 KidQuest-win32-x64\启动宝贝闯关.bat 即可给孩子玩。"
            $setupExe = Join-Path (Join-Path $OutDir $Version) "KidQuest-Setup-$Version.exe"
            if (Test-Path $setupExe) {
                Add-Log "   安装版：双击 KidQuest-Setup-$Version.exe 安装（开始菜单/桌面有快捷方式，可在设置中卸载）。"
            }
            Set-Status "● 完成 ✓$elapsed" $C_Green
        } elseif ("$rc" -eq "") {
            Add-Log "[注意] 进程已结束但未看到完成标记（可能被外部终止）$elapsed，产物可能不完整，建议重试。"
            Set-Status "● 异常终止" $C_Amber
        } else {
            Add-Log "[失败] 构建失败，退出码=$rc$elapsed。请在上方日志里搜索“失败/error”定位原因。"
            Set-Status "● 失败 ($rc)$elapsed" $C_Red
        }
    }
})

$btnStart.Add_Click({ Start-Build })
$btnStop.Add_Click({ Stop-Build })
$btnClean.Add_Click({ Start-Clean })
$btnClear.Add_Click({ $logBox.Clear() })
$btnOpen.Add_Click({
    if (-not (Test-Path $OutDir)) { New-Item -ItemType Directory -Path $OutDir | Out-Null }
    Start-Process explorer.exe $OutDir
})

$form.Add_FormClosing({
    if ($script:Proc -and -not $script:Proc.HasExited) {
        $r = [System.Windows.Forms.MessageBox]::Show(
            "构建正在进行中，确定中止并退出吗？", "确认退出",
            [System.Windows.Forms.MessageBoxButtons]::OKCancel)
        if ($r -eq [System.Windows.Forms.DialogResult]::OK) { Stop-Build }
        else { $args[1].Cancel = $true }
    }
})

# ===== 自检（不弹窗）=====
if ($SelfTest) {
    $bad = 0
    function Test-Combo([string]$name, [bool]$g, [bool]$d, [bool]$i, [bool]$t, [bool]$v, [bool]$skip, [string]$expect) {
        $cbGame.Checked = $g; $cbDesktop.Checked = $d; $cbInstaller.Checked = $i; $cbTests.Checked = $t; $cbTv.Checked = $v; $skipCheck.Checked = $skip
        $got = Get-BuildArgs
        if ($got -ceq $expect) { Write-Host "PASS  $name -> '$got'" }
        else { Write-Host "FAIL  $name -> got '$got', expect '$expect'"; return $false }
        return $true
    }
    if (-not (Test-Combo "默认全选" $true $true $true $true $false $false '-Targets "game,desktop,installer,test"')) { $bad++ }
    if (-not (Test-Combo "仅游戏" $true $false $false $false $false $false '-Targets "game"')) { $bad++ }
    if (-not (Test-Combo "仅桌面+跳过安装" $false $true $false $false $false $true '-Targets "desktop" -SkipInstall')) { $bad++ }
    if (-not (Test-Combo "仅安装包" $false $false $true $false $false $false '-Targets "installer"')) { $bad++ }
    if (-not (Test-Combo "桌面+安装包+测试" $false $true $true $true $false $false '-Targets "desktop,installer,test"')) { $bad++ }
    if (-not (Test-Combo "游戏+TV" $true $false $false $false $true $false '-Targets "game,tv"')) { $bad++ }
    if (-not (Test-Combo "全不选应拒绝" $false $false $false $false $false $false '')) { $bad++ }

    Remove-Item $LogFile -ErrorAction SilentlyContinue
    $script:Offset = 0; $script:TailBuf = ""
    if (-not (Invoke-BuildProcess "-Help")) {
        Write-Host "FAIL  构建脚本启动：进程未能创建"; exit 1
    }
    $null = $script:Proc.WaitForExit(60000)
    $rc = $script:Proc.ExitCode
    $logText = ""
    if (Test-Path $LogFile) { $logText = [System.IO.File]::ReadAllText($LogFile, [System.Text.Encoding]::UTF8) }
    if ($rc -eq 0 -and $logText -match "用法") {
        Write-Host "PASS  构建脚本启动（build.ps1 -Help 退出码 0，日志 $($logText.Length) 字符）"
    } else {
        $head = $logText.Substring(0, [Math]::Min(300, $logText.Length))
        Write-Host "FAIL  构建脚本启动：退出码=$rc，日志开头=[$head]"
        $bad++
    }
    if ($bad -gt 0) { Write-Host "SELFTEST-FAIL（$bad 项不通过）"; exit 1 }
    Write-Host "SELFTEST-PASS"
    exit 0
}

# 清理上次日志，避免旧内容滚进日志区
Remove-Item $LogFile -ErrorAction SilentlyContinue
Add-Log "就绪。勾选构建内容后点击[开始构建]，完成后此处会明确提示结果。"
Add-Log "产物位置：build\out\<版本>\KidQuest-win32-x64\KidQuest.exe（免安装，双击即玩）。"
Add-Log "         build\out\<版本>\KidQuest-Setup-<版本>.exe（安装版，开始菜单/桌面快捷方式，可在设置中卸载）。"

# 界面快照模式（无需可见桌面，供自动化验证）
if ($Snap) {
    $form.ShowInTaskbar = $false
    $form.StartPosition = "Manual"
    $form.Location = New-Object System.Drawing.Point(-32000, -32000)
    $form.Show()
    [System.Windows.Forms.Application]::DoEvents()
    Start-Sleep -Milliseconds 600
    [System.Windows.Forms.Application]::DoEvents()
    $form.Refresh()
    $bmp = New-Object System.Drawing.Bitmap($form.Width, $form.Height)
    $form.DrawToBitmap($bmp, (New-Object System.Drawing.Rectangle(0, 0, $form.Width, $form.Height)))
    $bmp.Save($Snap, [System.Drawing.Imaging.ImageFormat]::Png)
    $bmp.Dispose()
    $form.Close()
    Write-Host "SNAP_SAVED $Snap"
    exit 0
}

$timer.Start()
[void]$form.ShowDialog()

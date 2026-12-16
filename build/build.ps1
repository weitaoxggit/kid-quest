
# 宝贝闯关 构建编排脚本（供 GUI 与命令行共用）
# 用法：
#   powershell -NoProfile -ExecutionPolicy Bypass -File build/build.ps1 -Help
#   powershell -NoProfile -ExecutionPolicy Bypass -File build/build.ps1 -Targets "game,desktop,test"
#   powershell -NoProfile -ExecutionPolicy Bypass -File build/build.ps1 -Targets "game" -SkipInstall
#   powershell -NoProfile -ExecutionPolicy Bypass -File build/build.ps1 -Clean
# 目标说明：
#   game      构建游戏 Web 产物（games/pinyin-td/dist）
#   desktop   打包 Windows 免安装版（electron-packager → build/out/<版本>/KidQuest-win32-x64）
#   installer 打 Windows 安装包（Inno Setup → build/out/<版本>/KidQuest-Setup-<版本>.exe）
#   test      运行测试（单元测试 + Playwright 全流程冒烟，自动拉起/关闭 preview 服务）
#   tv        打包 Android TV APK（Capacitor + Gradle）
# 输出标记：全部成功时打印 "全部构建步骤执行完毕"（GUI 用作兜底判定）

param(
    [string]$Targets = "game,desktop",
    [switch]$SkipInstall,
    [switch]$Clean,
    [switch]$Help
)

$ErrorActionPreference = 'Stop'
# 让重定向到日志文件的内容统一为 UTF-8（GUI 按 UTF-8 读取）
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)

$Root     = Split-Path $PSScriptRoot -Parent
$GameDir  = Join-Path $Root "games\pinyin-td"
$ShellDir = Join-Path $Root "shells\desktop"
$OutRoot  = Join-Path $PSScriptRoot "out"
$Version  = "0.1.0"
try { $Version = (Get-Content (Join-Path $Root "package.json") -Raw -Encoding UTF8 | ConvertFrom-Json).version } catch {}
$ElectronMirror = "https://npmmirror.com/mirrors/electron/"
$ElectronZipDir = Join-Path $env:LOCALAPPDATA "electron\Cache"

function Write-Step([string]$msg) { Write-Host ""; Write-Host "==> $msg" -ForegroundColor Cyan }
function Write-Ok([string]$msg) { Write-Host "OK  $msg" -ForegroundColor Green }
function Write-Warn2([string]$msg) { Write-Host "!!  $msg" -ForegroundColor Yellow }

# 计算文件 SHA256（兼容缺失 Microsoft.PowerShell.Utility\Get-FileHash 的精简 Windows PowerShell 环境）
function Get-Sha256Hex([string]$Path) {
    if (Get-Command Get-FileHash -ErrorAction SilentlyContinue) {
        return (Get-FileHash -Algorithm SHA256 -Path $Path).Hash
    }
    $sha = [System.Security.Cryptography.SHA256]::Create()
    $stream = [System.IO.File]::OpenRead($Path)
    try {
        $bytes = $sha.ComputeHash($stream)
        return ([System.BitConverter]::ToString($bytes) -replace '-', '')
    } finally {
        $stream.Dispose()
        $sha.Dispose()
    }
}

# 更新（而不是追加）SHA256SUMS 中某个产物的记录，避免多次构建重复行
function Update-Sums([string]$dir, [string]$name, [string]$hash) {
    $path = Join-Path $dir "SHA256SUMS.txt"
    $lines = @()
    if (Test-Path $path) {
        $lines = @(Get-Content -Path $path | Where-Object { $_ -and ($_ -notmatch [regex]::Escape($name)) })
    }
    $lines += "SHA256  $hash  $name"
    [System.IO.File]::WriteAllText($path, ($lines -join "`r`n") + "`r`n", [System.Text.UTF8Encoding]::new($false))
}

function Show-Help {
    Write-Host "宝贝闯关 构建脚本"
    Write-Host ""
    Write-Host "用法: build.ps1 -Targets <game,desktop,installer,test,tv> [-SkipInstall]"
    Write-Host "      build.ps1 -Clean"
    Write-Host "      build.ps1 -Help"
    Write-Host ""
    Write-Host "目标: game=构建游戏  desktop=打包Windows免安装版  installer=打Windows安装包  test=单元测试+全流程冒烟  tv=打包TV APK"
    Write-Host "产物: build/out/<版本>/KidQuest-win32-x64/KidQuest.exe（免安装）"
    Write-Host "      build/out/<版本>/KidQuest-Setup-<版本>.exe（安装版，需本机 Inno Setup 6）"
    exit 0
}

if ($Help) { Show-Help }

# ---------- 清理 ----------
if ($Clean) {
    Write-Step "清理构建产物"
    $removed = 0
    foreach ($p in @($OutRoot, (Join-Path $GameDir "dist"))) {
        if (Test-Path $p) {
            $size = (Get-ChildItem $p -Recurse -File -ErrorAction SilentlyContinue | Measure-Object Length -Sum).Sum
            Remove-Item $p -Recurse -Force -ErrorAction SilentlyContinue
            $removed += [int64]$size
            Write-Host "已删除: $p"
        }
    }
    Write-Ok ("清理完成，共释放 " + [Math]::Round($removed / 1MB, 1) + " MB（node_modules 与 out 之外的内容不受影响）")
    Write-Host "全部构建步骤执行完毕"
    exit 0
}

# ---------- 预检 ----------
Write-Step "环境预检"
try { $nodeV = (& node -v) } catch { Write-Host "未找到 node，请安装 Node.js 18+"; exit 1 }

# 解析 npm 路径：nvm 环境是 npm.exe，标准安装是 npm.cmd
$NpmExe = $null
try { $NpmExe = (Get-Command npm -ErrorAction Stop).Source } catch {}
if (-not $NpmExe) {
    $nodeDir = Split-Path (Get-Command node).Source
    foreach ($name in @('npm.cmd', 'npm.exe')) {
        $cand = Join-Path $nodeDir $name
        if (Test-Path $cand) { $NpmExe = $cand; break }
    }
}
if (-not $NpmExe) { Write-Host "未找到 npm（已找到 node，但 node 同目录没有 npm.cmd/npm.exe）"; exit 1 }
try { $npmV = (& $NpmExe -v) } catch { Write-Host "npm 无法执行: $NpmExe"; exit 1 }
Write-Host "node $nodeV / npm $npmV ($NpmExe)"
if (-not (Test-Path $GameDir)) { Write-Host "找不到游戏目录: $GameDir"; exit 1 }
if (-not (Test-Path $ShellDir)) { Write-Host "找不到桌面壳目录: $ShellDir"; exit 1 }

$targetList = @($Targets -split '[,;\s]+' | Where-Object { $_ })
if ($targetList.Count -eq 0) { Write-Host "未指定任何构建目标（game/desktop/installer/test/tv）"; exit 1 }
Write-Host ("构建目标: " + ($targetList -join ', '))

function Invoke-Npm([string[]]$npmArgs, [string]$workDir) {
    Push-Location $workDir
    try {
        & $NpmExe @npmArgs
        if ($LASTEXITCODE -ne 0) { throw ("npm " + ($npmArgs -join ' ') + " 失败（退出码 " + $LASTEXITCODE + "）") }
    } finally { Pop-Location }
}

function Ensure-GameDeps {
    if ($SkipInstall) { return }
    if (-not (Test-Path (Join-Path $GameDir "node_modules"))) {
        Write-Step "安装游戏依赖（首次较慢）"
        Invoke-Npm @("install", "--no-fund", "--no-audit") $GameDir
    }
}

function Build-Game {
    Ensure-GameDeps
    Write-Step "构建游戏 Web 产物"
    Invoke-Npm @("run", "build") $GameDir
    Write-Ok "游戏产物: $GameDir\dist"
}

# ---------- 构建游戏 ----------
if ($targetList -contains "game") { Build-Game }

# desktop / test / tv 依赖游戏产物（源码比 dist 更新时也自动重建）
function Test-GameDistStale([string]$distIndex) {
    if (-not (Test-Path $distIndex)) { return $true }
    $distTime = (Get-Item $distIndex).LastWriteTimeUtc
    foreach ($watch in @((Join-Path $GameDir "index.html"), (Join-Path $GameDir "src"), (Join-Path $GameDir "public"))) {
        if (-not (Test-Path $watch)) { continue }
        $item = Get-Item $watch
        if (-not $item.PSIsContainer) {
            if ($item.LastWriteTimeUtc -gt $distTime) { return $true }
        } else {
            $newer = Get-ChildItem $watch -Recurse -File -ErrorAction SilentlyContinue | Where-Object { $_.LastWriteTimeUtc -gt $distTime } | Select-Object -First 1
            if ($newer) { return $true }
        }
    }
    return $false
}

$gameDist = Join-Path $GameDir "dist"
$gameDistIndex = Join-Path $gameDist "index.html"
if (($targetList -contains "desktop") -or ($targetList -contains "installer") -or ($targetList -contains "test") -or ($targetList -contains "tv")) {
    if (Test-GameDistStale $gameDistIndex) {
        Write-Warn2 "游戏产物缺失或源码已更新，先重新构建游戏"
        Build-Game
    }
}

# ---------- 打包 Android TV APK ----------
function Resolve-AndroidToolchain {
    # 优先使用项目内便携工具链（_drafts/tools，不入库），其次环境变量
    $jdk = $null
    $jdkCandidates = @()
    $localJdkRoot = Join-Path $Root "_drafts\tools\jdk17"
    if (Test-Path $localJdkRoot) {
        $jdkCandidates += (Get-ChildItem $localJdkRoot -Directory -ErrorAction SilentlyContinue | ForEach-Object { $_.FullName })
    }
    if ($env:JAVA_HOME) { $jdkCandidates += $env:JAVA_HOME }
    foreach ($cand in $jdkCandidates) {
        $javaExe = Join-Path $cand "bin\java.exe"
        if (-not (Test-Path $javaExe)) { continue }
        # java -version 输出到 stderr，$ErrorActionPreference=Stop 会把它当异常，需局部放宽
        $savedEap = $ErrorActionPreference
        $ErrorActionPreference = 'Continue'
        try {
            $verText = (& $javaExe -version 2>&1 | Out-String)
        } finally {
            $ErrorActionPreference = $savedEap
        }
        if ($verText -match 'version "(\d+)' -and [int]$Matches[1] -ge 17) { $jdk = $cand; break }
    }
    $sdk = $null
    $sdkCandidates = @()
    if ($env:ANDROID_HOME) { $sdkCandidates += $env:ANDROID_HOME }
    if ($env:ANDROID_SDK_ROOT) { $sdkCandidates += $env:ANDROID_SDK_ROOT }
    $sdkCandidates += (Join-Path $Root "_drafts\tools\sdk")
    foreach ($cand in $sdkCandidates) {
        if (Test-Path (Join-Path $cand "platforms\android-34")) { $sdk = $cand; break }
    }
    if (-not $jdk) { throw "未找到 JDK 17+（可设置 JAVA_HOME，或放到 _drafts/tools/jdk17/）。详见 docs/TV适配与安装指南.md" }
    if (-not $sdk) { throw "未找到 Android SDK（platforms/android-34；可设置 ANDROID_HOME，或放到 _drafts/tools/sdk）" }
    return @{ Jdk = $jdk; Sdk = $sdk }
}

if ($targetList -contains "tv") {
    Write-Step "打包 Android TV APK（Capacitor）"
    $tvDir = Join-Path $Root "shells\tv"
    $tvAndroid = Join-Path $tvDir "android"
    if (-not (Test-Path $tvDir)) { throw "缺少 shells/tv 工程" }

    if (-not $SkipInstall -and -not (Test-Path (Join-Path $tvDir "node_modules"))) {
        Write-Step "安装 TV 壳依赖（Capacitor）"
        Invoke-Npm @("install") $tvDir
    }
    if (-not (Test-Path $tvAndroid)) {
        Write-Step "生成 Android 工程（cap add android）"
        Push-Location $tvDir
        try {
            & (Join-Path $tvDir "node_modules\.bin\cap.cmd") "add" "android"
            if ($LASTEXITCODE -ne 0) { throw "cap add android 失败" }
        } finally { Pop-Location }
    }

    $tc = Resolve-AndroidToolchain
    Write-Host "JDK : $($tc.Jdk)"
    Write-Host "SDK : $($tc.Sdk)"
    $env:JAVA_HOME = $tc.Jdk
    $env:ANDROID_HOME = $tc.Sdk
    $env:ANDROID_SDK_ROOT = $tc.Sdk
    # local.properties：sdk.dir 需要正斜杠
    $lpPath = Join-Path $tvAndroid "local.properties"
    [System.IO.File]::WriteAllText($lpPath, "sdk.dir=" + ($tc.Sdk -replace '\\', '/') + "`n", [System.Text.UTF8Encoding]::new($false))

    Write-Step "同步 Web 产物到 Android（cap sync）"
    Push-Location $tvDir
    try {
        & (Join-Path $tvDir "node_modules\.bin\cap.cmd") "sync" "android"
        if ($LASTEXITCODE -ne 0) { throw "cap sync android 失败" }
    } finally { Pop-Location }

    Write-Step "Gradle assembleDebug（首次会下载 Gradle 与依赖）"
    Push-Location $tvAndroid
    try {
        & (Join-Path $tvAndroid "gradlew.bat") "assembleDebug" "--no-daemon"
        if ($LASTEXITCODE -ne 0) { throw "Gradle 构建失败（退出码 $LASTEXITCODE）" }
    } finally { Pop-Location }

    $apkSrc = Join-Path $tvAndroid "app\build\outputs\apk\debug\app-debug.apk"
    if (-not (Test-Path $apkSrc)) { throw "未找到 APK：$apkSrc" }
    $outVersionDir = Join-Path $OutRoot $Version
    New-Item -ItemType Directory -Force -Path $outVersionDir | Out-Null
    $apkDst = Join-Path $outVersionDir "KidQuest-tv-debug.apk"
    Copy-Item $apkSrc $apkDst -Force
    $hash = Get-Sha256Hex $apkDst
    Update-Sums $outVersionDir "KidQuest-tv-debug.apk" $hash
    Write-Ok "TV APK: $apkDst"
    Write-Host "      体积: $([Math]::Round((Get-Item $apkDst).Length / 1MB, 1)) MB"
    Write-Host "      S65 安装：U 盘根目录 → 全部应用 > 媒体中心 > U 盘 > 点击安装"
}

# ---------- 打包 Windows 免安装版 ----------
function Build-Desktop {
    Write-Step "打包 Windows 免安装版（electron-packager）"
    if (-not $SkipInstall -and -not (Test-Path (Join-Path $ShellDir "node_modules"))) {
        Write-Step "安装桌面壳依赖（Electron，走国内镜像）"
        $env:ELECTRON_MIRROR = $ElectronMirror
        Invoke-Npm @("install") $ShellDir
    }
    $packager = Join-Path $ShellDir "node_modules\.bin\electron-packager.cmd"
    if (-not (Test-Path $packager)) { throw "未找到 electron-packager，请在 shells/desktop 执行 npm install -D @electron/packager" }

    $electronVersion = (Get-Content (Join-Path $ShellDir "node_modules\electron\package.json") -Raw | ConvertFrom-Json).version
    $env:ELECTRON_MIRROR = $ElectronMirror
    $outVersionDir = Join-Path $OutRoot $Version
    New-Item -ItemType Directory -Force -Path $outVersionDir | Out-Null

    # ---------- 语音答题 sidecar（本地识别，离线） ----------
    $asrStage = Join-Path $OutRoot ".stage\asr"
    $asrSidecar = Join-Path $Root "tools\asr\sidecar.mjs"
    $asrModel = Join-Path $Root "spikes\asr-bench\models\sherpa-onnx-streaming-zipformer-zh-14M-2023-02-23"
    $sherpaReal = Get-ChildItem (Join-Path $Root "node_modules\.pnpm") -Directory -Filter "sherpa-onnx-node@*" -ErrorAction SilentlyContinue | Select-Object -First 1
    $extraResources = @("--extra-resource=$gameDist")
    if ((Test-Path $asrSidecar) -and $sherpaReal -and (Test-Path $asrModel)) {
        Write-Step "准备语音答题 sidecar（sherpa-onnx + 中文模型）"
        if (Test-Path $asrStage) { Remove-Item -Recurse -Force $asrStage }
        New-Item -ItemType Directory -Force -Path (Join-Path $asrStage "node_modules") | Out-Null
        Copy-Item $asrSidecar (Join-Path $asrStage "sidecar.mjs")
        $sherpaDep = Join-Path $sherpaReal.FullName "node_modules"
        Copy-Item (Join-Path $sherpaDep "sherpa-onnx-node") (Join-Path $asrStage "node_modules") -Recurse
        $winPkg = Resolve-Path (Join-Path $sherpaDep "sherpa-onnx-win-x64") -ErrorAction SilentlyContinue
        if ($winPkg) { Copy-Item $winPkg.Path (Join-Path $asrStage "node_modules") -Recurse }
        $wsPkg = Join-Path $Root "spikes\asr-bench\node_modules\ws"
        if (Test-Path $wsPkg) { Copy-Item $wsPkg (Join-Path $asrStage "node_modules") -Recurse }
        '{ "name": "kidquest-asr", "private": true }' | Set-Content -Path (Join-Path $asrStage "package.json") -Encoding UTF8
        $modelDst = Join-Path $asrStage "models\sherpa-onnx-streaming-zipformer-zh-14M-2023-02-23"
        New-Item -ItemType Directory -Force -Path $modelDst | Out-Null
        foreach ($f in @("encoder-epoch-99-avg-1.onnx", "decoder-epoch-99-avg-1.onnx", "joiner-epoch-99-avg-1.onnx", "tokens.txt")) {
            Copy-Item (Join-Path $asrModel $f) (Join-Path $modelDst $f)
        }
        $extraResources += "--extra-resource=$asrStage"
    } elseif ((Test-Path (Join-Path $asrStage "node_modules\sherpa-onnx-node")) -and (Test-Path (Join-Path $asrStage "models"))) {
        Write-Step "复用已缓存的语音答题 sidecar（更新 sidecar.mjs）"
        if (Test-Path $asrSidecar) { Copy-Item $asrSidecar (Join-Path $asrStage "sidecar.mjs") -Force }
        $extraResources += "--extra-resource=$asrStage"
    } else {
        Write-Warning "未找到 ASR 依赖/模型，本次不打包语音答题（游戏仍可点按作答）"
    }

    $pkgArgs = @(
        $ShellDir,
        "KidQuest",
        "--platform=win32",
        "--arch=x64",
        "--out=$outVersionDir",
        "--overwrite",
        "--asar",
        "--electron-version=$electronVersion",
        "--app-version=$Version",
        "--app-copyright=kid-quest"
    ) + $extraResources
    if (Test-Path $ElectronZipDir) {
        # electron 的缓存 zip 在哈希子目录下，packager 需要的是 zip 所在目录
        $zip = Get-ChildItem $ElectronZipDir -Recurse -Filter "electron-v$electronVersion-win32-x64.zip" -ErrorAction SilentlyContinue | Select-Object -First 1
        if ($zip) { $pkgArgs += "--electron-zip-dir=$($zip.DirectoryName)" }
    }
    & $packager @pkgArgs
    if ($LASTEXITCODE -ne 0) { throw "electron-packager 失败（退出码 $LASTEXITCODE）" }

    $appDir = Join-Path $outVersionDir "KidQuest-win32-x64"
    $exe = Join-Path $appDir "KidQuest.exe"
    if (-not (Test-Path $exe)) { throw "打包完成但未找到 $exe" }

    # 一键启动脚本（放在 exe 同级）
    $launcher = "@echo off`r`nchcp 65001 >nul`r`ncd /d `"%~dp0`"`r`nstart `"`" `"KidQuest.exe`"`r`n"
    [System.IO.File]::WriteAllText((Join-Path $appDir "启动宝贝闯关.bat"), $launcher, [System.Text.UTF8Encoding]::new($false))

    # 校验和
    $hash = Get-Sha256Hex $exe
    Update-Sums $outVersionDir "KidQuest.exe" $hash

    Write-Ok "桌面版产物: $appDir"
    Write-Host "      启动: $appDir\启动宝贝闯关.bat"
    Write-Host "      体积: $([Math]::Round((Get-ChildItem $appDir -Recurse -File | Measure-Object Length -Sum).Sum / 1MB, 1)) MB"
}

if ($targetList -contains "desktop") { Build-Desktop }

# ---------- 打包 Windows 安装版（Inno Setup） ----------
function Resolve-InnoCompiler {
    $candidates = @()
    try { $candidates += (Get-Command ISCC.exe -ErrorAction Stop).Source } catch {}
    foreach ($base in @(${env:ProgramFiles(x86)}, $env:ProgramFiles)) {
        if ($base) { $candidates += (Join-Path $base "Inno Setup 6\ISCC.exe") }
    }
    $localRoot = Join-Path $Root "_drafts\tools\innosetup"
    if (Test-Path $localRoot) {
        $candidates += (Get-ChildItem $localRoot -Recurse -Filter "ISCC.exe" -ErrorAction SilentlyContinue | ForEach-Object { $_.FullName })
    }
    # 注册表兜底（安装到非默认目录时也能找到）
    foreach ($key in @(
        'HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\Inno Setup 6_is1',
        'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\Inno Setup 6_is1',
        'HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\Inno Setup 6_is1')) {
        try {
            $loc = (Get-ItemProperty $key -ErrorAction Stop).InstallLocation
            if ($loc) { $candidates += (Join-Path $loc "ISCC.exe") }
        } catch {}
    }
    foreach ($cand in $candidates) {
        if ($cand -and (Test-Path $cand)) { return $cand }
    }
    throw "未找到 Inno Setup 6 编译器 ISCC.exe。请安装 Inno Setup 6（https://jrsoftware.org/isdl.php），或解压到 _drafts/tools/innosetup。"
}

function Test-DesktopStale([string]$appDir) {
    $exePath = Join-Path $appDir "KidQuest.exe"
    $resDistIndex = Join-Path $appDir "resources\dist\index.html"
    $appAsar = Join-Path $appDir "resources\app.asar"
    if (-not (Test-Path $exePath) -or -not (Test-Path $resDistIndex) -or -not (Test-Path $appAsar)) { return $true }
    $distIndexTime = (Get-Item $gameDistIndex).LastWriteTimeUtc
    if ($distIndexTime -gt (Get-Item $resDistIndex).LastWriteTimeUtc) { return $true }
    $asarTime = (Get-Item $appAsar).LastWriteTimeUtc
    foreach ($shellFile in @((Join-Path $ShellDir "main.cjs"), (Join-Path $ShellDir "preload.cjs"), (Join-Path $ShellDir "package.json"))) {
        if ((Test-Path $shellFile) -and ((Get-Item $shellFile).LastWriteTimeUtc -gt $asarTime)) { return $true }
    }
    return $false
}

function Build-Installer {
    $iss = Join-Path $PSScriptRoot "installer.iss"
    if (-not (Test-Path $iss)) { throw "缺少安装包脚本: $iss" }

    # 安装包直接复用免安装版目录；缺失或源码/dist 更新时先重新打包桌面版
    $appDir = Join-Path (Join-Path $OutRoot $Version) "KidQuest-win32-x64"
    if (Test-DesktopStale $appDir) {
        Write-Warn2 "免安装版缺失或游戏/桌面壳已更新，先重新打包桌面版"
        Build-Desktop
    }
    if (-not (Test-Path (Join-Path $appDir "KidQuest.exe"))) { throw "免安装版打包失败，无法生成安装包" }

    $iscc = Resolve-InnoCompiler
    Write-Step "编译 Windows 安装包（Inno Setup，简体中文向导）"
    Write-Host "ISCC: $iscc"
    & $iscc "/DAppVersion=$Version" $iss
    if ($LASTEXITCODE -ne 0) { throw "ISCC 编译失败（退出码 $LASTEXITCODE）" }

    $setup = Join-Path (Join-Path $OutRoot $Version) "KidQuest-Setup-$Version.exe"
    if (-not (Test-Path $setup)) { throw "编译完成但未找到 $setup" }
    $hash = Get-Sha256Hex $setup
    Update-Sums (Join-Path $OutRoot $Version) "KidQuest-Setup-$Version.exe" $hash

    Write-Ok "安装包: $setup"
    Write-Host "      体积: $([Math]::Round((Get-Item $setup).Length / 1MB, 1)) MB"
    Write-Host "      安装: 双击 → 按当前用户装到 %LOCALAPPDATA%\Programs\KidQuest（无需管理员）"
    Write-Host "      卸载: 设置 > 应用 > 已安装的应用 > 宝贝闯关"
}

if ($targetList -contains "installer") { Build-Installer }

# ---------- 测试 ----------
if ($targetList -contains "test") {
    Write-Step "运行单元测试"
    Invoke-Npm @("run", "test") $GameDir
    Write-Ok "单元测试通过"

    Write-Step "运行全流程冒烟（Playwright + 系统 Edge）"
    $preview = Start-Process -FilePath "cmd.exe" -ArgumentList "/c", "npm run preview -- --host 127.0.0.1 --port 4173" -WorkingDirectory $GameDir -WindowStyle Hidden -PassThru
    try {
        $ready = $false
        for ($i = 0; $i -lt 40; $i++) {
            Start-Sleep -Milliseconds 500
            try {
                $r = Invoke-WebRequest -Uri "http://127.0.0.1:4173/" -UseBasicParsing -TimeoutSec 2
                if ($r.StatusCode -eq 200) { $ready = $true; break }
            } catch {}
        }
        if (-not $ready) { throw "preview 服务未就绪（4173 端口）" }
        Push-Location $GameDir
        try {
            $e2eUrl = "http://127.0.0.1:4173/?e2e"
            Write-Host "→ v5 M1 核心流程验收（v5-verify.mjs）"
            & node "e2e/v5-verify.mjs" $e2eUrl
            if ($LASTEXITCODE -ne 0) { throw "v5 M1 验收失败（退出码 $LASTEXITCODE）" }
            Write-Host "→ v5 M2 拼读/声调/象形字验收（v5-m2-verify.mjs）"
            & node "e2e/v5-m2-verify.mjs" $e2eUrl
            if ($LASTEXITCODE -ne 0) { throw "v5 M2 验收失败（退出码 $LASTEXITCODE）" }
            Write-Host "→ v5 M3 数数/形状/多模态验收（v5-m3-verify.mjs）"
            & node "e2e/v5-m3-verify.mjs" $e2eUrl
            if ($LASTEXITCODE -ne 0) { throw "v5 M3 验收失败（退出码 $LASTEXITCODE）" }
            Write-Host "→ v5 离线硬件链路与全 6 关交互完整性审计（v5-usability-audit.mjs）"
            & node "e2e/v5-usability-audit.mjs" $e2eUrl
            if ($LASTEXITCODE -ne 0) { throw "v5 交互完整性审计失败（退出码 $LASTEXITCODE）" }
        } finally { Pop-Location }
        Write-Ok "冒烟测试通过"
    } finally {
        if ($preview -and -not $preview.HasExited) {
            & taskkill /F /T /PID $preview.Id 2>$null | Out-Null
        }
    }
}

Write-Host ""
Write-Host "全部构建步骤执行完毕" -ForegroundColor Green
exit 0

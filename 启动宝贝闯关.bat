@echo off
chcp 65001 >nul
cd /d "%~dp0shells\desktop"
if not exist "node_modules\electron\dist\electron.exe" (
  echo [提示] 首次运行需要安装 Electron，请先执行：
  echo   cd shells\desktop
  echo   set ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/
  echo   npm install
  pause
  exit /b 1
)
start "" "node_modules\electron\dist\electron.exe" .

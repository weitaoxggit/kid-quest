@echo off
chcp 65001 >nul
cd /d "%~dp0games\pinyin-td"
echo [1/2] 构建游戏（输出 games\pinyin-td\dist）...
call npm run build
if errorlevel 1 (
  echo 构建失败，请检查上方输出。
  pause
  exit /b 1
)
echo [2/2] 启动桌面版...
cd /d "%~dp0shells\desktop"
start "" "node_modules\electron\dist\electron.exe" .

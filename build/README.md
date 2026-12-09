# build/ 一键构建器

参考 WaLiAPI 的 `build/launcher-gui.ps1` 方案：**PowerShell WinForms GUI + 构建编排脚本 + 日志文件轮询**（不依赖事件回调，完成检测走退出码 + 完成标记双保险）。

## 使用

**双击 `build/启动构建.bat`**（或根目录 `一键构建.bat`）打开图形界面：

- 勾选构建内容（可多选）：
  - **构建游戏**：`games/pinyin-td` 的 Web 产物（dist）
  - **打包 Windows 免安装版**：electron-packager → `build/out/<版本>/KidQuest-win32-x64/KidQuest.exe`
  - **打包 Windows 安装版**：Inno Setup → `build/out/<版本>/KidQuest-Setup-<版本>.exe`（简体中文向导、按用户安装免 UAC、开始菜单/桌面快捷方式、可卸载）
  - **运行测试**：31 个单元测试 + 鼠标全流程 + TV 遥控键盘全流程（自动拉起/关闭 preview 服务）
  - **打包 TV APK**：Capacitor + Gradle → `build/out/<版本>/KidQuest-tv-debug.apk`（需 JDK17 + SDK34，构建器自动探测 `_drafts/tools`）
- 「跳过依赖安装」：依赖已就绪时加速重复构建
- 按钮：开始构建 / 停止（杀进程树）/ 打开产物目录 / 清空日志 / 清理缓存（删 out + dist，保留 node_modules）
- 日志实时滚动；结束后明确提示成功/失败与耗时

产物：

```
build/out/<版本>/
├── KidQuest-win32-x64/
│   ├── KidQuest.exe
│   └── 启动宝贝闯关.bat        ← 免安装：给孩子双击这个
├── KidQuest-Setup-<版本>.exe   ← 安装版：双击安装（开始菜单/桌面快捷方式）
├── KidQuest-tv-debug.apk       ← U 盘装电视（见 docs/TV适配与安装指南.md）
└── SHA256SUMS.txt
```

> 安装版直接复用免安装版目录编译，两者内容一致。仅勾选「安装版」而免安装版缺失时，构建器会先自动打包免安装版。
> 编译安装包需要本机有 **Inno Setup 6**（自动探测 `Program Files (x86)`、注册表与 `_drafts/tools/innosetup`，编译过程不联网）。

## 命令行

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File build/build.ps1 -Help
powershell -NoProfile -ExecutionPolicy Bypass -File build/build.ps1 -Targets "game,desktop,installer,test"
powershell -NoProfile -ExecutionPolicy Bypass -File build/build.ps1 -Targets "installer" -SkipInstall
powershell -NoProfile -ExecutionPolicy Bypass -File build/build.ps1 -Targets "game,tv"
powershell -NoProfile -ExecutionPolicy Bypass -File build/build.ps1 -Targets "game" -SkipInstall
powershell -NoProfile -ExecutionPolicy Bypass -File build/build.ps1 -Clean
```

## 自检

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File build/launcher-gui.ps1 -SelfTest
# 校验勾选→参数映射（7 组）+ 真实执行 build.ps1 -Help；退出码 0 = 通过
```

## 实现要点

- **npm 路径解析**：兼容 nvm（`npm.exe`）与标准安装（`npm.cmd`），不写死路径。
- **Electron 离线打包**：优先复用 `%LOCALAPPDATA%\electron\Cache\**\electron-v<ver>-win32-x64.zip`（--electron-zip-dir 指向其所在目录）；缺失时走 `ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/`。
- **安装包编译**：`build/installer.iss` 复用免安装版目录，用本机 Inno Setup 6 的 `ISCC.exe` 离线编译；语言文件 `build/innosetup/ChineseSimplified.isl` 随仓库提供（来自 Inno Setup 官方 issrc）。按用户安装（`PrivilegesRequired=lowest`，免 UAC），装到 `%LOCALAPPDATA%\Programs\KidQuest`。
- **无桌面环境验证**：GUI 支持 `-Snap <png>`，`Show()` 到屏幕外后用 `DrawToBitmap` 截图（CI/远程会话可用）。
- **日志编码**：构建脚本设置 UTF-8 控制台输出，GUI 按 UTF-8 增量读取。
- 路径与目标全部相对脚本推导（不写死本机绝对路径），仓库移动后无需改配置。

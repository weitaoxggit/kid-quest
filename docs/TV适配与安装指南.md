# 智能电视（Android APK）适配与安装指南

- 目标设备：**华为智慧屏 S65**（鸿蒙 2/3/4，可 U 盘安装 APK）优先；兼顾小米/TCL 等安卓电视
- 交付形态：`shells/tv`（Capacitor Android WebView 壳 + 游戏 Web 产物，横屏全屏）
- 当前状态：APK 构建链路已打通（JDK17 + Android SDK 34 + Gradle 8.2.1，国内镜像），待 S65 实机验证

## 一、构建 APK

### 方式 A：一键构建器（推荐）

1. 双击根目录 `一键构建.bat`
2. 勾选「打包 TV APK（Android）」
3. 产物：`build/out/<版本>/KidQuest-tv-debug.apk`

首次构建需要工具链（构建器会自动探测以下位置）：

| 依赖 | 版本 | 放置位置（本机已就绪） |
|---|---|---|
| JDK | 17+ | `_drafts/tools/jdk17/jdk-17.0.21.1+2` |
| Android SDK | platform 34 / build-tools 34.0.0 / platform-tools | `_drafts/tools/sdk` |
| Gradle | 8.2.1（wrapper 自动经腾讯镜像下载） | `shells/tv/android/gradle/wrapper` |

> `_drafts/` 不入库：换机后需重新下载工具链，或自行安装 JDK17 + Android SDK 并设置 `JAVA_HOME` / `ANDROID_HOME`。

### 方式 B：命令行

```bash
cd shells/tv
npm install
npx cap sync android          # 把 games/pinyin-td/dist 同步进 android assets
cd android
# 需 JAVA_HOME=JDK17、ANDROID_HOME/ANDROID_SDK_ROOT 指向 SDK
gradlew.bat assembleDebug
# 产物：app/build/outputs/apk/debug/app-debug.apk
```

## 二、安装到电视

### 华为智慧屏 S65（鸿蒙 ≤4）

1. 把 `KidQuest-tv-debug.apk` 拷到 **U 盘根目录**（不要放中文子目录）
2. U 盘插入电视 USB 口
3. 电视：`全部应用 > 媒体中心 > U 盘 > 文件` → 点击 APK 安装
4. 首次启动如提示「未知来源」，允许安装即可

> 鸿蒙 5 起限制第三方应用安装，APK 路线失效（远期需 ArkTS 壳或上架华为应用市场）。

### 小米/TCL 等安卓电视

U 盘安装或「当贝市场」均可；部分机型需在设置里打开「允许安装未知来源应用」。

## 三、电视端交互（遥控器）

游戏已支持纯遥控操作（`e2e/tv-input.mjs` 全流程验证）：

| 遥控键 | 游戏内行为 |
|---|---|
| 方向键 ←→↑↓ | 大厅选卡片；答题选项移动；翻牌选卡；拼图选块/移动块 |
| 确认（OK） | 进入游戏；作答；翻牌；拼图 **拾取/放下**（放下时自动吸附） |
| 返回（Back） | 拼图/翻牌返回大厅（ESC 同效）；答题中返回等同暂停 |
| 数字键（部分遥控） | 答题时直接选 1/2/3 |

体感（摄像头）与语音（麦克风）为**增强**输入，未接入电视运行时前默认关闭；S65 的磁吸摄像头/麦克风对第三方 APK 的可用性需实机验证（见第五节）。

## 四、S65 实机测试清单（M5 验收）

| # | 项 | 期望 | 备注 |
|---|---|---|---|
| 1 | U 盘安装 | 安装成功、桌面出现「宝贝闯关」 | 鸿蒙版本 ≤4 |
| 2 | 启动 | 横屏全屏、无状态栏/导航栏 | 沉浸式 + 常亮已实现 |
| 3 | 遥控导航 | 大厅 → 三游戏 → 返回，全部可用 | 焦点框可见 |
| 4 | 答题 | TTS 有声音、选项可移动确认 | 电视音量/音频输出 |
| 5 | 拼图 | 遥控拾取/移动/放下吸附 | 每块 ≤30 步内 |
| 6 | 性能 | 动画流畅（≥30fps 主观） / 加载 <10s | 低端盒子注意 |
| 7 | 存档 | 退出重进星星保留 | WebView localStorage |
| 8 | 摄像头 | `getUserMedia` 是否可用/授权 | 磁吸摄像头，第三方 APK 存疑 |
| 9 | 麦克风 | 录音权限、语音输入可用性 | 遥控语音键属系统级，APK 未必可读 |
| 10 | 稳定性 | 连续玩 15 分钟无崩溃/黑屏 | 观察内存 |

## 五、已知风险与对策

| 风险 | 影响 | 对策 |
|---|---|---|
| 鸿蒙 5 禁用 APK | 新电视无法安装 | 远期 ArkTS WebView 壳 / 上架；现阶段锁定 ≤4 |
| maven.google.com 不可达 | Gradle 构建失败 | 已配置阿里云 google/central 镜像 + 腾讯 Gradle 镜像 |
| WebView 版本较旧 | 渲染/音频异常 | minSdk 22；实测后可提高 target；必要时提示升级 |
| 磁吸摄像头/麦克风权限 | 体感/语音不可用 | 属增强功能；点按+遥控为基座，不影响可玩性 |
| 存储空间小 | 安装失败 | APK 约 20-30MB（含 3.2MB 语音），无额外下载 |

## 六、代码位置

- 壳工程：`shells/tv/`（`capacitor.config.json`、`android/`）
- 关键适配：
  - `android/app/src/main/AndroidManifest.xml`：`sensorLandscape`、CAMERA/RECORD_AUDIO、无触摸屏兼容
  - `android/.../MainActivity.java`：沉浸式全屏 + 常亮；debug 包开启 WebView 远程调试
  - `android/build.gradle`：阿里云 Maven 镜像
  - `android/gradle/wrapper/gradle-wrapper.properties`：腾讯 Gradle 镜像
- 遥控输入：`games/pinyin-td/src/games/ui/QuizOverlay.ts`、`MemoryMatchScene.ts`、`ShapePuzzleScene.ts`
- 遥控自动化测试：`games/pinyin-td/e2e/tv-input.mjs`
- **无线调试/管理通道**：`tools/tv-debug/`（详见 `docs/TV调试通道调研.md`）

## 七、无线调试（ADB over Wi-Fi）

电视与 PC 同一局域网时可免 U 盘：

```powershell
tools\tv-debug\电视调试.bat devices
tools\tv-debug\电视调试.bat connect -Ip <电视IP>
tools\tv-debug\电视调试.bat install -Apk build/out/0.1.0/KidQuest-tv-debug.apk
tools\tv-debug\电视调试.bat screenshot -Out tv.png
tools\tv-debug\电视调试.bat key -KeyCode KEYCODE_DPAD_RIGHT
tools\tv-debug\电视调试.bat logs
tools\tv-debug\电视调试.bat webview   # chrome://inspect
```

前提：电视开发者选项里打开网络调试（ADB）。若鸿蒙未开放，使用「智慧屏 App 推送安装」+ 应用内管理桥方案（见调研文档）。

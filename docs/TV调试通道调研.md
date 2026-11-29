# 智能电视无线调试与管理通道调研

- 日期：2026-11-29
- 目标：电视（优先华为智慧屏 S65）与 PC 之间建立**无线**调试/管理通道，替代反复插 U 盘
- 结论状态：通道方案已定，工具已落地，S65 实机待验证

## 一、结论（TL;DR）

1. **首选 ADB over Wi-Fi**：若 S65 开发者选项提供「网络调试/USB 调试」，PC 同局域网 `adb connect <电视IP>:5555` 即可安装、截图、发遥控按键、看日志；配合 **scrcpy** 可实时镜像+鼠标操控。开源成熟，零自研成本。
2. **若厂商封闭（鸿蒙可能的限制）**：华为官方「智慧屏 App 推送安装」（同 WiFi + 同账号）可解决**安装**；但**调试**能力受限。
3. **长期推荐自建「应用内局域网管理桥」**：因为我们自己控制 APK，可在 App 内嵌轻量 HTTP/WebSocket 服务（PIN 配对），实现远程按键、截图、日志、热更新（PC→TV 推送）。不依赖厂商开发者选项，跨电视品牌一致。
4. 投屏（Miracast / 华为 Cast+）只能看画面，不能控制或安装，仅作演示辅助。

## 二、方案对比

| 方案 | 能做什么 | 前提 | S65 可行性 |
|---|---|---|---|
| **ADB over Wi-Fi（5555）** | 安装/卸载、input keyevent、screencap、logcat、WebView inspect、scrcpy 镜像 | 电视开发者选项开启网络调试；同局域网 | 待实测（鸿蒙可能隐藏/关闭） |
| **ADB 无线调试配对（Android 11+）** | 同上，无需先插线 | 系统设置里有「无线调试 + 配对码」 | 取决于鸿蒙 Android 兼容层版本 |
| **HDC over TCP（hdc tconn，默认 8710）** | HarmonyOS 原生应用安装/调试 | DevEco/HDC 工具链、电视 HDC 调试开关 | 需实测；对 Android APK 帮助有限 |
| **厂商推送安装（智慧屏 App / 华为分享）** | 仅安装 APK（同 WiFi + 同账号） | EMUI8+/HarmonyOS 2+ | ✅ 官方支持，作为安装兜底 |
| **应用内 LAN 管理桥（自研）** | 远程按键、截图、日志、版本/资源热更新、配置下发 | 只需 APK 运行（debug/开发者模式） | ✅ 不依赖系统开关 |
| **投屏（Miracast/Cast+）** | 实时看画面（可能带音频） | Windows 无线显示/华为多屏协同 | ✅ 仅演示，不可控 |

## 三、开源项目清单（可作为依赖或参考）

| 项目 | 许可证 | 用途 | 备注 |
|---|---|---|---|
| [scrcpy](https://github.com/Genymobile/scrcpy) | Apache-2.0 | 通过 ADB 镜像+键鼠控制 Android 设备 | 支持无线：`scrcpy --tcpip=<IP>` |
| [escrcpy](https://github.com/viarotel-org/escrcpy) | Apache-2.0 | scrcpy 的 Electron GUI：无线 ADB、局域网自动发现、多设备、批量安装/截图 | 省命令行，适合日常 |
| [QtScrcpy](https://github.com/barry-ran/QtScrcpy) | Apache-2.0 | 另一套 scrcpy GUI（Qt） | 多设备群控 |
| [ws-scrcpy](https://github.com/NetrisTV/ws-scrcpy) | MIT | 浏览器里用 scrcpy | 远程协助场景 |
| [@devicefarmer/adbkit](https://github.com/DeviceFarmer/adbkit) | Apache-2.0 | Node.js 实现 ADB 协议，可编程 | 做自动化/管理端 |
| [uiautomator2](https://github.com/openatx/uiautomator2) | MIT | Android UI 自动化（点击/读控件） | TV 遥控回归测试 |
| [Appium](https://github.com/appium/appium) | Apache-2.0 | 跨平台自动化框架 | 重，按需 |
| [eruda](https://github.com/liriliri/eruda) | MIT | H5 内置调试面板（Console/网络/元素） | 可做「家长模式长按唤出」的现场诊断 |
| [vConsole](https://github.com/Tencent/vConsole) | MIT | 同类 H5 调试面板 | 微信生态常用 |
| [OpenHarmony hdc](https://gitee.com/openharmony/developtools_hdc) | Apache-2.0 | HarmonyOS 设备连接工具 | `hdc tconn <ip>:<port>` 可无线 |
| [Obtainium](https://github.com/ImranR98/Obtainium) | Apache-2.0 | 从源地址追踪并更新 APK 的客户端 | 「应用自更新」思路参考 |
| [F-Droid](https://gitlab.com/fdroid/fdroidclient) | GPL-3.0 | 开源应用商店/更新机制 | 参考索引+校验设计 |
| [miniserve](https://github.com/svenstaro/miniserve) | MIT | 一条命令起局域网文件服务 | 分发/更新包托管 |

## 四、已落地：PC 端无线调试工具（ADB 路线）

`tools/tv-debug/`（`电视调试.bat` 双击可用）：

```text
devices                     列出设备
connect -Ip 192.168.1.50    无线连接（默认 5555）
pair -Ip ... -Port ... -Code ...   Android 11 无线调试配对
install -Apk build/out/0.1.0/KidQuest-tv-debug.apk
screenshot -Out tv.png      截屏
key -KeyCode KEYCODE_DPAD_RIGHT   模拟遥控按键
logs -Lines 200             导出日志
webview                     转发 WebView 调试端口 → chrome://inspect
disconnect
```

实现要点（安全）：
- adb 自动定位：`_drafts/tools/sdk/platform-tools/adb.exe` → `$env:ADB` → PATH；
- **仅允许私有 LAN IPv4**（10/8、172.16-31/12、192.168/16），拒绝环回/公网/保留地址；
- 工具不请求任何 URL，只驱动 adb（不涉及服务端任意 URL 拉取）；
- APK 的 **debug 包**已开启 `WebView.setWebContentsDebuggingEnabled(true)`，release 不开启。

镜像操作（可选）：

```powershell
winget install Genymobile.scrcpy
scrcpy --tcpip=192.168.1.50 -m 1024 --stay-awake
# 或使用 GUI：winget install viarotel-org.escrcpy（项目名以 winget 搜索为准）
```

## 五、S65 实机验证步骤（约 10 分钟）

1. 电视与 PC 连**同一路由器/同一网段**（电视有线、PC WiFi 也可以）。
2. 电视开启开发者模式：`设置 → 关于 → 版本号连点 7 次`（不同鸿蒙版本入口略有差异），进「开发者选项」打开 **USB 调试 / 网络调试 / HDC 调试**（有哪个开哪个）。
3. 电视查 IP：`设置 → 网络 → 当前网络详情`。
4. PC 执行：
   ```powershell
   cd D:\Workspace\py\llm_work\kid-quest
   tools\tv-debug\电视调试.bat devices
   tools\tv-debug\电视调试.bat connect -Ip <电视IP>
   ```
   - 若提示需要配对码（Android 11+）：电视「无线调试 → 使用配对码配对」，用 `pair` 命令。
5. 无线安装：`install -Apk build/out/0.1.0/KidQuest-tv-debug.apk`
6. 遥控验证：`key -KeyCode KEYCODE_DPAD_RIGHT` 等；截屏 `screenshot` 留证。
7. H5 调试：应用运行后执行 `webview`，PC Chrome 打开 `chrome://inspect`。
8. 若第 4 步连接失败（鸿蒙未开放 adb）：记录错误；改用「智慧屏 App 推送安装」，并进入 P1（应用内管理桥）。

## 六、P1 设计：应用内 LAN 管理桥（不依赖厂商开关）

> 触发条件：S65 实测 ADB 不可用，或需要跨品牌统一管理。

- **形态**：debug/开发者模式 APK 内置一个局域网服务（Ktor/NanoHTTPD 或原生 ServerSocket），只绑定局域网接口。
- **配对与安全**：
  - 电视端显示 6 位 PIN；PC 提交 PIN 换取会话 token（HMAC，限时）；
  - 仅接受私有网段来源；请求限速；连续失败锁定；
  - 日志脱敏；release 构建默认关闭，仅开发者模式开启（家长 PIN 二次确认）。
- **能力**：
  - `POST /control`：遥控键事件（DPAD/OK/BACK）、重启 Activity、清缓存；
  - `GET /status`：版本、FPS、WebView 是否 ready、存储占用；
  - `GET /screenshot`：WebView 绘制截图（无需录屏权限）；
  - `POST /update`：上传新 dist.zip（或整包 APK），SHA256 校验 + 版本比较 + 原子切换 + 失败回滚；
  - `GET /logs`：滚动日志（最近 N 条，环形缓冲）。
- **更新策略**：PC 端（复用 `tools/tv-debug` 扩展 `push-update`）→ 电视下载/接收 → 校验 → 切换；**不做电视侧任意 URL 下载**（符合「服务端请求 URL 仅 http/https 且拒绝私网/环回」的安全约束，PC→TV 单向推送）。
- **参考实现**：参考 `@devicefarmer/adbkit` 的协议设计、Obtainium 的版本/校验思路；Android 端可用 NanoHTTPD（MIT）或 WebSocket（Java-WebSocket，Apache-2.0）。

## 七、风险与限制

| 风险 | 说明 | 对策 |
|---|---|---|
| 鸿蒙未开放 ADB/HDC | 第三方 APK 调试能力受限 | 官方推送安装兜底 + P1 应用内桥 |
| 无线调试重启失效 | 部分电视重启后关闭 5555 | 重新开启；或 P1 桥自启动 |
| 调试端口暴露 | 同网段他人可连 | 仅 debug 包 + PIN + 限速 + 可关闭 |
| release 包无 WebView 调试 | 线上问题难查 | 内置 eruda（家长模式长按唤出）+ 日志上传（可选） |
| 鸿蒙 5 禁装 APK | 通道整体失效 | 远期 ArkTS 壳/上架，另行评估 |

## 八、相关文件

- 工具：`tools/tv-debug/tv-debug.ps1`、`电视调试.bat`
- APK 壳：`shells/tv/android/.../MainActivity.java`（debug 下开启 WebView 调试）
- 安装/键位/测试清单：`docs/TV适配与安装指南.md`
- 构建：`build/build.ps1 -Targets tv` / 一键构建器 GUI

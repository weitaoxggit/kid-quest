# 宝贝闯关（Quest 版）幼儿免鼠标「听→读→动」与手势调优/退出机制设计规格

- 日期：2026-12-07
- 状态：已确认，进入实施阶段
- 适用范围：`games/pinyin-td/src/quest/`、`shells/desktop/`
- 前置参考：[`docs/2026-11-29-体验优化记录.md`](../../2026-11-29-%E4%BD%93%E9%AA%8C%E4%BC%98%E5%8C%96%E8%AE%B0%E5%BD%95.md)、[`docs/superpowers/specs/2026-12-06-kid-quest-redesign-design.md`](2026-12-06-kid-quest-redesign-design.md)

---

## 1. 问题诊断与设计目标

当前默认入口 [`src/quest/main.ts`](../../../games/pinyin-td/src/quest/main.ts) 存在四类核心阻塞问题：
1. **无退出应用入口**：桌面全屏壳 [`shells/desktop/main.cjs`](../../../shells/desktop/main.cjs) 无标题栏与退出桥，大厅 [`LobbyScreen.ts`](../../../games/pinyin-td/src/quest/ui/LobbyScreen.ts) 顶栏无退出按钮；子页面返回按钮尺寸仅 `56×56px`（低于幼儿 2cm / 76px 最小触控标准），握拳返回无视觉进度反馈。
2. **手势在桌面版不可用且未沿用响应度调优**：
   - `shells/desktop/main.cjs` 静态服务器缺少 `.wasm`（`application/wasm`）等 MIME 类型，阻塞 MediaPipe WASM 加载；`main.ts` 吞掉 `onState('error')` 报错。
   - `main.ts` 未按配置自启手势、未传 `preview` 摄像头预览窗、游戏内看不到手势状态。
   - 新版删除了旧版 [`GestureCursor.ts`](../../../games/pinyin-td/src/app/motion/GestureCursor.ts) 调优好的 55ms 速度预测、92% 映射区 + 可调增益、目标磁吸、按尺寸自适应停留进度环（440/580/760ms）、420ms 丢手缓冲、移动防误触、左右甩手与握拳进度条；且 [`InputRouter.ts`](../../../games/pinyin-td/src/quest/input/InputRouter.ts) 光标改用抖动的食指尖 `pointer` 而非稳定的中指根 `palm`。
3. **动态视觉引导不明显**：光标仅为静态 `34×34px` 小圆点，卡片插画静止无反馈，5 个游戏缺少针对幼儿的「动起来的手势示范图标」。
4. **未形成免鼠标「听→读→手跟着动」闭环**：悬停不读题、ASR 跟读需要用鼠标点小按钮才触发。

目标：让 4–6 岁不识字、不会用鼠标的幼儿在打开软件后，**自动开启摄像头手势与语音引导**，通过明显的会动图标、大目标防误触退出/返回与免点击语音+手势并行闭环顺畅游玩。

---

## 2. 核心设计方案

### 2.1 全端退出与大号防误触返回
- **桌面安全退出桥**：新增 `shells/desktop/preload.cjs`（保持 `contextIsolation: true`、`nodeIntegration: false`），通过 `contextBridge` 暴露 `window.kidDesktop = { isDesktop: true, quitApp: () => ipcRenderer.invoke('kidquest:quit') }`。`shells/desktop/main.cjs` 监听 `kidquest:quit`，销毁 `asrChild` 并调用 `app.quit()`；同时修复静态服务 MIME 表（补充 `.wasm`、`'.mjs'`、`'.task'`、`'.tflite'`、`'.ttf'`）。
- **网页/TV 端退出兜底**：非桌面环境优先调用 Capacitor `App.exitApp()` 或 `document.exitFullscreen()`，并展示温和提示浮层。
- **大厅右上角退出大按钮（防幼儿误触）**：[`LobbyScreen.ts`](../../../games/pinyin-td/src/quest/ui/LobbyScreen.ts) 顶栏加入 ≥ `76×76px` 显眼的珊瑚红「退出」按钮（带门图标与明显文字）；触发后弹出二次确认框（带语音“要离开豆豆岛了吗？” + 绿色大按钮「继续玩」+「确认退出」），家长设置面板内也提供直接「退出应用」按钮。
- **游戏与选关页大号返回 + 握拳进度条**：全局 `.quest-circle-btn` 最小尺寸提升至 `76×76px`（返回按钮改为更明显的胶囊大图标 `76px` 高），顶部新增全局握拳返回动态进度条（`.quest-fist-bar`，1.1s 满格）。

### 2.2 高响应度手势系统（`QuestGestureCursor` + `InputRouter` + `SaveStore`）
- **存档字段扩展（`SaveStore.ts`）**：
  - `defaultQuestSave()` 默认 `gestureOn: true`，新增 `gestureGain: 1.3 | 1.7 | 2.1`（默认 `1.7`，兼容迁移旧版 `v1/v2` 与缺失字段的 `v3`）。
  - 家长设置中心支持实时切换手势开关与灵敏度（`稳 1.3` / `刚好 1.7` / `快 2.1`）。
- **定位点与增益分离（`InputRouter.ts`）**：
  - `InputRouter` 支持 `setGain(gain)`，默认 `1.7`；`pointerMove` / `pinch` / `steer` 使用稳定的掌心中指根 `frame.palm`（映射中心 92% 区域 `0.04..0.96`）；`trace` 仍使用精细食指尖 `frame.pointer`（给汉字描红）。
  - 新增 `fistProgress` 实时状态反馈与 `swipe` 左右挥手防抖事件，供大厅与选关页切换主题/卡片焦点。
- **新建 `QuestGestureCursor.ts`**：
  - 60fps `rAF` 平滑插值（`SMOOTH = 0.7`）+ `55ms` 速度预测（`speed > 0.18` 时生效）。
  - 目标磁吸（扫描可见的 `button, [data-seed], [data-gesture-target]`，大卡片 24% / 小按钮 44%，快速划过降为 45% 强度，半径 `112px`）。
  - 自适应停留进度环：移动速度 `> 0.5` 不计时；停稳后按元素面积自动选择 **`440ms / 580ms / 760ms`**，触发冷却 `460ms`，同点重触发需移动 `34px`；丢手缓冲 **`420ms`** 不闪烁。
  - **悬停即聚焦 + 自动报幕**：光标落到元素上时添加 `.is-gesture-hover` 弹跳发光，并派发自定义 `quest:gesture-hover` 事件，让大厅与选关页在不依赖鼠标 `mouseenter` 的前提下自动朗读卡片名称（带 2.5s 防刷屏去重）。
- **全页面手势自启、状态可见与实时小窗（`src/quest/main.ts`）**：
  - 启动时若 `save.gestureOn !== false` 自动延迟 `350ms` 启动 `HandTracker`，并将实时 `.quest-cam-preview` 小窗（含镜像画面 + 绿色骨架 + 指尖光点 + 状态徽章 + 关闭按钮）挂载在全局非遮挡角落。
  - 任何错误（无摄像头/被拒/加载失败）均通过顶部柔和胶囊提示条反馈，并允许在任意页面通过全局手势状态胶囊查看/重开。

### 2.3 幼儿专属「明显动起来」图标与场景动态手势示范
- **超大魔法小手光标（`84×84px`）**：带有脉动光环、居中手掌/星光图标、顺时针彩色环形停留进度圈 + 中文倒计时标签（“停一下就选中”），捏合瞬间触发星星扩散动画。
- **卡片与按钮动效**：`cartoonArt` 内的卡通形象增加待机轻柔浮摇；选中的卡片整卡放大并有明显跳动小手徽标；所有可点击大按钮增加按压回弹与高亮脉冲。
- **新建 `GestureCoachBadge.ts`（场景动态手势示范组件）**：
  - 针对 5 个场景渲染**纯图形会动的小手引导动画**（开场展示 4.5s，或孩子闲置 6s 未作答时自动呼出提示），同时配合豆豆语音：
    - `defense`（花园拼合）：两张卡片轮流发光 + 动效小手“捏合拖到一起”。
    - `slice`（果园切音果）：小手沿弧线左右快速挥砍 + 光剑拖尾示范。
    - `hanzi`（汉字描红）：发光食指沿当前下一笔画方向从起点向终点循环滑动示范（同步支持合并偏旁与空中描红）。
    - `catch`（云朵接接乐）：小车替换为独立可爱卡通怪兽 SVG（替代 emoji `🦖`），配动态左右平移小手；接住/打喷嚏均有放大表情动画。
    - `tone`（数字与声调过山车）：放大左下角手掌骨架镜至 `180×140px`；数数题旁展示动态伸手指图案；声调题在轨道上增加**随手掌高度实时上下移动的彩虹跟随球**与循环滑行示范星。

### 2.4 免鼠标「听 → 读 → 手跟着动」全自动闭环
- 大厅/选关卡片：手势光标悬停 ≥ `180ms` 或键盘切换焦点时自动语音播报关卡/主题名。
- 场景内闲置守护：进入题目播报完后，若 6.5 秒内无操作，温和重播一次目标读音并点亮动态手势示范。
- **免点击语音识别（ASR）并行**：在 `GardenDefenseScene` 中，当本地 `sherpa-onnx` ASR 可用时，题目播报后自动开启一轮倾听（并亮起跳动声波麦克风大图标“🎤 直接读出来试试！”），孩子大声读出答案即可直接触发合体；若识别未命中或无 ASR 服务，全程不阻塞手势、点按和遥控操作。

---

## 3. 测试与验收标准
1. `tsc --noEmit` 零错误。
2. Vitest 单元测试覆盖：Desktop 退出桥与确认弹层、SaveStore 默认 `gestureOn: true` 与 `gestureGain` 迁移、`InputRouter` 92% 映射/增益/swipe/fistProgress、`QuestGestureCursor` 磁吸/预测/自适应停留/420ms 丢手防抖/悬停语音、`GestureCoachBadge` 各场景示范与闲置呼出、`GardenDefenseScene` 自动 ASR 倾听与无阻塞清理。
3. Playwright 端到端检验（`e2e/quest-verify.mjs` 含退出确认弹层、模拟手势悬停触发磁吸与点击、5 大场景完整截图与 0 控制台报错、0 HTTP 404）。
4. 实际构建 `games/pinyin-td/dist` 并通过 `electron-packager` / Electron 桌面版启动验证无加载错误且 `.wasm` MIME 正确。

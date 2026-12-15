# v5 豆豆黏土岛 · M1 实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 交付 v5 框架、黏土岛地图、喂咕噜样板关（3 档内容）、贴纸册、家长区基础功能，并归档旧代码。

**Architecture:** 在 `games/pinyin-td/src/v5/` 下用 PixiJS v8 实现单画布应用，设计分辨率固定为 1920×1080，按 contain 缩放；学习逻辑（Mastery/Scaffold）和几何逻辑（Layout/Drag）写成纯函数，方便单测；素材通过 `public/assets/v5/manifest.json` 统一加载。

**Tech Stack:** TypeScript 5、PixiJS 8、Vite 5、Vitest 1（jsdom）、Playwright（Edge）、sharp（仅构建期素材处理）。

## Global Constraints
- 运行时零网络依赖；所有素材都放在 `public/assets/v5/`，路径相对 `import.meta.env.BASE_URL`。
- 零文字 UI：画布上的文字只允许拼音字母和汉字这类学习内容。
- 可交互对象 ≥ 160 设计像素；与屏幕边缘保持 ≥ 48px。
- 不出现红叉、倒计时和失败画面。
- 不新增运行时依赖；`sharp` 只作为 devDependency 用于素材脚本。
- 禁止合并 master，禁止强推。

---

### Task 1: 归档旧代码并切换入口
**Files:** 将 `src/{app,kid,game,games,ui,data,utils,types}` 和 `src/quest` 中 v3 闭包以外的文件移入 `_archive/pinyin-td-src/`；修改 `src/main.ts`、`vite.config.ts`、`vitest.config.ts`、`tsconfig.json`（清理旧别名）。
- [ ] 用依赖遍历脚本确认 v3 只依赖 `quest/{audio/AudioDirector,audio/audio-manifest,core/AppShell,core/SaveStore,input/GesturePrimitives,input/VoiceAsrBridge}`
- [ ] 移动文件；`main.ts` 默认启动 v5，`?v3` 进入 v3
- [ ] `npm run type-check && npm test` 通过 → commit

### Task 2: 素材管线
**Files:** `scripts/v5-fetch-fluent.mjs`（下载 Fluent 3D 物品图）、`scripts/v5-process-art.mjs`（用 sharp 对 AI 图抠色键 + 裁边 + 输出 WebP）、`public/assets/v5/**`、`public/assets/v5/manifest.json`、`CREDITS.md`。
- [ ] 生成 AI 黏土素材：岛屿地图背景、野餐地背景、豆豆（idle/cheer/point）、咕噜（idle/open/chew/happy/shake）、HUD 图标（home/book/gear）、6 个关卡图标、饼干底、贴纸 ×6
- [ ] 抠图并压缩，单张 ≤ 400KB，总量 ≤ 8MB
- [ ] 生成配音 `tools/tts/manifest-v5.csv` → `public/audio/tts-v5/*.mp3`
- [ ] commit

### Task 3: 核心框架（Tween / Layout / SceneManager / Assets / Save）
**Interfaces（Produces）:**
- `tween(target, props, { duration, ease, delay }) : Promise<void>`，`Ease.{linear,outBack,outQuad,inOutSine,outElastic}`
- `computeLayout(viewW, viewH) : { scale, offsetX, offsetY }`（DESIGN_W=1920，DESIGN_H=1080）
- `SceneManager.go(scene: V5Scene)`；`interface V5Scene { root: Container; enter(): void|Promise<void>; exit(): void; update?(dt:number): void }`
- `loadSave() : V5Save`，`writeSave(s)`，`V5Save { version:1, ageBand:'3-4'|'4-5'|'5-6', soundOn, musicOn, mastery: Record<string, {box:number, seen:number, last:number}>, stickers:string[], levelStars: Record<string, number> }`
- [ ] 先写单测（缓动端点、Layout 缩放、存档损坏回退）→ 实现 → 通过 → commit

### Task 4: 学习引擎（Mastery / Scaffold / content）
**Interfaces:**
- `pickSession(items: LearnItem[], mastery, opts:{ size:number; now:number }) : LearnItem[]`
- `recordAnswer(mastery, id, { correct:boolean; hinted:boolean; now:number }) : void`
- `currentTier(items, mastery) : 1|2|3`（档位解锁规则：≥70% 的项盒号 ≥2）
- `class Scaffold { miss(): 'retry'|'highlight'|'demo'; reset(); }`，`class IdleTimer(ms, cb){ poke(); stop(); }`
- [ ] 单测覆盖：优先薄弱项、无重复、盒号上下限、档位推进、阶梯顺序 → 实现 → commit

### Task 5: 音频与 UI 组件（Voice / Sfx / ClayButton / Hud / DragController / Fx / HandHint）
- `Voice.play(id, fallbackText) : Promise<void>`（新播放会打断旧播放；音频缺失时用 speechSynthesis 兜底，静默失败）
- `Sfx.play('pop'|'boing'|'chew'|'sparkle'|'tap'|'whoosh'|'burp'|'xylo')`
- `makeDraggable(sprite, { targets, magnetRadius, onDrop(target|null) })`；纯函数 `nearestTarget(point, targets, radius)`
- [ ] 为 `nearestTarget` 写单测 → 实现 → commit

### Task 6: 地图、贴纸册、家长区
- [ ] MapScene：背景 + 6 个关卡点（1 个开放，其余 5 个隐在云雾里）+ 豆豆 + 小手提示 + 点击彩蛋
- [ ] StickerBookScene：6×2 格，已获得的贴纸弹入
- [ ] ParentScene：长按齿轮 3 秒进入；可设置年龄段、声音、重置进度
- [ ] commit

### Task 7: 喂咕噜样板关
- [ ] 回合流程、拖拽磁吸、喂对/喂错动画、三级提示、空闲提醒、5 题结算、发贴纸动画
- [ ] 暴露测试钩子 `window.__v5`（`scene`、`feedTarget()`、`dropOn(id)`），只在 `import.meta.env.DEV` 或 `?e2e` 下启用
- [ ] commit

### Task 8: 验证
- [ ] `npm run type-check`、`npm run lint`、`npm test`、`npm run build:desktop`
- [ ] `e2e/v5-shot.mjs`：在 1280×720 与 1920×1080 下截图，并断言零控制台错误、零 404
- [ ] 人工查看截图并调整视觉 → commit → push 分支

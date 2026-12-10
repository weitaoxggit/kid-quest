# 本地验证报告 · 豆豆岛 v3 收口加固：离线零 404、全 15 模板单测、家长门禁与 v3/v2 Playwright E2E 对齐

- **Task ID**: `2026-12-10-v3-hardening-and-e2e`
- **分支 / Commit**: `feat/v3-pixi-overhaul` @ `307d4d3`（契约目标分支：`feat/v3-pixi-overhaul`）
- **总体结论**: **PASS**
- **执行时间**: 2026-12-10T01:57:40.063Z → 2026-12-10T02:00:03.644Z

## 验证步骤明细

| ID | 步骤名称 | 必需 | 结果 | 耗时 | 命令 |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `typecheck` | TypeScript 严格类型检查 | 是 | **PASS** | 3.5s | `npm run type-check` |
| `lint` | ESLint 语法与规则检查 | 是 | **PASS** | 3.5s | `npm run lint` |
| `unit-all` | 全量单元测试（含 v3 全 15 模板、家长门禁、HandEngine 无摄像头降级与离线零 404） | 是 | **PASS** | 4.9s | `npx vitest run` |
| `build-desktop` | 桌面/TV 相对路径生产构建（--base=./） | 是 | **PASS** | 20.5s | `npm run build:desktop` |
| `e2e-v3` | 可选：v3 专用 Playwright E2E（5岛/宠物屋/家长长按/5代表关卡/1080p+720p/零404） | 可选 | **PASS** | 16.4s | `node e2e/v3-verify.mjs` |
| `sync-fluent-icons` | 可选：同步离线 Microsoft Fluent 3D 图标（MIT） | 可选 | **SKIP** | 0.0s | `node scripts/sync-visual-assets.mjs` |
| `desktop-package` | 可选：打包 Windows 桌面版并运行全链路测试（含已对齐 /?v2 的 quest-verify.mjs） | 可选 | **FAIL** | 94.8s | `powershell -NoProfile -ExecutionPolicy Bypass -File build/build.ps1 -Targets "game,desktop,test" -SkipInstall` |

## 失败日志摘录

### `desktop-package` (可选：打包 Windows 桌面版并运行全链路测试（含已对齐 /?v2 的 quest-verify.mjs）)

```text
...(truncated)...
computing gzip size...
[2mdist/[22m[32mindex.html                                   [39m[1m[2m    0.60 kB[22m[1m[22m[2m │ gzip:   0.47 kB[22m
[2mdist/[22m[32massets/ttf/ZCOOLKuaiLe-Regular-CvIfguNK.ttf  [39m[1m[2m1,514.97 kB[22m[1m[22m
[2mdist/[22m[35massets/css/main-BgoQioEI.css                 [39m[1m[2m   16.75 kB[22m[1m[22m[2m │ gzip:   4.16 kB[22m
[2mdist/[22m[35massets/css/main-DP-j81lG.css                 [39m[1m[2m   21.04 kB[22m[1m[22m[2m │ gzip:   4.90 kB[22m
[2mdist/[22m[35massets/css/design-r_uOy_TS.css               [39m[1m[2m   37.23 kB[22m[1m[22m[2m │ gzip:   8.89 kB[22m
[2mdist/[22m[35massets/css/kid-Bax0lGgx.css                  [39m[1m[2m   60.48 kB[22m[1m[22m[2m │ gzip:  12.36 kB[22m
[2mdist/[22m[36massets/js/index-CoccZb56.js                  [39m[1m[2m    3.14 kB[22m[1m[22m[2m │ gzip:   1.44 kB[22m
[2mdist/[22m[36massets/js/HandTracker-Btcm6EVx.js            [39m[1m[2m    7.78 kB[22m[1m[22m[2m │ gzip:   3.04 kB[22m
[2mdist/[22m[36massets/js/masterpiece-kivS5gcf.js            [39m[1m[2m   11.64 kB[22m[1m[22m[2m │ gzip:   4.06 kB[22m
[2mdist/[22m[36massets/js/VoiceAsrBridge-Dgh26X3s.js         [39m[1m[2m   28.81 kB[22m[1m[22m[2m │ gzip:   8.41 kB[22m
[2mdist/[22m[36massets/js/hanzi-CND5lD5W.js                  [39m[1m[2m   36.85 kB[22m[1m[22m[2m │ gzip:  10.65 kB[22m
[2mdist/[22m[36massets/js/KidQuestApp-BS0EvWwU.js            [39m[1m[2m   95.57 kB[22m[1m[22m[2m │ gzip:  27.67 kB[22m
[2mdist/[22m[36massets/js/main-D6vj3Zq1.js                   [39m[1m[2m  102.30 kB[22m[1m[22m[2m │ gzip:  29.98 kB[22m
[2mdist/[22m[36massets/js/phaserBoot-CYcBoh_U.js             [39m[1m[2m  114.20 kB[22m[1m[22m[2m │ gzip:  30.52 kB[22m
[2mdist/[22m[36massets/js/main-CsTdxC4R.js                   [39m[1m[2m  130.52 kB[22m[1m[22m[2m │ gzip:  37.06 kB[22m
[2mdist/[22m[36massets/js/vendor-4nnfh1Nv.js                 [39m[1m[2m  136.23 kB[22m[1m[22m[2m │ gzip:  39.76 kB[22m
[2mdist/[22m[36massets/js/main-QUIAgqX-.js                   [39m[1m[2m  163.93 kB[22m[1m[22m[2m │ gzip:  47.84 kB[22m
[2mdist/[22m[36massets/js/three-BrPRD3ff.js                  [39m[1m[2m  531.66 kB[22m[1m[22m[2m │ gzip: 128.67 kB[22m
[2mdist/[22m[36massets/js/phaser-ByLfXN1v.js                 [39m[1m[33m1,187.88 kB[39m[22m[2m │ gzip: 315.24 kB[22m
[32m✓ built in 47.70s[39m
OK  游戏产物: D:\Workspace\py\llm_work\kid-quest\games\pinyin-td\dist

==> 打包 Windows 免安装版（electron-packager）

==> 复用已缓存的语音答题 sidecar（更新 sidecar.mjs）
Packaging app for platform win32 x64 using electron v33.4.11
Wrote new app to: D:\Workspace\py\llm_work\kid-quest\build\out\0.5.0\KidQuest-win32-x64

[1m[33m[plugin:vite:reporter][39m[22m [33m[plugin vite:reporter] 
(!) D:/Workspace/py/llm_work/kid-quest/games/pinyin-td/src/app/voice.ts is dynamically imported by D:/Workspace/py/llm_work/kid-quest/games/pinyin-td/src/app/views/HomeView.ts, D:/Workspace/py/llm_work/kid-quest/games/pinyin-td/src/app/views/HomeView.ts but also statically imported by D:/Workspace/py/llm_work/kid-quest/games/pinyin-td/src/app/KidQuestApp.ts, D:/Workspace/py/llm_work/kid-quest/games/pinyin-td/src/app/effects.ts, D:/Workspace/py/llm_work/kid-quest/games/pinyin-td/src/app/guide/Coach.ts, D:/Workspace/py/llm_work/kid-quest/games/pinyin-td/src/app/guide/ReadAlong.ts, D:/Workspace/py/llm_work/kid-quest/games/pinyin-td/src/app/views/MemoryGameView.ts, D:/Workspace/py/llm_work/kid-quest/games/pinyin-td/src/app/views/PuzzleGameView.ts, D:/Workspace/py/llm_work/kid-quest/games/pinyin-td/src/app/views/ShadowGameView.ts, D:/Workspace/py/llm_work/kid-quest/games/pinyin-td/src/app/views/WhackGameView.ts, D:/Workspace/py/llm_work/kid-quest/games/pinyin-td/src/games/kit/audio.ts, D:/Workspace/py/llm_work/kid-quest/games/pinyin-td/src/games/ui/QuizOverlay.ts, dynamic import will not move module into another chunk.
[39m
[33m
(!) Some chunks are larger than 1000 kB after minification. Consider:
- Using dynamic import() to code-split the application
- Use build.rollupOptions.output.manualChunks to improve chunking: https://rollupjs.org/configuration-options/#output-manualchunks
- Adjust chunk size limit for this warning via build.chunkSizeWarningLimit.[39m
Get-FileHash : 无法将“Get-FileHash”项识别为 cmdlet、函数、脚本文件或可运行程序的名称。请检查名称的拼写，如果包括路径，请确保路径正确，然后再试一次。
所在位置 D:\Workspace\py\llm_work\kid-quest\build\build.ps1:327 字符: 14
+     $hash = (Get-FileHash -Algorithm SHA256 -Path $exe).Hash
+              ~~~~~~~~~~~~
    + CategoryInfo          : ObjectNotFound: (Get-FileHash:String) [], ParentContainsErrorRecordException
    + FullyQualifiedErrorId : CommandNotFoundException
```

## 待人工/实机确认项

- [ ] 默认打开 /（未运行 sync-fluent-icons 时）：Network 面板确认 assets/v3/icons-manifest.json 返回 200，全场 0 个 404 与 0 个 console error
- [ ] 5 大主题岛（声音森林/魔法字谷/彩虹果园/奇趣图形湾/奇幻探索岛）在 1920x1080 与 1280x720 均无横向溢出与遮挡
- [ ] 家长按钮短按不弹出，按住 1.8 秒弹出家长控制中心，支持切换分龄、灵敏度、一键解锁全 30 关与安全退出
- [ ] 进入代表性关卡（喂怪兽/汉字描红/小兔天平/掌心迷宫/切音果）再点返回，无残留定时器或音频重叠
- [ ] 验证旧版 /?v2 入口与 e2e/quest-verify.mjs 仍可正常回归通过

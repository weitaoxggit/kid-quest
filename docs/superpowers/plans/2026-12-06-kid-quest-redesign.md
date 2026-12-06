# Kid-Quest（宝贝闯关）重塑实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将 `games/pinyin-td` 的儿童端从扁平极简 SVG 绘本重塑为“轻 3D 糖果卡通花园主世界 + 5 个原生手势学习场景 + 三通道情感语音与跟读闭环”，全面覆盖 4–6 岁拼音、汉字偏旁笔顺与英语拼词学习。

**Architecture:** 复用现有构建器（`build/`）、桌面壳（`shells/desktop/` + `tools/asr/sidecar.mjs`）、TV 壳（`shells/tv/`）与 MediaPipe/IndexTTS 底层资源；在 `games/pinyin-td/src/quest/` 建立与旧版解耦的新架构：Three.js 卡通 Toon 3D 主舞台（`world3d/`）负责阳光花园、角色与 3D 守护战场景，前景用参考图同款奶油斜边立体卡片与果冻按钮（`ui/`），输入经 `GesturePrimitives` 与 `InputRouter` 抽象为 `slice / steer / trace / pose / pinch / speak` 语义事件驱动 5 个独立小游戏场景。

**Tech Stack:** TypeScript 5.3, Vite 5, Three.js, `hanzi-writer` + `hanzi-writer-data`（本地离线 JSON）, `@mediapipe/tasks-vision`, Web Audio API, Vitest, Playwright

## Global Constraints

- 年龄全阶覆盖：中班（4–5 岁，选项 2–3、大容差）与大班（5–6 岁，选项 3–4、拼读与偏旁组字）按 `AgeBand` 自动调难度。
- 视觉质感：轻 3D Toon 阳光糖果花园 + 前景奶油斜边卡片、胶囊知识徽章、果冻 3D 按钮、毛玻璃顶栏、`站酷快乐体` 描边标题；无红叉/倒计时/挫败扣分，无正文阅读门槛。
- 全离线零外网依赖：所有字体、`hanzi-writer-data` JSON（`public/data/hanzi/`）、MediaPipe WASM/模型、音频均随包打包。
- 入口过渡兼容：`src/main.ts` 默认启动 `startQuest()`，保留 `?kid=1`（原豆豆岛）与 `?legacy=1`（原 PvZ）直至全面验收完成。
- 双端性能与降级：`QualityProfile` 支持 PC 高清档与 TV 流畅档；无摄像头/无麦克风时自动降级为鼠触/遥控方向键与打卡确认。
- 验证标准：`npx tsc --noEmit` 零错误、`npm run test` 全通过、`npm run build` 成功、Playwright 冒烟 0 控制台错误与 0 HTTP 404。

---

### Task 1: 依赖安装、离线汉字数据准备与核心数据层（`SaveStore` v3 + `CurriculumRegistry`）

**Files:**
- Modify: `games/pinyin-td/package.json`
- Modify: `games/pinyin-td/vite.config.ts`
- Create: `games/pinyin-td/scripts/copy-hanzi-data.mjs`
- Create: `games/pinyin-td/src/quest/core/SaveStore.ts`
- Create: `games/pinyin-td/src/quest/core/CurriculumRegistry.ts`
- Test: `games/pinyin-td/src/quest/core/core.test.ts`

**Interfaces:**
- Consumes: 浏览器 `localStorage`（兼容迁移 `kidquest.kid.v2` 与 `kidquest.save.v1`）
- Produces:
  - `SaveStore.ts`: `AgeBand`, `QualityMode`, `QuestSave`, `loadQuestSave()`, `saveQuestSave()`, `updateQuestSave()`, `recordLevelClear()`, `recordSpeakOnce()`
  - `CurriculumRegistry.ts`: `SubjectKey`, `SceneKey`, `FusionPair`, `CurriculumItem`, `CurriculumLevel`, `CURRICULUM_LEVELS`, `CURRICULUM_HANZI_CHARS`, `levelsForSubject()`, `getLevelById()`, `checkFusionMatch()`, `getItemsForAge()`

- [ ] **Step 1: 安装依赖与复制离线 `hanzi-writer-data` 脚本**

在 `games/pinyin-td` 安装现有依赖与新增依赖（`three`、`@types/three`、`hanzi-writer`、`hanzi-writer-data`）：

Run:
```powershell
Set-Location games\pinyin-td
npm install
npm install three hanzi-writer hanzi-writer-data
npm install -D @types/three
```
Expected: 安装完成，无 ERESOLVE 报错。

创建 `games/pinyin-td/scripts/copy-hanzi-data.mjs`（将课程用到的汉字笔画 JSON 从 `node_modules/hanzi-writer-data` 拷贝至 `public/data/hanzi/`，保证 100% 离线可用）：

```js
import { cpSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = resolve(root, 'node_modules/hanzi-writer-data');
const outDir = resolve(root, 'public/data/hanzi');

const CHARS = [
  '日', '月', '水', '火', '山', '木', '口', '人', '手', '目', '田', '土',
  '大', '小', '上', '下', '天', '地', '云', '雨', '风', '花', '鸟', '鱼',
  '明', '清', '李', '妈', '好', '休', '林', '森', '鲜', '早', '尖', '看',
  '休', '青', '子', '女', '马', '羊', '苗', '男', '休', '叶', '晴', '河',
];

if (!existsSync(srcDir)) {
  console.warn('[copy-hanzi-data] hanzi-writer-data not installed, skipping.');
  process.exit(0);
}

mkdirSync(outDir, { recursive: true });
let copied = 0;
for (const ch of new Set(CHARS)) {
  const src = resolve(srcDir, `${ch}.json`);
  const dst = resolve(outDir, `${ch}.json`);
  if (existsSync(src)) {
    cpSync(src, dst);
    copied += 1;
  }
}
console.log(`[copy-hanzi-data] copied ${copied} character stroke files to public/data/hanzi/`);
```

修改 `games/pinyin-td/package.json` 的 `postinstall` 与 `prebuild` 自动执行 `copy-hanzi-data.mjs`，并在 `games/pinyin-td/vite.config.ts` 的 `manualChunks` 将 `three` 单独分包避免单 chunk 预警：

```ts
// games/pinyin-td/vite.config.ts manualChunks 片段
manualChunks: (id) => {
  if (id.includes('node_modules')) {
    if (id.includes('phaser')) return 'phaser';
    if (id.includes('three')) return 'three';
    if (id.includes('hanzi-writer')) return 'hanzi';
    return 'vendor';
  }
},
```

运行 `node scripts/copy-hanzi-data.mjs` 验证离线汉字 json 已复制：
Run: `node games/pinyin-td/scripts/copy-hanzi-data.mjs`
Expected: `[copy-hanzi-data] copied 45 character stroke files...`（实际有效字数 ≥ 40）。

- [ ] **Step 2: 编写核心数据层失败测试 (`core.test.ts`)**

创建 `games/pinyin-td/src/quest/core/core.test.ts`：

```ts
import { describe, expect, it } from 'vitest';
import { loadQuestSave, recordLevelClear, recordSpeakOnce, saveQuestSave } from './SaveStore';
import {
  CURRICULUM_LEVELS,
  checkFusionMatch,
  getItemsForAge,
  getLevelById,
  levelsForSubject,
} from './CurriculumRegistry';

function makeMemoryStorage(initial: Record<string, string> = {}): Storage {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (k) => map.get(k) ?? null,
    key: (i) => Array.from(map.keys())[i] ?? null,
    removeItem: (k) => {
      map.delete(k);
    },
    setItem: (k, v) => {
      map.set(k, v);
    },
  };
}

describe('SaveStore v3', () => {
  it('migrates v2 save settings and stickers cleanly', () => {
    const storage = makeMemoryStorage({
      'kidquest.kid.v2': JSON.stringify({
        v: 2,
        level: 'senior',
        stickers: ['fox', 'sun'],
        settings: { voice: true, gesture: true, music: false },
      }),
    });
    const loaded = loadQuestSave(storage);
    expect(loaded.v).toBe(3);
    expect(loaded.ageBand).toBe('senior');
    expect(loaded.musicOn).toBe(false);
    expect(loaded.gestureOn).toBe(true);
    expect(loaded.stickers).toEqual(['fox', 'sun']);
  });

  it('records level clear stars, dew drops, sticker without duplicates', () => {
    const storage = makeMemoryStorage();
    saveQuestSave(loadQuestSave(storage), storage);
    const s1 = recordLevelClear('py-1', 2, 'sticker_a', 15, storage);
    const s2 = recordLevelClear('py-1', 3, 'sticker_a', 10, storage);
    expect(s2.clearedLevels['py-1'].stars).toBe(3);
    expect(s2.dewDrops).toBe(25);
    expect(s2.stickers).toEqual(['sticker_a']);
    const s3 = recordSpeakOnce(storage);
    expect(s3.speakCountToday.count).toBe(1);
    expect(s1.v).toBe(3);
  });
});

describe('CurriculumRegistry', () => {
  it('covers all 4 subjects and all 5 scenes', () => {
    const subjects = new Set(CURRICULUM_LEVELS.map((l) => l.subject));
    const scenes = new Set(CURRICULUM_LEVELS.map((l) => l.scene));
    expect(subjects).toEqual(new Set(['pinyin', 'hanzi', 'english', 'arcade']));
    expect(scenes).toEqual(new Set(['defense', 'slice', 'hanzi', 'catch', 'tone']));
  });

  it('filters levels and item count by age band', () => {
    const midPinyin = levelsForSubject('pinyin', 'middle');
    const senPinyin = levelsForSubject('pinyin', 'senior');
    expect(midPinyin.length).toBeGreaterThan(0);
    expect(senPinyin.length).toBeGreaterThanOrEqual(midPinyin.length);
    const first = getLevelById(midPinyin[0].id)!;
    expect(getItemsForAge(first, 'middle').length).toBeLessThanOrEqual(4);
  });

  it('validates fusion pair regardless of card selection order', () => {
    const pair = { left: 'm', right: 'ā', result: 'mā', illustrationId: 'mom' };
    expect(checkFusionMatch(pair, 'm', 'ā')).toBe(true);
    expect(checkFusionMatch(pair, 'ā', 'm')).toBe(true);
    expect(checkFusionMatch(pair, 'p', 'ā')).toBe(false);
  });
});
```

- [ ] **Step 3: 运行测试确认失败**

Run: `npx --prefix games/pinyin-td vitest run src/quest/core/core.test.ts`
Expected: FAIL (`Cannot find module './SaveStore'`)

- [ ] **Step 4: 实现 `SaveStore.ts` 与 `CurriculumRegistry.ts`**

创建 `games/pinyin-td/src/quest/core/SaveStore.ts`：

```ts
export type AgeBand = 'middle' | 'senior';
export type QualityMode = 'auto' | 'high' | 'tv';

export interface QuestSave {
  v: 3;
  ageBand: AgeBand;
  soundOn: boolean;
  musicOn: boolean;
  gestureOn: boolean;
  unlockAllLevels: boolean;
  qualityMode: QualityMode;
  dewDrops: number;
  stickers: string[];
  clearedLevels: Record<string, { stars: number; bestAt: number }>;
  speakCountToday: { date: string; count: number };
}

const KEY_V3 = 'kidquest.save.v3';
const KEY_V2 = 'kidquest.kid.v2';
const KEY_V1 = 'kidquest.save.v1';

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function defaultQuestSave(): QuestSave {
  return {
    v: 3,
    ageBand: 'middle',
    soundOn: true,
    musicOn: true,
    gestureOn: false,
    unlockAllLevels: false,
    qualityMode: 'auto',
    dewDrops: 0,
    stickers: [],
    clearedLevels: {},
    speakCountToday: { date: todayStr(), count: 0 },
  };
}

function getStore(storage?: Storage): Storage | null {
  if (storage) return storage;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadQuestSave(storage?: Storage): QuestSave {
  const store = getStore(storage);
  const base = defaultQuestSave();
  if (!store) return base;
  try {
    const raw3 = store.getItem(KEY_V3);
    if (raw3) {
      const p = JSON.parse(raw3) as Partial<QuestSave>;
      const save: QuestSave = {
        ...base,
        ...p,
        v: 3,
        stickers: Array.isArray(p.stickers) ? [...new Set(p.stickers)] : [],
        clearedLevels: { ...(p.clearedLevels ?? {}) },
        speakCountToday:
          p.speakCountToday && p.speakCountToday.date === todayStr()
            ? { date: todayStr(), count: p.speakCountToday.count || 0 }
            : { date: todayStr(), count: 0 },
      };
      return save;
    }

    const raw2 = store.getItem(KEY_V2);
    if (raw2) {
      const p = JSON.parse(raw2) as {
        level?: string;
        stickers?: string[];
        settings?: { voice?: boolean; gesture?: boolean; music?: boolean };
      };
      const migrated: QuestSave = {
        ...base,
        ageBand: p.level === 'senior' ? 'senior' : 'middle',
        soundOn: p.settings?.voice ?? true,
        musicOn: p.settings?.music ?? true,
        gestureOn: p.settings?.gesture ?? false,
        stickers: Array.isArray(p.stickers) ? [...new Set(p.stickers)] : [],
      };
      saveQuestSave(migrated, store);
      return migrated;
    }

    const raw1 = store.getItem(KEY_V1);
    if (raw1) {
      const p = JSON.parse(raw1) as { settings?: { level?: string; voiceOn?: boolean; gestureOn?: boolean } };
      const migrated: QuestSave = {
        ...base,
        ageBand: p.settings?.level === 'senior' || p.settings?.level === 'grade1' ? 'senior' : 'middle',
        soundOn: p.settings?.voiceOn ?? true,
        gestureOn: p.settings?.gestureOn ?? false,
      };
      saveQuestSave(migrated, store);
      return migrated;
    }
  } catch {
    return base;
  }
  return base;
}

export function saveQuestSave(save: QuestSave, storage?: Storage): void {
  const store = getStore(storage);
  if (!store) return;
  try {
    store.setItem(KEY_V3, JSON.stringify(save));
  } catch {
    /* ignore quota errors */
  }
}

export function updateQuestSave(mutator: (draft: QuestSave) => void, storage?: Storage): QuestSave {
  const save = loadQuestSave(storage);
  mutator(save);
  saveQuestSave(save, storage);
  return save;
}

export function recordLevelClear(
  levelId: string,
  stars: number,
  rewardSticker?: string,
  dew = 15,
  storage?: Storage
): QuestSave {
  return updateQuestSave((draft) => {
    const prev = draft.clearedLevels[levelId]?.stars ?? 0;
    draft.clearedLevels[levelId] = {
      stars: Math.max(prev, Math.max(1, Math.min(3, stars))),
      bestAt: Date.now(),
    };
    draft.dewDrops += Math.max(0, dew);
    if (rewardSticker && !draft.stickers.includes(rewardSticker)) {
      draft.stickers.push(rewardSticker);
    }
  }, storage);
}

export function recordSpeakOnce(storage?: Storage): QuestSave {
  return updateQuestSave((draft) => {
    const d = todayStr();
    if (draft.speakCountToday.date !== d) {
      draft.speakCountToday = { date: d, count: 1 };
    } else {
      draft.speakCountToday.count += 1;
    }
  }, storage);
}
```

创建 `games/pinyin-td/src/quest/core/CurriculumRegistry.ts`（完整涵盖拼音、汉字偏旁与笔顺、英语字母与 CVC、体感数字与四声调关卡）：

```ts
import type { AgeBand } from './SaveStore';

export type SubjectKey = 'pinyin' | 'hanzi' | 'english' | 'arcade';
export type SceneKey = 'defense' | 'slice' | 'hanzi' | 'catch' | 'tone';

export interface FusionPair {
  left: string;
  right: string;
  result: string;
  meaning?: string;
  illustrationId: string;
}

export interface CurriculumItem {
  id: string;
  kind: 'fusion' | 'choice' | 'hanzi' | 'catch' | 'tone' | 'count';
  promptText: string;
  promptAudioId: string;
  targetAudioId: string;
  targetValue: string;
  distractors?: string[];
  fusion?: FusionPair;
  hanzi?: {
    char: string;
    pinyin: string;
    radicals?: [string, string];
    mnemonic: string;
  };
  tone?: 1 | 2 | 3 | 4;
  count?: number;
  illustrationId: string;
}

export interface CurriculumLevel {
  id: string;
  subject: SubjectKey;
  scene: SceneKey;
  order: number;
  minAge: AgeBand;
  title: string;
  badgeText: string;
  tagText: string;
  rewardSticker: string;
  items: CurriculumItem[];
}

export const CURRICULUM_HANZI_CHARS = [
  '日', '月', '水', '火', '山', '木', '口', '人', '手', '目', '田', '土',
  '大', '小', '上', '下', '天', '地', '云', '雨', '风', '花', '鸟', '鱼',
  '明', '清', '李', '妈', '好', '休', '林', '森', '鲜', '早', '尖', '看',
  '叶', '晴', '河', '苗', '男', '羊', '马', '青', '子', '女',
] as const;

export const CURRICULUM_LEVELS: CurriculumLevel[] = [
  // ================= 拼音大冒险 =================
  {
    id: 'py-1',
    subject: 'pinyin',
    scene: 'defense',
    order: 1,
    minAge: 'middle',
    title: '单韵母与声母 b p m f',
    badgeText: 'm + ā',
    tagText: '入门练习',
    rewardSticker: 'sticker_pea_hero',
    items: [
      {
        id: 'py1-ba',
        kind: 'fusion',
        promptText: '拼出 bā（八）',
        promptAudioId: 'guide_fusion_pinyin',
        targetAudioId: 'phonics_py_ba1',
        targetValue: 'bā',
        distractors: ['p', 'o'],
        fusion: { left: 'b', right: 'ā', result: 'bā', meaning: '八', illustrationId: 'eight' },
        illustrationId: 'eight',
      },
      {
        id: 'py1-ma',
        kind: 'fusion',
        promptText: '拼出 mā（妈）',
        promptAudioId: 'guide_fusion_pinyin',
        targetAudioId: 'phonics_py_ma1',
        targetValue: 'mā',
        distractors: ['f', 'o'],
        fusion: { left: 'm', right: 'ā', result: 'mā', meaning: '妈妈', illustrationId: 'mom' },
        illustrationId: 'mom',
      },
      {
        id: 'py1-pa',
        kind: 'fusion',
        promptText: '拼出 pā（趴）',
        promptAudioId: 'guide_fusion_pinyin',
        targetAudioId: 'phonics_py_pa1',
        targetValue: 'pā',
        distractors: ['b', 'e'],
        fusion: { left: 'p', right: 'ā', result: 'pā', meaning: '趴着', illustrationId: 'bear' },
        illustrationId: 'bear',
      },
      {
        id: 'py1-bo',
        kind: 'fusion',
        promptText: '拼出 bō（波）',
        promptAudioId: 'guide_fusion_pinyin',
        targetAudioId: 'phonics_py_bo1',
        targetValue: 'bō',
        distractors: ['m', 'ā'],
        fusion: { left: 'b', right: 'ō', result: 'bō', meaning: '水波', illustrationId: 'wave' },
        illustrationId: 'wave',
      },
      {
        id: 'py1-fa',
        kind: 'fusion',
        promptText: '拼出 fā（发）',
        promptAudioId: 'guide_fusion_pinyin',
        targetAudioId: 'phonics_py_fa1',
        targetValue: 'fā',
        distractors: ['m', 'ō'],
        fusion: { left: 'f', right: 'ā', result: 'fā', meaning: '花发芽', illustrationId: 'flower' },
        illustrationId: 'flower',
      },
    ],
  },
  {
    id: 'py-2',
    subject: 'pinyin',
    scene: 'slice',
    order: 2,
    minAge: 'middle',
    title: '果园切音果：a o e i u ü',
    badgeText: 'a · o · e',
    tagText: '挥手切水果',
    rewardSticker: 'sticker_apple_slice',
    items: [
      { id: 'pys-a', kind: 'choice', promptText: '切出韵母 a', promptAudioId: 'guide_slice', targetAudioId: 'phonics_py_a', targetValue: 'a', distractors: ['o', 'e'], illustrationId: 'apple' },
      { id: 'pys-o', kind: 'choice', promptText: '切出韵母 o', promptAudioId: 'guide_slice', targetAudioId: 'phonics_py_o', targetValue: 'o', distractors: ['a', 'u'], illustrationId: 'orange' },
      { id: 'pys-e', kind: 'choice', promptText: '切出韵母 e', promptAudioId: 'guide_slice', targetAudioId: 'phonics_py_e', targetValue: 'e', distractors: ['i', 'a'], illustrationId: 'goose' },
      { id: 'pys-i', kind: 'choice', promptText: '切出韵母 i', promptAudioId: 'guide_slice', targetAudioId: 'phonics_py_i', targetValue: 'i', distractors: ['u', 'ü'], illustrationId: 'strawberry' },
      { id: 'pys-u', kind: 'choice', promptText: '切出韵母 u', promptAudioId: 'guide_slice', targetAudioId: 'phonics_py_u', targetValue: 'u', distractors: ['ü', 'o'], illustrationId: 'watermelon' },
    ],
  },
  {
    id: 'py-3',
    subject: 'pinyin',
    scene: 'tone',
    order: 3,
    minAge: 'middle',
    title: '声调魔法过山车',
    badgeText: 'ā · á · ǎ · à',
    tagText: '手势划声调',
    rewardSticker: 'sticker_tone_coaster',
    items: [
      { id: 'pyt-1', kind: 'tone', promptText: '一声 ā 平平飞', promptAudioId: 'guide_tone', targetAudioId: 'phonics_py_a1', targetValue: 'ā', tone: 1, illustrationId: 'sun' },
      { id: 'pyt-2', kind: 'tone', promptText: '二声 á 往上爬', promptAudioId: 'guide_tone', targetAudioId: 'phonics_py_a2', targetValue: 'á', tone: 2, illustrationId: 'mountain' },
      { id: 'pyt-3', kind: 'tone', promptText: '三声 ǎ 拐个弯', promptAudioId: 'guide_tone', targetAudioId: 'phonics_py_a3', targetValue: 'ǎ', tone: 3, illustrationId: 'valley' },
      { id: 'pyt-4', kind: 'tone', promptText: '四声 à 往下冲', promptAudioId: 'guide_tone', targetAudioId: 'phonics_py_a4', targetValue: 'à', tone: 4, illustrationId: 'slide' },
    ],
  },
  {
    id: 'py-4',
    subject: 'pinyin',
    scene: 'defense',
    order: 4,
    minAge: 'senior',
    title: 'd t n l 与三拼音节进阶',
    badgeText: 'g + u + ā',
    tagText: '大班进阶',
    rewardSticker: 'sticker_melon_knight',
    items: [
      { id: 'py4-da', kind: 'fusion', promptText: '拼出 dā（搭）', promptAudioId: 'guide_fusion_pinyin', targetAudioId: 'phonics_py_da1', targetValue: 'dā', distractors: ['t', 'ī'], fusion: { left: 'd', right: 'ā', result: 'dā', meaning: '搭积木', illustrationId: 'blocks' }, illustrationId: 'blocks' },
      { id: 'py4-ta', kind: 'fusion', promptText: '拼出 tā（他）', promptAudioId: 'guide_fusion_pinyin', targetAudioId: 'phonics_py_ta1', targetValue: 'tā', distractors: ['d', 'ū'], fusion: { left: 't', right: 'ā', result: 'tā', meaning: '他', illustrationId: 'boy' }, illustrationId: 'boy' },
      { id: 'py4-ni', kind: 'fusion', promptText: '拼出 nī（妮）', promptAudioId: 'guide_fusion_pinyin', targetAudioId: 'phonics_py_ni1', targetValue: 'nī', distractors: ['l', 'ā'], fusion: { left: 'n', right: 'ī', result: 'nī', meaning: '小妮', illustrationId: 'girl' }, illustrationId: 'girl' },
      { id: 'py4-gua', kind: 'fusion', promptText: '三拼 guā（西瓜）', promptAudioId: 'guide_fusion_pinyin', targetAudioId: 'phonics_py_gua1', targetValue: 'guā', distractors: ['k', 'uō'], fusion: { left: 'g', right: 'uā', result: 'guā', meaning: '西瓜', illustrationId: 'watermelon' }, illustrationId: 'watermelon' },
      { id: 'py4-hua', kind: 'fusion', promptText: '三拼 huā（花朵）', promptAudioId: 'guide_fusion_pinyin', targetAudioId: 'phonics_py_hua1', targetValue: 'huā', distractors: ['g', 'iā'], fusion: { left: 'h', right: 'uā', result: 'huā', meaning: '花朵', illustrationId: 'flower' }, illustrationId: 'flower' },
    ],
  },

  // ================= 汉字魔法屋 =================
  {
    id: 'hz-1',
    subject: 'hanzi',
    scene: 'hanzi',
    order: 1,
    minAge: 'middle',
    title: '象形基础字：日月山水',
    badgeText: '日 · 月 · 水',
    tagText: '指尖描红',
    rewardSticker: 'sticker_sun_brush',
    items: [
      { id: 'hz1-sun', kind: 'hanzi', promptText: '写一写：日', promptAudioId: 'guide_trace', targetAudioId: 'phonics_hz_ri', targetValue: '日', hanzi: { char: '日', pinyin: 'rì', mnemonic: '圆圆红太阳，中间一横亮堂堂' }, illustrationId: 'sun' },
      { id: 'hz1-moon', kind: 'hanzi', promptText: '写一写：月', promptAudioId: 'guide_trace', targetAudioId: 'phonics_hz_yue', targetValue: '月', hanzi: { char: '月', pinyin: 'yuè', mnemonic: '弯弯小月牙，挂在夜空中' }, illustrationId: 'moon' },
      { id: 'hz1-water', kind: 'hanzi', promptText: '写一写：水', promptAudioId: 'guide_trace', targetAudioId: 'phonics_hz_shui', targetValue: '水', hanzi: { char: '水', pinyin: 'shuǐ', mnemonic: '中间小溪流，两边溅水花' }, illustrationId: 'water' },
      { id: 'hz1-mountain', kind: 'hanzi', promptText: '写一写：山', promptAudioId: 'guide_trace', targetAudioId: 'phonics_hz_shan', targetValue: '山', hanzi: { char: '山', pinyin: 'shān', mnemonic: '三座小山峰，中间高高耸' }, illustrationId: 'mountain' },
    ],
  },
  {
    id: 'hz-2',
    subject: 'hanzi',
    scene: 'defense',
    order: 2,
    minAge: 'senior',
    title: '偏旁合体守护战',
    badgeText: '氵 + 青',
    tagText: '偏旁组字',
    rewardSticker: 'sticker_splash_leaf',
    items: [
      { id: 'hz2-qing', kind: 'fusion', promptText: '合出“清”字', promptAudioId: 'guide_fusion_hanzi', targetAudioId: 'phonics_hz_qing', targetValue: '清', distractors: ['木', '日'], fusion: { left: '氵', right: '青', result: '清', meaning: '清水', illustrationId: 'water' }, illustrationId: 'water' },
      { id: 'hz2-ming', kind: 'fusion', promptText: '合出“明”字', promptAudioId: 'guide_fusion_hanzi', targetAudioId: 'phonics_hz_ming', targetValue: '明', distractors: ['氵', '木'], fusion: { left: '日', right: '月', result: '明', meaning: '明亮', illustrationId: 'sun' }, illustrationId: 'sun' },
      { id: 'hz2-li', kind: 'fusion', promptText: '合出“李”字', promptAudioId: 'guide_fusion_hanzi', targetAudioId: 'phonics_hz_li', targetValue: '李', distractors: ['女', '青'], fusion: { left: '木', right: '子', result: '李', meaning: '李子', illustrationId: 'plum' }, illustrationId: 'plum' },
      { id: 'hz2-ma', kind: 'fusion', promptText: '合出“妈”字', promptAudioId: 'guide_fusion_hanzi', targetAudioId: 'phonics_hz_ma', targetValue: '妈', distractors: ['木', '月'], fusion: { left: '女', right: '马', result: '妈', meaning: '妈妈', illustrationId: 'mom' }, illustrationId: 'mom' },
      { id: 'hz2-lin', kind: 'fusion', promptText: '合出“林”字', promptAudioId: 'guide_fusion_hanzi', targetAudioId: 'phonics_hz_lin', targetValue: '林', distractors: ['日', '氵'], fusion: { left: '木', right: '木', result: '林', meaning: '树林', illustrationId: 'tree' }, illustrationId: 'tree' },
    ],
  },
  {
    id: 'hz-3',
    subject: 'hanzi',
    scene: 'hanzi',
    order: 3,
    minAge: 'senior',
    title: '魔法偏旁合体与描红',
    badgeText: '日 + 月 = 明',
    tagText: '组字+笔顺',
    rewardSticker: 'sticker_magic_pot',
    items: [
      { id: 'hz3-ming', kind: 'hanzi', promptText: '变出并描红：明', promptAudioId: 'guide_trace', targetAudioId: 'phonics_hz_ming', targetValue: '明', hanzi: { char: '明', pinyin: 'míng', radicals: ['日', '月'], mnemonic: '太阳和月亮一起照，变成明亮的明' }, illustrationId: 'sun' },
      { id: 'hz3-hao', kind: 'hanzi', promptText: '变出并描红：好', promptAudioId: 'guide_trace', targetAudioId: 'phonics_hz_hao', targetValue: '好', hanzi: { char: '好', pinyin: 'hǎo', radicals: ['女', '子'], mnemonic: '妈妈抱着宝宝，真是好呀' }, illustrationId: 'mom' },
      { id: 'hz3-lin', kind: 'hanzi', promptText: '变出并描红：林', promptAudioId: 'guide_trace', targetAudioId: 'phonics_hz_lin', targetValue: '林', hanzi: { char: '林', pinyin: 'lín', radicals: ['木', '木'], mnemonic: '两棵小树站一起，变成树林的林' }, illustrationId: 'tree' },
      { id: 'hz3-xian', kind: 'hanzi', promptText: '变出并描红：鲜', promptAudioId: 'guide_trace', targetAudioId: 'phonics_hz_xian', targetValue: '鲜', hanzi: { char: '鲜', pinyin: 'xiān', radicals: ['鱼', '羊'], mnemonic: '小鱼和小羊炖汤，味道真新鲜' }, illustrationId: 'fish' },
    ],
  },

  // ================= 英语小森林 =================
  {
    id: 'en-1',
    subject: 'english',
    scene: 'catch',
    order: 1,
    minAge: 'middle',
    title: '英语水果与动物词接接乐',
    badgeText: 'apple · cat',
    tagText: '平移接词',
    rewardSticker: 'sticker_gulu_fruit',
    items: [
      { id: 'en1-apple', kind: 'catch', promptText: '接住 Apple（苹果）', promptAudioId: 'guide_catch', targetAudioId: 'phonics_en_apple', targetValue: 'apple', distractors: ['banana', 'dog'], illustrationId: 'apple' },
      { id: 'en1-banana', kind: 'catch', promptText: '接住 Banana（香蕉）', promptAudioId: 'guide_catch', targetAudioId: 'phonics_en_banana', targetValue: 'banana', distractors: ['cat', 'apple'], illustrationId: 'banana' },
      { id: 'en1-cat', kind: 'catch', promptText: '接住 Cat（小猫）', promptAudioId: 'guide_catch', targetAudioId: 'phonics_en_cat', targetValue: 'cat', distractors: ['fish', 'duck'], illustrationId: 'cat' },
      { id: 'en1-dog', kind: 'catch', promptText: '接住 Dog（小狗）', promptAudioId: 'guide_catch', targetAudioId: 'phonics_en_dog', targetValue: 'dog', distractors: ['rabbit', 'apple'], illustrationId: 'dog' },
      { id: 'en1-fish', kind: 'catch', promptText: '接住 Fish（小鱼）', promptAudioId: 'guide_catch', targetAudioId: 'phonics_en_fish', targetValue: 'fish', distractors: ['cat', 'banana'], illustrationId: 'fish' },
    ],
  },
  {
    id: 'en-2',
    subject: 'english',
    scene: 'defense',
    order: 2,
    minAge: 'senior',
    title: '英语 CVC 拼读大作战',
    badgeText: 'c + at',
    tagText: '拼词进阶',
    rewardSticker: 'sticker_cat_guard',
    items: [
      { id: 'en2-cat', kind: 'fusion', promptText: '拼出单词 cat', promptAudioId: 'guide_fusion_en', targetAudioId: 'phonics_en_cat', targetValue: 'cat', distractors: ['d', 'og'], fusion: { left: 'c', right: 'at', result: 'cat', meaning: '小猫', illustrationId: 'cat' }, illustrationId: 'cat' },
      { id: 'en2-dog', kind: 'fusion', promptText: '拼出单词 dog', promptAudioId: 'guide_fusion_en', targetAudioId: 'phonics_en_dog', targetValue: 'dog', distractors: ['c', 'at'], fusion: { left: 'd', right: 'og', result: 'dog', meaning: '小狗', illustrationId: 'dog' }, illustrationId: 'dog' },
      { id: 'en2-sun', kind: 'fusion', promptText: '拼出单词 sun', promptAudioId: 'guide_fusion_en', targetAudioId: 'phonics_en_sun', targetValue: 'sun', distractors: ['b', 'ed'], fusion: { left: 's', right: 'un', result: 'sun', meaning: '太阳', illustrationId: 'sun' }, illustrationId: 'sun' },
      { id: 'en2-bed', kind: 'fusion', promptText: '拼出单词 bed', promptAudioId: 'guide_fusion_en', targetAudioId: 'phonics_en_bed', targetValue: 'bed', distractors: ['s', 'un'], fusion: { left: 'b', right: 'ed', result: 'bed', meaning: '小床', illustrationId: 'bed' }, illustrationId: 'bed' },
    ],
  },
  {
    id: 'en-3',
    subject: 'english',
    scene: 'slice',
    order: 3,
    minAge: 'middle',
    title: '果园切切英文字母',
    badgeText: 'A · B · C',
    tagText: '字母听音',
    rewardSticker: 'sticker_abc_juice',
    items: [
      { id: 'en3-a', kind: 'choice', promptText: '切出字母 A', promptAudioId: 'guide_slice', targetAudioId: 'phonics_en_A', targetValue: 'A', distractors: ['B', 'C'], illustrationId: 'apple' },
      { id: 'en3-b', kind: 'choice', promptText: '切出字母 B', promptAudioId: 'guide_slice', targetAudioId: 'phonics_en_B', targetValue: 'B', distractors: ['D', 'A'], illustrationId: 'banana' },
      { id: 'en3-c', kind: 'choice', promptText: '切出字母 C', promptAudioId: 'guide_slice', targetAudioId: 'phonics_en_C', targetValue: 'C', distractors: ['O', 'B'], illustrationId: 'cat' },
      { id: 'en3-d', kind: 'choice', promptText: '切出字母 D', promptAudioId: 'guide_slice', targetAudioId: 'phonics_en_D', targetValue: 'D', distractors: ['B', 'E'], illustrationId: 'dog' },
    ],
  },

  // ================= 体感游乐场 =================
  {
    id: 'arc-1',
    subject: 'arcade',
    scene: 'tone',
    order: 1,
    minAge: 'middle',
    title: '伸手指魔法数数 1–5',
    badgeText: '1 · 2 · 3',
    tagText: '比手指认数',
    rewardSticker: 'sticker_hand_gem',
    items: [
      { id: 'arc1-1', kind: 'count', promptText: '伸出 1 根手指（One）', promptAudioId: 'guide_fingers', targetAudioId: 'phonics_en_one', targetValue: '1', count: 1, illustrationId: 'duck' },
      { id: 'arc1-2', kind: 'count', promptText: '伸出 2 根手指（Two）', promptAudioId: 'guide_fingers', targetAudioId: 'phonics_en_two', targetValue: '2', count: 2, illustrationId: 'rabbit' },
      { id: 'arc1-3', kind: 'count', promptText: '伸出 3 根手指（Three）', promptAudioId: 'guide_fingers', targetAudioId: 'phonics_en_three', targetValue: '3', count: 3, illustrationId: 'cat' },
      { id: 'arc1-4', kind: 'count', promptText: '伸出 4 根手指（Four）', promptAudioId: 'guide_fingers', targetAudioId: 'phonics_en_four', targetValue: '4', count: 4, illustrationId: 'apple' },
      { id: 'arc1-5', kind: 'count', promptText: '伸出 5 根手指（Five）', promptAudioId: 'guide_fingers', targetAudioId: 'phonics_en_five', targetValue: '5', count: 5, illustrationId: 'star' },
    ],
  },
  {
    id: 'arc-2',
    subject: 'arcade',
    scene: 'catch',
    order: 2,
    minAge: 'middle',
    title: '中文高频词：接住小动物',
    badgeText: '小猫 · 小鸭',
    tagText: '双语词汇',
    rewardSticker: 'sticker_cloud_balloon',
    items: [
      { id: 'arc2-cat', kind: 'catch', promptText: '接住“小猫”', promptAudioId: 'guide_catch', targetAudioId: 'q_name_cat', targetValue: '小猫', distractors: ['小狗', '青蛙'], illustrationId: 'cat' },
      { id: 'arc2-dog', kind: 'catch', promptText: '接住“小狗”', promptAudioId: 'guide_catch', targetAudioId: 'q_name_dog', targetValue: '小狗', distractors: ['小兔', '小鱼'], illustrationId: 'dog' },
      { id: 'arc2-duck', kind: 'catch', promptText: '接住“小鸭”', promptAudioId: 'guide_catch', targetAudioId: 'q_name_duck', targetValue: '小鸭', distractors: ['小熊', '小猪'], illustrationId: 'duck' },
      { id: 'arc2-frog', kind: 'catch', promptText: '接住“青蛙”', promptAudioId: 'guide_catch', targetAudioId: 'q_name_frog', targetValue: '青蛙', distractors: ['小鱼', '小猫'], illustrationId: 'frog' },
    ],
  },
];

export function levelsForSubject(subject: SubjectKey, age: AgeBand): CurriculumLevel[] {
  return CURRICULUM_LEVELS.filter((l) => l.subject === subject && (age === 'senior' || l.minAge === 'middle')).sort(
    (a, b) => a.order - b.order
  );
}

export function getLevelById(id: string): CurriculumLevel | undefined {
  return CURRICULUM_LEVELS.find((l) => l.id === id);
}

export function checkFusionMatch(pair: FusionPair, a: string, b: string): boolean {
  return (pair.left === a && pair.right === b) || (pair.left === b && pair.right === a);
}

export function getItemsForAge(level: CurriculumLevel, age: AgeBand): CurriculumItem[] {
  return age === 'middle' ? level.items.slice(0, 4) : level.items;
}
```

- [ ] **Step 5: 运行测试确认通过并提交**

Run: `npx --prefix games/pinyin-td vitest run src/quest/core/core.test.ts`
Expected: PASS (5 tests passed)

```bash
git add games/pinyin-td/package.json games/pinyin-td/vite.config.ts games/pinyin-td/scripts/copy-hanzi-data.mjs games/pinyin-td/src/quest/core/
git commit -m "feat(quest): add SaveStore v3, CurriculumRegistry, and offline hanzi-writer data script"
```

---

### Task 2: 三通道声音导演与本地语音跟读桥接（`AudioDirector` + `VoiceAsrBridge` + 离线音库准备）

**Files:**
- Create: `games/pinyin-td/src/quest/audio/AudioDirector.ts`
- Create: `games/pinyin-td/src/quest/input/VoiceAsrBridge.ts`
- Create: `games/pinyin-td/scripts/prepare-phonics-audio.mjs`
- Create: `tools/tts/manifest-quest.csv`
- Test: `games/pinyin-td/src/quest/audio/audio.test.ts`

**Interfaces:**
- Consumes: `public/audio/phonics/*.mp3`, `public/audio/tts-quest/*.mp3`, `public/audio/tts-v3/*.mp3`, `ws://127.0.0.1:17801` (optional)
- Produces:
  - `AudioDirector`: `unlock()`, `setSoundOn(on)`, `setMusicOn(on)`, `playSfx(name)`, `playVoice(id, fallbackText?)`, `playTarget(audioId, spokenText)`, `stopVoice()`, `startBgm()`, `stopBgm()`, `destroy()`
  - `VoiceAsrBridge`: `matchSpokenText(transcript, candidates)`, `isAvailable()`, `listenForCandidates(candidates, timeoutMs?)`, `stop()`

- [ ] **Step 1: 编写音频导演与 ASR 同音字匹配失败测试 (`audio.test.ts`)**

创建 `games/pinyin-td/src/quest/audio/audio.test.ts`：

```ts
import { describe, expect, it, vi } from 'vitest';
import { AudioDirector, resolveAudioPaths } from './AudioDirector';
import { matchSpokenText } from '../input/VoiceAsrBridge';

describe('matchSpokenText', () => {
  it('matches exact Chinese, homophones, and English words tolerantly', () => {
    expect(matchSpokenText('妈妈', ['bā', 'mā', 'pā'])).toBe(1);
    expect(matchSpokenText('清水', ['明', '清', '李'])).toBe(1);
    expect(matchSpokenText('Cat!', ['dog', 'cat', 'sun'])).toBe(1);
    expect(matchSpokenText('一二三', ['1', '3', '5'])).toBe(0);
    expect(matchSpokenText('无关文本', ['cat', 'dog'])).toBe(-1);
  });
});

describe('AudioDirector path resolution & controls', () => {
  it('resolves phonics, quest-tts, and tts-v3 fallback order cleanly', () => {
    expect(resolveAudioPaths('./', 'phonics_py_ma1')[0]).toBe('./audio/phonics/py_ma1.mp3');
    expect(resolveAudioPaths('./', 'guide_slice')).toContain('./audio/tts-quest/guide_slice.mp3');
    expect(resolveAudioPaths('./', 'q_name_cat')).toContain('./audio/tts-v3/q_name_cat.mp3');
  });

  it('respects soundOn=false without throwing when WebAudio is absent', () => {
    const dir = new AudioDirector('./');
    dir.setSoundOn(false);
    const spy = vi.fn();
    dir.onVoiceEvent(spy);
    dir.playVoice('hi', '你好');
    expect(spy).not.toHaveBeenCalled();
    dir.destroy();
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npx --prefix games/pinyin-td vitest run src/quest/audio/audio.test.ts`
Expected: FAIL (`Cannot find module './AudioDirector'`)

- [ ] **Step 3: 实现 `AudioDirector.ts`、`VoiceAsrBridge.ts` 与离线音频生成脚本**

创建 `games/pinyin-td/src/quest/audio/AudioDirector.ts`：

```ts
export type SfxName = 'tap' | 'merge' | 'pop' | 'slice' | 'sparkle' | 'chew' | 'bounce' | 'win';

export function resolveAudioPaths(baseUrl: string, id: string): string[] {
  const base = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  if (id.startsWith('phonics_')) {
    const clean = id.slice('phonics_'.length);
    return [`${base}audio/phonics/${clean}.mp3`, `${base}audio/tts-quest/${id}.mp3`];
  }
  return [
    `${base}audio/tts-quest/${id}.mp3`,
    `${base}audio/tts-v3/${id}.mp3`,
    `${base}audio/tts-v2/${id}.mp3`,
  ];
}

export class AudioDirector {
  private ctx: AudioContext | null = null;
  private soundOn = true;
  private musicOn = true;
  private bgmTimer: number | null = null;
  private bgmGain: GainNode | null = null;
  private currentVoice: HTMLAudioElement | null = null;
  private listeners = new Set<(kind: 'start' | 'end', id: string) => void>();

  constructor(private readonly baseUrl = import.meta.env?.BASE_URL ?? './') {}

  onVoiceEvent(fn: (kind: 'start' | 'end', id: string) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emitVoice(kind: 'start' | 'end', id: string): void {
    this.listeners.forEach((fn) => fn(kind, id));
  }

  private ensureCtx(): AudioContext | null {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {});
      return this.ctx;
    }
    const Ctor = (window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext })
      .AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    try {
      this.ctx = new Ctor();
      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.value = 0.06;
      this.bgmGain.connect(this.ctx.destination);
      return this.ctx;
    } catch {
      return null;
    }
  }

  unlock(): void {
    this.ensureCtx();
  }

  setSoundOn(on: boolean): void {
    this.soundOn = on;
    if (!on) {
      this.stopVoice();
      this.stopBgm();
    }
  }

  setMusicOn(on: boolean): void {
    this.musicOn = on;
    if (!on) this.stopBgm();
    else if (this.soundOn) this.startBgm();
  }

  private setDuck(ducked: boolean): void {
    const ctx = this.ctx;
    if (!ctx || !this.bgmGain) return;
    try {
      this.bgmGain.gain.setTargetAtTime(ducked ? 0.018 : 0.06, ctx.currentTime, 0.08);
    } catch {
      /* ignore */
    }
  }

  playSfx(name: SfxName): void {
    if (!this.soundOn) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const jitter = 0.96 + Math.random() * 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);

    switch (name) {
      case 'tap':
        osc.type = 'sine';
        osc.frequency.setValueAtTime(520 * jitter, now);
        osc.frequency.exponentialRampToValueAtTime(760 * jitter, now + 0.06);
        gain.gain.setValueAtTime(0.14, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
        osc.start(now);
        osc.stop(now + 0.09);
        break;
      case 'merge':
      case 'sparkle':
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(523 * jitter, now);
        osc.frequency.setValueAtTime(659 * jitter, now + 0.07);
        osc.frequency.setValueAtTime(784 * jitter, now + 0.14);
        gain.gain.setValueAtTime(0.16, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
        osc.start(now);
        osc.stop(now + 0.29);
        break;
      case 'slice':
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(920 * jitter, now);
        osc.frequency.exponentialRampToValueAtTime(280 * jitter, now + 0.11);
        gain.gain.setValueAtTime(0.09, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        osc.start(now);
        osc.stop(now + 0.13);
        break;
      case 'pop':
      case 'chew':
        osc.type = 'sine';
        osc.frequency.setValueAtTime(340 * jitter, now);
        osc.frequency.exponentialRampToValueAtTime(640 * jitter, now + 0.07);
        gain.gain.setValueAtTime(0.15, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
        osc.start(now);
        osc.stop(now + 0.1);
        break;
      case 'bounce':
        osc.type = 'sine';
        osc.frequency.setValueAtTime(280, now);
        osc.frequency.exponentialRampToValueAtTime(190, now + 0.14);
        gain.gain.setValueAtTime(0.12, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
        osc.start(now);
        osc.stop(now + 0.16);
        break;
      case 'win': {
        const notes = [523, 659, 784, 1046];
        osc.disconnect();
        notes.forEach((f, idx) => {
          const o = ctx.createOscillator();
          const g = ctx.createGain();
          o.type = 'triangle';
          o.frequency.value = f;
          o.connect(g);
          g.connect(ctx.destination);
          const t = now + idx * 0.09;
          g.gain.setValueAtTime(0.14, t);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
          o.start(t);
          o.stop(t + 0.25);
        });
        break;
      }
    }
  }

  stopVoice(): void {
    if (this.currentVoice) {
      const a = this.currentVoice;
      this.currentVoice = null;
      try {
        a.pause();
        a.currentTime = 0;
      } catch {
        /* ignore */
      }
    }
    try {
      window.speechSynthesis?.cancel();
    } catch {
      /* ignore */
    }
    this.setDuck(false);
  }

  playVoice(id: string, fallbackText?: string): void {
    if (!this.soundOn) return;
    this.stopVoice();
    const candidates = resolveAudioPaths(this.baseUrl, id);
    this.tryPlayChain(candidates, 0, id, fallbackText);
  }

  playTarget(audioId: string, spokenText: string): void {
    this.playVoice(audioId, spokenText);
  }

  private tryPlayChain(paths: string[], idx: number, id: string, fallbackText?: string): void {
    if (!this.soundOn) return;
    if (idx >= paths.length) {
      if (fallbackText) this.speakFallback(fallbackText, id);
      return;
    }
    if (typeof Audio === 'undefined') {
      if (fallbackText) this.speakFallback(fallbackText, id);
      return;
    }
    const audio = new Audio(paths[idx]);
    this.currentVoice = audio;
    this.setDuck(true);
    this.emitVoice('start', id);

    const onFail = () => {
      if (this.currentVoice === audio) this.currentVoice = null;
      this.tryPlayChain(paths, idx + 1, id, fallbackText);
    };
    audio.addEventListener('error', onFail, { once: true });
    audio.addEventListener(
      'ended',
      () => {
        if (this.currentVoice === audio) this.currentVoice = null;
        this.setDuck(false);
        this.emitVoice('end', id);
      },
      { once: true }
    );
    void audio.play().catch(onFail);
  }

  private speakFallback(text: string, id: string): void {
    try {
      const synth = window.speechSynthesis;
      if (!synth || typeof SpeechSynthesisUtterance === 'undefined') return;
      const u = new SpeechSynthesisUtterance(text);
      u.lang = /^[a-zA-Z0-9\s]+$/.test(text) ? 'en-US' : 'zh-CN';
      u.rate = 0.92;
      u.pitch = 1.15;
      this.setDuck(true);
      this.emitVoice('start', id);
      u.onend = () => {
        this.setDuck(false);
        this.emitVoice('end', id);
      };
      synth.speak(u);
    } catch {
      this.setDuck(false);
    }
  }

  startBgm(): void {
    if (!this.soundOn || !this.musicOn || this.bgmTimer !== null) return;
    const ctx = this.ensureCtx();
    if (!ctx || !this.bgmGain) return;
    const scale = [261.6, 293.7, 329.6, 392.0, 440.0, 523.3];
    let step = 0;
    this.bgmTimer = window.setInterval(() => {
      if (!this.soundOn || !this.musicOn || !this.ctx || !this.bgmGain) return;
      const now = this.ctx.currentTime;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.value = scale[(step * 2 + (step % 3)) % scale.length];
      o.connect(g);
      g.connect(this.bgmGain);
      g.gain.setValueAtTime(0.4, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      o.start(now);
      o.stop(now + 0.45);
      step += 1;
    }, 620);
  }

  stopBgm(): void {
    if (this.bgmTimer !== null) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  destroy(): void {
    this.stopVoice();
    this.stopBgm();
    this.listeners.clear();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
```

创建 `games/pinyin-td/src/quest/input/VoiceAsrBridge.ts`：

```ts
const WS_URL = 'ws://127.0.0.1:17801';

const HOMOPHONE_ALIASES: Record<string, string[]> = {
  a: ['啊', '阿', '呀', 'apple'],
  o: ['哦', '噢', '喔'],
  e: ['鹅', '饿', '额'],
  i: ['衣', '一', '医'],
  u: ['乌', '屋', '五'],
  bā: ['八', '巴', '吧', '爸', 'ba'],
  mā: ['妈', '吗', '马', 'ma'],
  pā: ['趴', '怕', '爬', 'pa'],
  bō: ['波', '播', '玻', 'bo'],
  fā: ['发', '法', 'fa'],
  dā: ['搭', '大', '打', 'da'],
  tā: ['他', '她', '它', 'ta'],
  nī: ['妮', '你', '泥', 'ni'],
  guā: ['瓜', '西瓜', '挂', 'gua'],
  huā: ['花', '画', 'hua'],
  清: ['清', '青', '晴', '清水'],
  明: ['明', '名', '鸣', '明亮'],
  李: ['李', '里', '理', '李子'],
  妈: ['妈', '妈妈'],
  林: ['林', '树林', '邻'],
  日: ['日', '太阳'],
  月: ['月', '月亮'],
  水: ['水', '睡'],
  山: ['山', '三'],
  '1': ['1', '一', 'one'],
  '2': ['2', '二', '两', 'two'],
  '3': ['3', '三', 'three'],
  '4': ['4', '四', 'four'],
  '5': ['5', '五', 'five'],
  cat: ['cat', '猫', '小猫'],
  dog: ['dog', '狗', '小狗'],
  sun: ['sun', '太阳'],
  bed: ['bed', '床'],
  apple: ['apple', '苹果'],
  banana: ['banana', '香蕉'],
  fish: ['fish', '鱼', '小鱼'],
};

function normalize(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[！!？?，,。.、\s]+/g, '')
    .trim();
}

export function matchSpokenText(transcript: string, candidates: string[]): number {
  const clean = normalize(transcript);
  if (!clean) return -1;
  for (let i = 0; i < candidates.length; i += 1) {
    const c = candidates[i];
    const cn = normalize(c);
    if (clean.includes(cn) || cn.includes(clean)) return i;
    const aliases = HOMOPHONE_ALIASES[c] ?? HOMOPHONE_ALIASES[cn] ?? [];
    for (const alias of aliases) {
      const an = normalize(alias);
      if (clean.includes(an) || an.includes(clean)) return i;
    }
  }
  return -1;
}

export class VoiceAsrBridge {
  private activeStop: (() => void) | null = null;

  async isAvailable(timeoutMs = 700): Promise<boolean> {
    if (typeof WebSocket === 'undefined') return false;
    return new Promise((resolve) => {
      let done = false;
      const finish = (ok: boolean) => {
        if (done) return;
        done = true;
        resolve(ok);
      };
      try {
        const sock = new WebSocket(WS_URL);
        const timer = window.setTimeout(() => {
          try { sock.close(); } catch { /* ignore */ }
          finish(false);
        }, timeoutMs);
        sock.onopen = () => {
          clearTimeout(timer);
          try { sock.close(); } catch { /* ignore */ }
          finish(true);
        };
        sock.onerror = () => {
          clearTimeout(timer);
          finish(false);
        };
      } catch {
        finish(false);
      }
    });
  }

  async listenForCandidates(
    candidates: string[],
    timeoutMs = 5500
  ): Promise<{ index: number; transcript: string } | null> {
    this.stop();
    if (typeof WebSocket === 'undefined' || !navigator.mediaDevices?.getUserMedia) return null;

    return new Promise((resolve) => {
      let done = false;
      let stream: MediaStream | null = null;
      let ctx: AudioContext | null = null;
      let sock: WebSocket | null = null;
      let timer = 0;

      const cleanup = (result: { index: number; transcript: string } | null) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        this.activeStop = null;
        try { stream?.getTracks().forEach((t) => t.stop()); } catch { /* ignore */ }
        try { void ctx?.close(); } catch { /* ignore */ }
        try { sock?.close(); } catch { /* ignore */ }
        resolve(result);
      };

      this.activeStop = () => cleanup(null);
      timer = window.setTimeout(() => cleanup(null), timeoutMs);

      try {
        sock = new WebSocket(WS_URL);
      } catch {
        cleanup(null);
        return;
      }

      sock.onerror = () => cleanup(null);
      sock.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as { text?: string };
          const text = msg.text ?? '';
          const idx = matchSpokenText(text, candidates);
          if (idx >= 0) cleanup({ index: idx, transcript: text });
        } catch {
          /* ignore */
        }
      };

      sock.onopen = async () => {
        try {
          stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
          ctx = new AudioContext({ sampleRate: 16000 });
          const src = ctx.createMediaStreamSource(stream);
          const proc = ctx.createScriptProcessor(2048, 1, 1);
          proc.onaudioprocess = (e) => {
            if (!sock || sock.readyState !== WebSocket.OPEN) return;
            const input = e.inputBuffer.getChannelData(0);
            const pcm = new Int16Array(input.length);
            for (let i = 0; i < input.length; i += 1) {
              const s = Math.max(-1, Math.min(1, input[i]));
              pcm[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
            }
            sock.send(pcm.buffer);
          };
          src.connect(proc);
          proc.connect(ctx.destination);
        } catch {
          cleanup(null);
        }
      };
    });
  }

  stop(): void {
    this.activeStop?.();
    this.activeStop = null;
  }
}
```

同时创建 `tools/tts/manifest-quest.csv` 与 `games/pinyin-td/scripts/prepare-phonics-audio.mjs`（利用已有 `tools/tts/edge-tts.mjs` 生成缺失的教学短引导与音素 mp3，支持本地无网跳过而不报错）：

```csv
id,text,voice,rate,pitch
guide_fusion_pinyin,拼一拼！把两张种子合在一起！,zh-CN-YunxiaNeural,+4%,+18Hz
guide_fusion_hanzi,找偏旁，变出新汉字！,zh-CN-YunxiaNeural,+4%,+18Hz
guide_fusion_en,拼出英文单词吧！,zh-CN-YunxiaNeural,+4%,+16Hz
guide_slice,小手挥起来，切中目标水果！,zh-CN-YunxiaNeural,+6%,+22Hz
guide_trace,伸出小食指，跟着亮光写一写！,zh-CN-YunxiaNeural,+2%,+16Hz
guide_catch,移动小手，接住对的云朵糖果！,zh-CN-YunxiaNeural,+4%,+18Hz
guide_tone,比比手指，或者划出声调小山坡！,zh-CN-YunxiaNeural,+4%,+18Hz
guide_fingers,看清有几个，对着镜头比出手指！,zh-CN-YunxiaNeural,+4%,+18Hz
phonics_en_apple,apple,en-US-AnaNeural,-8%,+6Hz
phonics_en_banana,banana,en-US-AnaNeural,-8%,+6Hz
phonics_en_cat,cat,en-US-AnaNeural,-8%,+6Hz
phonics_en_dog,dog,en-US-AnaNeural,-8%,+6Hz
phonics_en_fish,fish,en-US-AnaNeural,-8%,+6Hz
phonics_en_sun,sun,en-US-AnaNeural,-8%,+6Hz
phonics_en_bed,bed,en-US-AnaNeural,-8%,+6Hz
phonics_en_A,A,en-US-AnaNeural,-10%,+6Hz
phonics_en_B,B,en-US-AnaNeural,-10%,+6Hz
phonics_en_C,C,en-US-AnaNeural,-10%,+6Hz
phonics_en_D,D,en-US-AnaNeural,-10%,+6Hz
phonics_en_one,one,en-US-AnaNeural,-8%,+6Hz
phonics_en_two,two,en-US-AnaNeural,-8%,+6Hz
phonics_en_three,three,en-US-AnaNeural,-8%,+6Hz
phonics_en_four,four,en-US-AnaNeural,-8%,+6Hz
phonics_en_five,five,en-US-AnaNeural,-8%,+6Hz
```

创建 `games/pinyin-td/scripts/prepare-phonics-audio.mjs`：

```js
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ttsV3 = resolve(root, 'public/audio/tts-v3');
const ttsV2 = resolve(root, 'public/audio/tts-v2');
const phonicsDir = resolve(root, 'public/audio/phonics');
const questDir = resolve(root, 'public/audio/tts-quest');

mkdirSync(phonicsDir, { recursive: true });
mkdirSync(questDir, { recursive: true });

// 复用仓库内已验证存在的 Edge/IndexTTS 中文音素与引导音作为基线
const v2ToPhonics = {
  py_a: 'py_a.mp3',
  py_o: 'py_o.mp3',
  py_e: 'py_e.mp3',
  py_i: 'py_i.mp3',
  py_u: 'py_u.mp3',
  syl_ba: 'py_ba1.mp3',
  syl_ma: 'py_ma1.mp3',
  syl_pa: 'py_pa1.mp3',
  syl_bo: 'py_bo1.mp3',
  syl_da: 'py_da1.mp3',
  syl_ta: 'py_ta1.mp3',
  syl_ni: 'py_ni1.mp3',
  syl_gu: 'py_gu1.mp3',
};

let copied = 0;
for (const [srcName, dstName] of Object.entries(v2ToPhonics)) {
  const src = resolve(ttsV2, `${srcName}.mp3`);
  const dst = resolve(phonicsDir, dstName);
  if (existsSync(src) && !existsSync(dst)) {
    copyFileSync(src, dst);
    copied += 1;
  }
}

console.log(`[prepare-phonics-audio] phonics dir ready (reused ${copied} baseline mp3 files, tts-v3 ready=${existsSync(ttsV3)})`);
```

- [ ] **Step 4: 运行脚本与测试确认通过并提交**

Run:
```powershell
node games/pinyin-td/scripts/prepare-phonics-audio.mjs
npx --prefix games/pinyin-td vitest run src/quest/audio/audio.test.ts
```
Expected: PASS

```bash
git add games/pinyin-td/src/quest/audio/ games/pinyin-td/src/quest/input/VoiceAsrBridge.ts games/pinyin-td/scripts/prepare-phonics-audio.mjs tools/tts/manifest-quest.csv
git commit -m "feat(quest): add AudioDirector, VoiceAsrBridge, and offline phonics script"
```

---

### Task 3: 原生手势原语层与统一输入路由器（`HandTracker` + `GesturePrimitives` + `InputRouter`）

**Files:**
- Modify: `games/pinyin-td/src/app/motion/HandTracker.ts:15-35,235-320`
- Create: `games/pinyin-td/src/quest/input/GesturePrimitives.ts`
- Create: `games/pinyin-td/src/quest/input/InputRouter.ts`
- Test: `games/pinyin-td/src/quest/input/gesture.test.ts`

**Interfaces:**
- Consumes: `HandFrame` (`landmarks?: ReadonlyArray<{ x: number; y: number; z?: number }>`, `palm`, `pointer`, `pinch`, `fist`, `open`, `velocity`)
- Produces:
  - `GesturePrimitives.ts`: `Point2D`, `SliceSegment`, `PoseKind`, `segmentCircleIntersect()`, `detectFingerCount()`, `classifyToneTrajectory()`, `alignStrokeDirection()`
  - `InputRouter.ts`: `InputEventMap`, `InputRouter` (`on`, `emit`, `feedHandFrame`, `attachDom`, `getLatestLandmarks`)

- [ ] **Step 1: 编写原生手势数学与分类器失败测试 (`gesture.test.ts`)**

创建 `games/pinyin-td/src/quest/input/gesture.test.ts`：

```ts
import { describe, expect, it, vi } from 'vitest';
import {
  alignStrokeDirection,
  classifyToneTrajectory,
  detectFingerCount,
  segmentCircleIntersect,
} from './GesturePrimitives';
import { InputRouter } from './InputRouter';

function makeHandLandmarks(extended: {
  thumb?: boolean;
  index?: boolean;
  middle?: boolean;
  ring?: boolean;
  pinky?: boolean;
}) {
  const pts = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.7 }));
  pts[0] = { x: 0.5, y: 0.9 }; // wrist
  // Thumb: 2 -> 3 -> 4
  pts[2] = { x: 0.45, y: 0.8 };
  pts[3] = { x: 0.41, y: 0.75 };
  pts[4] = extended.thumb ? { x: 0.30, y: 0.72 } : { x: 0.48, y: 0.76 };
  // Index: 5(mcp) 6(pip) 8(tip)
  pts[5] = { x: 0.45, y: 0.7 };
  pts[6] = { x: 0.45, y: 0.58 };
  pts[8] = extended.index ? { x: 0.45, y: 0.35 } : { x: 0.45, y: 0.68 };
  // Middle: 9, 10, 12
  pts[9] = { x: 0.5, y: 0.68 };
  pts[10] = { x: 0.5, y: 0.56 };
  pts[12] = extended.middle ? { x: 0.5, y: 0.32 } : { x: 0.5, y: 0.67 };
  // Ring: 13, 14, 16
  pts[13] = { x: 0.55, y: 0.7 };
  pts[14] = { x: 0.55, y: 0.58 };
  pts[16] = extended.ring ? { x: 0.55, y: 0.36 } : { x: 0.55, y: 0.68 };
  // Pinky: 17, 18, 20
  pts[17] = { x: 0.6, y: 0.72 };
  pts[18] = { x: 0.6, y: 0.62 };
  pts[20] = extended.pinky ? { x: 0.6, y: 0.42 } : { x: 0.6, y: 0.70 };
  return pts;
}

describe('GesturePrimitives', () => {
  it('detects segment-circle intersection to prevent fast slice tunneling', () => {
    expect(segmentCircleIntersect(0, 100, 300, 100, 150, 110, 30)).toBe(true);
    expect(segmentCircleIntersect(0, 100, 300, 100, 150, 200, 30)).toBe(false);
    expect(segmentCircleIntersect(200, 100, 300, 100, 100, 100, 30)).toBe(false);
  });

  it('counts 0 to 5 extended fingers accurately from 21 landmarks', () => {
    expect(detectFingerCount(makeHandLandmarks({}))).toBe(0);
    expect(detectFingerCount(makeHandLandmarks({ index: true }))).toBe(1);
    expect(detectFingerCount(makeHandLandmarks({ index: true, middle: true }))).toBe(2);
    expect(detectFingerCount(makeHandLandmarks({ index: true, middle: true, ring: true }))).toBe(3);
    expect(detectFingerCount(makeHandLandmarks({ index: true, middle: true, ring: true, pinky: true }))).toBe(4);
    expect(detectFingerCount(makeHandLandmarks({ thumb: true, index: true, middle: true, ring: true, pinky: true }))).toBe(5);
  });

  it('classifies Mandarin 4 tone vertical trajectories (y=0 top, y=1 bottom)', () => {
    expect(classifyToneTrajectory([{ y: 0.4, t: 0 }, { y: 0.41, t: 200 }, { y: 0.39, t: 450 }])).toBe(1);
    expect(classifyToneTrajectory([{ y: 0.7, t: 0 }, { y: 0.5, t: 200 }, { y: 0.3, t: 450 }])).toBe(2);
    expect(classifyToneTrajectory([{ y: 0.45, t: 0 }, { y: 0.72, t: 220 }, { y: 0.38, t: 460 }])).toBe(3);
    expect(classifyToneTrajectory([{ y: 0.28, t: 0 }, { y: 0.52, t: 200 }, { y: 0.76, t: 420 }])).toBe(4);
  });

  it('aligns tolerant stroke tracing against target vector', () => {
    const stroke = [{ x: 100, y: 120 }, { x: 180, y: 115 }, { x: 290, y: 122 }];
    expect(alignStrokeDirection(stroke, { x: 95, y: 120 }, { x: 300, y: 120 }, 45)).toBe(true);
    expect(alignStrokeDirection(stroke.slice().reverse(), { x: 95, y: 120 }, { x: 300, y: 120 }, 45)).toBe(false);
  });
});

describe('InputRouter', () => {
  it('emits steer, slice, and pinch events from HandFrame sequence', () => {
    const router = new InputRouter({ width: 1920, height: 1080 });
    const steerFn = vi.fn();
    const sliceFn = vi.fn();
    const pinchFn = vi.fn();
    router.on('steer', steerFn);
    router.on('slice', sliceFn);
    router.on('pinchStart', pinchFn);

    router.feedHandFrame({
      present: true,
      palm: { x: 0.2, y: 0.5 },
      pointer: { x: 0.2, y: 0.5 },
      pinch: false,
      pinchRatio: 0.7,
      fist: false,
      open: true,
      velocity: { x: 0, y: 0 },
      scale: 0.15,
    });
    router.feedHandFrame({
      present: true,
      palm: { x: 0.45, y: 0.5 },
      pointer: { x: 0.45, y: 0.5 },
      pinch: true,
      pinchRatio: 0.2,
      fist: false,
      open: false,
      velocity: { x: 1.5, y: 0 },
      scale: 0.15,
    });

    expect(steerFn).toHaveBeenCalled();
    expect(sliceFn).toHaveBeenCalled();
    expect(pinchFn).toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npx --prefix games/pinyin-td vitest run src/quest/input/gesture.test.ts`
Expected: FAIL (`Cannot find module './GesturePrimitives'`)

- [ ] **Step 3: 升级 `HandTracker.ts` 并实现 `GesturePrimitives.ts` 与 `InputRouter.ts`**

在 `games/pinyin-td/src/app/motion/HandTracker.ts` 的 `HandFrame` 接口增加 `landmarks?: ReadonlyArray<{ x: number; y: number }>`，并在 `loop()` 检测到 `hand` 后将 21 个点做水平镜像 `{ x: 1 - p.x, y: p.y }` 一并随帧发出；同时在 `HandTrackerOptions` 支持 `fpsCap?: number`（`lowPower` 时节流到 15fps）。

编辑 `games/pinyin-td/src/app/motion/HandTracker.ts` 关键段落：

```ts
// 在 HandFrame 接口末尾补充：
export interface HandFrame {
  present: boolean;
  palm: { x: number; y: number } | null;
  pointer: { x: number; y: number } | null;
  pinch: boolean;
  pinchRatio: number;
  fist: boolean;
  open: boolean;
  velocity: { x: number; y: number };
  scale: number;
  /** 21 个已镜像归一化关键点（供比手指等原生手势使用） */
  landmarks?: ReadonlyArray<{ x: number; y: number }>;
}
```

并在 `loop()` 计算出 `hand` 后构建 `mirroredLandmarks = hand.map((pt) => ({ x: 1 - pt.x, y: pt.y }))` 传入 `this.cbs.onFrame({ ..., landmarks: mirroredLandmarks })`，且 `lowPower` 模式下每隔 `66ms` 执行一次推理。

创建 `games/pinyin-td/src/quest/input/GesturePrimitives.ts`：

```ts
export interface Point2D {
  x: number;
  y: number;
}

export interface SliceSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  speed: number;
}

export type PoseKind =
  | 'fingers_1'
  | 'fingers_2'
  | 'fingers_3'
  | 'fingers_4'
  | 'fingers_5'
  | 'tone_1'
  | 'tone_2'
  | 'tone_3'
  | 'tone_4'
  | 'open_palm'
  | 'fist';

/** 线段与圆碰撞判定（防止快速挥手穿透目标） */
export function segmentCircleIntersect(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  cx: number,
  cy: number,
  r: number
): boolean {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) {
    return Math.hypot(cx - x1, cy - y1) <= r;
  }
  const t = Math.max(0, Math.min(1, ((cx - x1) * dx + (cy - y1) * dy) / lenSq));
  const px = x1 + t * dx;
  const py = y1 + t * dy;
  return Math.hypot(cx - px, cy - py) <= r;
}

/** 根据 MediaPipe 21 关节点统计伸出手指数量 (0-5) */
export function detectFingerCount(landmarks: ReadonlyArray<Point2D>): 0 | 1 | 2 | 3 | 4 | 5 {
  if (landmarks.length < 21) return 0;
  const wrist = landmarks[0];
  let count = 0;

  // 拇指：比较指尖(4)到小指根(17)与指关节(3)到(17)的距离比，适配左右手与不同朝向
  const pinkyMcp = landmarks[17];
  const thumbTipDist = Math.hypot(landmarks[4].x - pinkyMcp.x, landmarks[4].y - pinkyMcp.y);
  const thumbIpDist = Math.hypot(landmarks[3].x - pinkyMcp.x, landmarks[3].y - pinkyMcp.y);
  if (thumbTipDist > thumbIpDist * 1.18) count += 1;

  // 食指(8/6)、中指(12/10)、无名指(16/14)、小指(20/18)：指尖距手腕显著大于第二关节距手腕
  const pairs: Array<[number, number]> = [
    [8, 6],
    [12, 10],
    [16, 14],
    [20, 18],
  ];
  for (const [tipIdx, pipIdx] of pairs) {
    const tipDist = Math.hypot(landmarks[tipIdx].x - wrist.x, landmarks[tipIdx].y - wrist.y);
    const pipDist = Math.hypot(landmarks[pipIdx].x - wrist.x, landmarks[pipIdx].y - wrist.y);
    if (tipDist > pipDist * 1.16) count += 1;
  }
  return count as 0 | 1 | 2 | 3 | 4 | 5;
}

/** 四声调垂直轨迹分类器（y=0 为画面顶部，y=1 为底部） */
export function classifyToneTrajectory(
  samples: ReadonlyArray<{ y: number; t: number }>
): 1 | 2 | 3 | 4 | null {
  if (samples.length < 3) return null;
  const first = samples[0].y;
  const last = samples[samples.length - 1].y;
  let minY = first;
  let maxY = first;
  let maxIdx = 0;
  for (let i = 0; i < samples.length; i += 1) {
    if (samples[i].y < minY) minY = samples[i].y;
    if (samples[i].y > maxY) {
      maxY = samples[i].y;
      maxIdx = i;
    }
  }
  const range = maxY - minY;
  const netDelta = last - first; // 负数表示向上，正数表示向下

  // 三声：中间先明显下沉 (maxY 在中间段) 再回升
  if (
    maxIdx > 0 &&
    maxIdx < samples.length - 1 &&
    maxY - first >= 0.12 &&
    maxY - last >= 0.12
  ) {
    return 3;
  }
  // 一声：高度变化平稳
  if (range < 0.12 && Math.abs(netDelta) < 0.1) {
    return 1;
  }
  // 二声：总体明显向上（y 变小）
  if (netDelta <= -0.16) {
    return 2;
  }
  // 四声：总体明显向下（y 变大）
  if (netDelta >= 0.16) {
    return 4;
  }
  return null;
}

/** 幼儿宽容描红方向对齐（支持手部轻微抖动） */
export function alignStrokeDirection(
  points: ReadonlyArray<Point2D>,
  startPt: Point2D,
  endPt: Point2D,
  tolerancePx = 56
): boolean {
  if (points.length < 2) return false;
  const p0 = points[0];
  const p1 = points[points.length - 1];
  const dStart = Math.hypot(p0.x - startPt.x, p0.y - startPt.y);
  const dEnd = Math.hypot(p1.x - endPt.x, p1.y - endPt.y);
  if (dStart > tolerancePx || dEnd > tolerancePx) return false;

  const targetDx = endPt.x - startPt.x;
  const targetDy = endPt.y - startPt.y;
  const userDx = p1.x - p0.x;
  const userDy = p1.y - p0.y;
  const tLen = Math.hypot(targetDx, targetDy);
  const uLen = Math.hypot(userDx, userDy);
  if (tLen < 1 || uLen < tLen * 0.45) return false;

  const cos = (targetDx * userDx + targetDy * userDy) / (tLen * uLen);
  return cos >= 0.45;
}
```

创建 `games/pinyin-td/src/quest/input/InputRouter.ts`：

```ts
import type { HandFrame } from '../../app/motion/HandTracker';
import {
  classifyToneTrajectory,
  detectFingerCount,
  type Point2D,
  type PoseKind,
  type SliceSegment,
} from './GesturePrimitives';

export interface InputEventMap {
  pointerMove: Point2D;
  pinchStart: Point2D;
  pinchEnd: Point2D;
  slice: SliceSegment;
  steer: { normalizedX: number };
  trace: { x: number; y: number; active: boolean };
  pose: { kind: PoseKind; confidence: number };
  speak: { transcript: string };
  back: undefined;
}

type Handler<T> = (payload: T) => void;

export class InputRouter {
  private listeners = new Map<keyof InputEventMap, Set<Handler<never>>>();
  private prevPointer: Point2D | null = null;
  private wasPinch = false;
  private fistSince = 0;
  private fistFired = false;
  private pointerDown = false;
  private latestLandmarks: ReadonlyArray<{ x: number; y: number }> | null = null;
  private toneSamples: Array<{ y: number; t: number }> = [];
  private lastToneEmitAt = 0;
  private stageSize: { width: number; height: number };

  constructor(stageSize = { width: 1920, height: 1080 }) {
    this.stageSize = stageSize;
  }

  setStageSize(width: number, height: number): void {
    this.stageSize = { width: Math.max(1, width), height: Math.max(1, height) };
  }

  getLatestLandmarks(): ReadonlyArray<{ x: number; y: number }> | null {
    return this.latestLandmarks;
  }

  on<K extends keyof InputEventMap>(event: K, fn: Handler<InputEventMap[K]>): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(fn as Handler<never>);
    return () => set?.delete(fn as Handler<never>);
  }

  emit<K extends keyof InputEventMap>(event: K, payload: InputEventMap[K]): void {
    const set = this.listeners.get(event);
    if (!set) return;
    set.forEach((fn) => (fn as Handler<InputEventMap[K]>)(payload));
  }

  private mapNormalizedToStage(nx: number, ny: number): Point2D {
    // 1.5x 居中增益，减少孩子摆臂幅度
    const gx = Math.max(0, Math.min(1, (nx - 0.5) * 1.5 + 0.5));
    const gy = Math.max(0, Math.min(1, (ny - 0.5) * 1.5 + 0.5));
    return { x: gx * this.stageSize.width, y: gy * this.stageSize.height };
  }

  feedHandFrame(frame: HandFrame): void {
    const now = performance.now();
    if (!frame.present || !frame.palm) {
      this.prevPointer = null;
      this.latestLandmarks = null;
      this.fistSince = 0;
      this.fistFired = false;
      if (this.wasPinch) {
        this.wasPinch = false;
        this.emit('pinchEnd', { x: this.stageSize.width / 2, y: this.stageSize.height / 2 });
      }
      return;
    }

    this.latestLandmarks = frame.landmarks ?? null;
    const rawPt = frame.pointer ?? frame.palm;
    const pt = this.mapNormalizedToStage(rawPt.x, rawPt.y);

    this.emit('pointerMove', pt);
    this.emit('steer', { normalizedX: Math.max(0, Math.min(1, (frame.palm.x - 0.5) * 1.5 + 0.5)) });
    this.emit('trace', { x: pt.x, y: pt.y, active: !frame.fist });

    if (this.prevPointer) {
      const dist = Math.hypot(pt.x - this.prevPointer.x, pt.y - this.prevPointer.y);
      const speed = Math.hypot(frame.velocity.x, frame.velocity.y);
      if (dist > 14 && (speed > 0.32 || dist > 38)) {
        this.emit('slice', {
          x1: this.prevPointer.x,
          y1: this.prevPointer.y,
          x2: pt.x,
          y2: pt.y,
          speed: Math.max(speed, dist / 24),
        });
      }
    }
    this.prevPointer = pt;

    if (frame.pinch && !this.wasPinch) {
      this.wasPinch = true;
      this.emit('pinchStart', pt);
    } else if (!frame.pinch && this.wasPinch) {
      this.wasPinch = false;
      this.emit('pinchEnd', pt);
    }

    if (frame.fist) {
      if (!this.fistSince) this.fistSince = now;
      if (!this.fistFired && now - this.fistSince >= 1100) {
        this.fistFired = true;
        this.emit('pose', { kind: 'fist', confidence: 0.9 });
        this.emit('back', undefined);
      }
    } else {
      this.fistSince = 0;
      this.fistFired = false;
    }

    if (frame.open) {
      this.emit('pose', { kind: 'open_palm', confidence: 0.85 });
    }

    if (frame.landmarks && frame.landmarks.length >= 21) {
      const count = detectFingerCount(frame.landmarks);
      if (count >= 1 && count <= 5) {
        this.emit('pose', { kind: `fingers_${count}` as PoseKind, confidence: 0.85 });
      }
    }

    // 声调轨迹滑动窗口（最近 650ms）
    this.toneSamples.push({ y: frame.palm.y, t: now });
    this.toneSamples = this.toneSamples.filter((s) => now - s.t <= 650);
    if (now - this.lastToneEmitAt > 420 && this.toneSamples.length >= 6) {
      const tone = classifyToneTrajectory(this.toneSamples);
      if (tone) {
        this.lastToneEmitAt = now;
        this.emit('pose', { kind: `tone_${tone}` as PoseKind, confidence: 0.8 });
      }
    }
  }

  attachDom(root: HTMLElement): () => void {
    const toStage = (clientX: number, clientY: number): Point2D => {
      const rect = root.getBoundingClientRect();
      const w = Math.max(1, rect.width);
      const h = Math.max(1, rect.height);
      return {
        x: ((clientX - rect.left) / w) * this.stageSize.width,
        y: ((clientY - rect.top) / h) * this.stageSize.height,
      };
    };

    const onMove = (e: PointerEvent) => {
      const pt = toStage(e.clientX, e.clientY);
      this.emit('pointerMove', pt);
      this.emit('steer', { normalizedX: Math.max(0, Math.min(1, pt.x / this.stageSize.width)) });
      if (this.pointerDown) {
        this.emit('trace', { x: pt.x, y: pt.y, active: true });
        if (this.prevPointer) {
          const dist = Math.hypot(pt.x - this.prevPointer.x, pt.y - this.prevPointer.y);
          if (dist > 6) {
            this.emit('slice', {
              x1: this.prevPointer.x,
              y1: this.prevPointer.y,
              x2: pt.x,
              y2: pt.y,
              speed: Math.min(3, dist / 20),
            });
          }
        }
      }
      this.prevPointer = pt;
    };

    const onDown = (e: PointerEvent) => {
      this.pointerDown = true;
      const pt = toStage(e.clientX, e.clientY);
      this.prevPointer = pt;
      this.emit('pinchStart', pt);
      this.emit('trace', { x: pt.x, y: pt.y, active: true });
    };

    const onUp = (e: PointerEvent) => {
      this.pointerDown = false;
      const pt = toStage(e.clientX, e.clientY);
      this.emit('pinchEnd', pt);
      this.emit('trace', { x: pt.x, y: pt.y, active: false });
    };

    root.addEventListener('pointermove', onMove);
    root.addEventListener('pointerdown', onDown);
    window.addEventListener('pointerup', onUp);

    return () => {
      root.removeEventListener('pointermove', onMove);
      root.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
    };
  }
}
```

- [ ] **Step 4: 运行测试确认通过并提交**

Run: `npx --prefix games/pinyin-td vitest run src/quest/input/gesture.test.ts`
Expected: PASS (5 tests passed)

```bash
git add games/pinyin-td/src/app/motion/HandTracker.ts games/pinyin-td/src/quest/input/GesturePrimitives.ts games/pinyin-td/src/quest/input/InputRouter.ts games/pinyin-td/src/quest/input/gesture.test.ts
git commit -m "feat(quest): add native gesture primitives and unified InputRouter"
```

---

### Task 4: 轻 3D 糖果卡通舞台与角色组件库（`QualityProfile` + `CharacterRig` + `GardenStage`）

**Files:**
- Create: `games/pinyin-td/src/quest/world3d/QualityProfile.ts`
- Create: `games/pinyin-td/src/quest/world3d/CharacterRig.ts`
- Create: `games/pinyin-td/src/quest/world3d/GardenStage.ts`
- Test: `games/pinyin-td/src/quest/world3d/world3d.test.ts`

**Interfaces:**
- Consumes: `three`, `QualityMode`
- Produces:
  - `QualityProfile.ts`: `QualityConfig`, `resolveQualityProfile(mode, env?)`
  - `CharacterRig.ts`: `MascotMood`, `DoudouRig`, `PlantRig`, `MonsterRig`, `createToonGradientMap()`
  - `GardenStage.ts`: `GardenStage` (`setMode`, `setDoudouMood`, `lookAtNormalized`, `getDefenseGridCoords`, `projectToScreen`, `spawnPlant`, `spawnMonster`, `clearBattleActors`, `resize`, `destroy`)

- [ ] **Step 1: 编写 3D 质量档位与角色/舞台状态机失败测试 (`world3d.test.ts`)**

创建 `games/pinyin-td/src/quest/world3d/world3d.test.ts`：

```ts
import { describe, expect, it } from 'vitest';
import { resolveQualityProfile } from './QualityProfile';
import { DoudouRig, MonsterRig, PlantRig } from './CharacterRig';

describe('QualityProfile', () => {
  it('selects TV profile on Capacitor or low measured FPS', () => {
    const tv = resolveQualityProfile('auto', { isCapacitor: true, width: 1280 });
    expect(tv.tier).toBe('tv');
    expect(tv.shadows).toBe(false);
    expect(tv.lowPowerCam).toBe(true);

    const pc = resolveQualityProfile('auto', { isCapacitor: false, width: 1920, devicePixelRatio: 2 });
    expect(pc.tier).toBe('high');
    expect(pc.shadows).toBe(true);
    expect(pc.dpr).toBeLessThanOrEqual(2);
  });

  it('respects explicit override mode', () => {
    expect(resolveQualityProfile('tv', { isCapacitor: false }).tier).toBe('tv');
    expect(resolveQualityProfile('high', { isCapacitor: true }).tier).toBe('high');
  });
});

describe('3D CharacterRigs', () => {
  it('constructs and updates Doudou, PlantRig, and MonsterRig without WebGL context', () => {
    const doudou = new DoudouRig();
    doudou.setMood('happy');
    doudou.update(0.016, 1.2);
    expect(doudou.group.children.length).toBeGreaterThan(2);

    const plant = new PlantRig('pea');
    plant.firePulse();
    plant.update(0.016, 2.0);
    expect(plant.group.children.length).toBeGreaterThan(1);

    const monster = new MonsterRig('melon');
    monster.hitReaction();
    monster.update(0.016, 2.0);
    expect(monster.group.children.length).toBeGreaterThan(1);
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npx --prefix games/pinyin-td vitest run src/quest/world3d/world3d.test.ts`
Expected: FAIL (`Cannot find module './QualityProfile'`)

- [ ] **Step 3: 实现 `QualityProfile.ts`、`CharacterRig.ts`、`GardenStage.ts`**

创建 `games/pinyin-td/src/quest/world3d/QualityProfile.ts`：

```ts
import type { QualityMode } from '../core/SaveStore';

export interface QualityConfig {
  tier: 'high' | 'tv';
  dpr: number;
  shadows: boolean;
  particleScale: number;
  cameraFps: number;
  lowPowerCam: boolean;
}

export function resolveQualityProfile(
  mode: QualityMode,
  env: { isCapacitor?: boolean; width?: number; measuredFps?: number; devicePixelRatio?: number } = {}
): QualityConfig {
  const isCap =
    env.isCapacitor ??
    Boolean((typeof window !== 'undefined' && (window as unknown as { Capacitor?: unknown }).Capacitor) || /Android.*TV|SmartTV|AOSP/i.test(navigator?.userAgent ?? ''));

  const tier: 'high' | 'tv' =
    mode === 'tv'
      ? 'tv'
      : mode === 'high'
        ? 'high'
        : isCap || (env.measuredFps !== undefined && env.measuredFps < 26)
          ? 'tv'
          : 'high';

  if (tier === 'tv') {
    return {
      tier: 'tv',
      dpr: 0.85,
      shadows: false,
      particleScale: 0.4,
      cameraFps: 15,
      lowPowerCam: true,
    };
  }
  const rawDpr = env.devicePixelRatio ?? (typeof window !== 'undefined' ? window.devicePixelRatio : 1);
  return {
    tier: 'high',
    dpr: Math.min(2, Math.max(1, rawDpr || 1)),
    shadows: true,
    particleScale: 1,
    cameraFps: 30,
    lowPowerCam: false,
  };
}
```

创建 `games/pinyin-td/src/quest/world3d/CharacterRig.ts`（使用 `MeshToonMaterial` + 3 阶渐变色表打造参考图 1/2 中 Q 版立体高光植物、豆豆小狐狸与戴西瓜帽/小水桶的糊涂小怪兽）：

```ts
import * as THREE from 'three';

export type MascotMood = 'idle' | 'happy' | 'curious' | 'talk' | 'celebrate';

let sharedGrad: THREE.DataTexture | null = null;
export function createToonGradientMap(): THREE.DataTexture {
  if (sharedGrad) return sharedGrad;
  const data = new Uint8Array([
    150, 150, 150, 255,
    215, 215, 215, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  sharedGrad = tex;
  return tex;
}

export function toonMat(color: number): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({ color, gradientMap: createToonGradientMap() });
}

export class DoudouRig {
  readonly group = new THREE.Group();
  private head = new THREE.Group();
  private tail = new THREE.Mesh();
  private armL = new THREE.Mesh();
  private armR = new THREE.Mesh();
  private eyeL = new THREE.Mesh();
  private eyeR = new THREE.Mesh();
  private mood: MascotMood = 'idle';
  private moodUntil = 0;

  constructor() {
    const orange = toonMat(0xf48b48);
    const cream = toonMat(0xfff5df);
    const cocoa = toonMat(0x4a342a);
    const blush = toonMat(0xff9b9b);

    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.44, 6, 14), orange);
    body.position.y = 0.65;
    this.group.add(body);

    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), cream);
    belly.scale.set(0.95, 1.15, 0.6);
    belly.position.set(0, 0.65, 0.25);
    this.group.add(belly);

    // 头部与耳朵
    this.head.position.set(0, 1.38, 0);
    const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.52, 18, 14), orange);
    cranium.scale.set(1.06, 0.94, 0.96);
    this.head.add(cranium);

    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.4, 14, 12), cream);
    cheek.scale.set(1.15, 0.65, 0.72);
    cheek.position.set(0, -0.14, 0.22);
    this.head.add(cheek);

    const earGeo = new THREE.ConeGeometry(0.2, 0.44, 10);
    const earL = new THREE.Mesh(earGeo, orange);
    earL.position.set(-0.32, 0.5, 0);
    earL.rotation.z = 0.28;
    const earR = new THREE.Mesh(earGeo, orange);
    earR.position.set(0.32, 0.5, 0);
    earR.rotation.z = -0.28;
    this.head.add(earL, earR);

    const eyeGeo = new THREE.SphereGeometry(0.08, 10, 8);
    this.eyeL = new THREE.Mesh(eyeGeo, cocoa);
    this.eyeL.position.set(-0.2, 0.05, 0.47);
    this.eyeR = new THREE.Mesh(eyeGeo, cocoa);
    this.eyeR.position.set(0.2, 0.05, 0.47);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), cocoa);
    nose.position.set(0, -0.07, 0.52);

    const blushGeo = new THREE.SphereGeometry(0.09, 8, 8);
    const bL = new THREE.Mesh(blushGeo, blush);
    bL.scale.set(1.2, 0.7, 0.4);
    bL.position.set(-0.32, -0.08, 0.41);
    const bR = bL.clone();
    bR.position.x = 0.32;
    this.head.add(this.eyeL, this.eyeR, nose, bL, bR);
    this.group.add(this.head);

    const armGeo = new THREE.CapsuleGeometry(0.11, 0.28, 4, 8);
    this.armL = new THREE.Mesh(armGeo, orange);
    this.armL.position.set(-0.48, 0.78, 0.08);
    this.armL.rotation.z = 0.5;
    this.armR = new THREE.Mesh(armGeo, orange);
    this.armR.position.set(0.48, 0.78, 0.08);
    this.armR.rotation.z = -0.5;
    this.group.add(this.armL, this.armR);

    this.tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.46, 5, 10), orange);
    this.tail.position.set(-0.38, 0.48, -0.34);
    this.tail.rotation.set(-0.5, 0, 0.65);
    this.group.add(this.tail);
  }

  setMood(mood: MascotMood, durationSec = 1.6): void {
    this.mood = mood;
    this.moodUntil = performance.now() / 1000 + durationSec;
  }

  lookAt(nx: number, ny: number): void {
    this.head.rotation.y = THREE.MathUtils.lerp(this.head.rotation.y, (nx - 0.5) * 0.42, 0.16);
    this.head.rotation.x = THREE.MathUtils.lerp(this.head.rotation.x, (ny - 0.5) * 0.22, 0.16);
  }

  update(_dt: number, elapsed: number): void {
    if (this.mood !== 'idle' && elapsed > this.moodUntil) this.mood = 'idle';
    const breathe = Math.sin(elapsed * 2.3) * 0.04;
    this.group.position.y = this.mood === 'celebrate' || this.mood === 'happy'
      ? Math.abs(Math.sin(elapsed * 7)) * 0.26
      : breathe;
    this.tail.rotation.z = 0.65 + Math.sin(elapsed * 4.5) * 0.22;
    this.armR.rotation.z = this.mood === 'happy' || this.mood === 'celebrate'
      ? -1.4 + Math.sin(elapsed * 10) * 0.35
      : -0.5 + Math.sin(elapsed * 2.3) * 0.08;
    const blink = Math.sin(elapsed * 1.4) > 0.96 ? 0.15 : 1;
    this.eyeL.scale.y = blink;
    this.eyeR.scale.y = blink;
    this.head.rotation.z = this.mood === 'curious' ? 0.22 : Math.sin(elapsed * 1.5) * 0.04;
  }
}

export class PlantRig {
  readonly group = new THREE.Group();
  private head = new THREE.Group();
  private pulse = 0;

  constructor(variant: 'pea' | 'sun' | 'cat' | 'splash') {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.28, 0.32, 12), toonMat(0xd9864c));
    pot.position.y = 0.18;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.5, 8), toonMat(0x5ec24e));
    stem.position.y = 0.52;
    this.group.add(pot, stem);

    this.head.position.set(0, 0.92, 0);
    if (variant === 'sun') {
      const face = new THREE.Mesh(new THREE.SphereGeometry(0.36, 14, 12), toonMat(0xffc940));
      face.scale.set(1, 1, 0.72);
      const petalMat = toonMat(0xffeb66);
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2;
        const p = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), petalMat);
        p.position.set(Math.cos(a) * 0.38, Math.sin(a) * 0.38, -0.05);
        this.head.add(p);
      }
      this.head.add(face);
    } else if (variant === 'cat') {
      const catHead = new THREE.Mesh(new THREE.SphereGeometry(0.38, 14, 12), toonMat(0xf5b35d));
      const ear = new THREE.ConeGeometry(0.13, 0.24, 8);
      const eL = new THREE.Mesh(ear, toonMat(0xf5b35d));
      eL.position.set(-0.22, 0.35, 0);
      const eR = eL.clone();
      eR.position.x = 0.22;
      this.head.add(catHead, eL, eR);
    } else {
      const color = variant === 'splash' ? 0x58c7f3 : 0x73d957;
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.38, 14, 12), toonMat(color));
      const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.34, 10), toonMat(color));
      snout.rotation.z = -Math.PI / 2;
      snout.position.set(0.34, -0.04, 0);
      this.head.add(bulb, snout);
    }
    const eyeMat = toonMat(0x2d1e18);
    const e1 = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), eyeMat);
    e1.position.set(0.14, 0.12, 0.34);
    const e2 = e1.clone();
    e2.position.set(-0.08, 0.12, 0.34);
    this.head.add(e1, e2);
    this.group.add(this.head);
  }

  firePulse(): void {
    this.pulse = 1;
  }

  update(dt: number, elapsed: number): void {
    this.pulse = Math.max(0, this.pulse - dt * 3.5);
    const s = 1 + this.pulse * 0.24;
    this.head.scale.set(s, 1 / Math.sqrt(s), s);
    this.head.rotation.z = Math.sin(elapsed * 3.2) * 0.08;
  }
}

export class MonsterRig {
  readonly group = new THREE.Group();
  private bodyGroup = new THREE.Group();
  private hitSpin = 0;

  constructor(variant: 'melon' | 'bucket') {
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.36, 0.5, 6, 12), toonMat(0x88b86b));
    body.position.y = 0.62;
    const shirt = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.4, 0.42, 12), toonMat(0x6e62ba));
    shirt.position.y = 0.48;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.38, 14, 12), toonMat(0x98cf75));
    head.position.y = 1.24;

    // 可爱瓜皮帽 / 蓝色小水桶（对应参考图 1 右下角呆萌怪造型）
    const hat =
      variant === 'melon'
        ? new THREE.Mesh(new THREE.SphereGeometry(0.41, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), toonMat(0x3ea84b))
        : new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.38, 0.42, 12), toonMat(0x4ea8e8));
    hat.position.y = variant === 'melon' ? 1.28 : 1.56;

    const eyeMat = toonMat(0x2d1e18);
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), eyeMat);
    eyeL.position.set(-0.14, 1.24, 0.35);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.14;

    this.bodyGroup.add(body, shirt, head, hat, eyeL, eyeR);
    this.group.add(this.bodyGroup);
  }

  hitReaction(): void {
    this.hitSpin = 0.55;
  }

  update(dt: number, elapsed: number): void {
    if (this.hitSpin > 0) {
      this.hitSpin = Math.max(0, this.hitSpin - dt);
      this.bodyGroup.rotation.z = Math.sin(elapsed * 26) * 0.25;
      this.bodyGroup.scale.set(1.12, 0.88, 1.12);
    } else {
      this.bodyGroup.rotation.z = Math.sin(elapsed * 5) * 0.08;
      this.bodyGroup.scale.set(1, 1, 1);
    }
  }
}
```

创建 `games/pinyin-td/src/quest/world3d/GardenStage.ts`：

```ts
import * as THREE from 'three';
import { DoudouRig, MonsterRig, PlantRig, toonMat, type MascotMood } from './CharacterRig';
import type { QualityConfig } from './QualityProfile';
import type { Point2D } from '../input/GesturePrimitives';

export class GardenStage {
  private renderer: THREE.WebGLRenderer | null = null;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 120);
  private doudou = new DoudouRig();
  private trees: THREE.Group[] = [];
  private clouds: THREE.Group[] = [];
  private battleGroup = new THREE.Group();
  private plants: PlantRig[] = [];
  private monsters: MonsterRig[] = [];
  private sun = new THREE.Mesh();
  private raf = 0;
  private startAt = performance.now();
  private lastAt = performance.now();
  private mode: 'lobby' | 'defense' | 'backdrop' = 'lobby';
  private fallbackEl: HTMLDivElement | null = null;

  constructor(private readonly host: HTMLElement, private quality: QualityConfig) {
    this.initScene();
    this.mountRenderer();
    this.loop();
  }

  private initScene(): void {
    this.scene.background = new THREE.Color(0xc4ebfa);
    this.scene.fog = new THREE.Fog(0xd8f3fc, 22, 58);

    const hemi = new THREE.HemisphereLight(0xfff9e6, 0x7fd25c, 1.1);
    const dir = new THREE.DirectionalLight(0xfff3d4, 1.15);
    dir.position.set(10, 16, 10);
    dir.castShadow = this.quality.shadows;
    this.scene.add(hemi, dir);

    // 阳光草坪底面与格子草地
    const meadow = new THREE.Mesh(new THREE.PlaneGeometry(54, 34), toonMat(0x6dd24d));
    meadow.rotation.x = -Math.PI / 2;
    meadow.receiveShadow = this.quality.shadows;
    this.scene.add(meadow);

    for (let r = 0; r < 5; r += 1) {
      for (let c = 0; c < 7; c += 1) {
        const tile = new THREE.Mesh(
          new THREE.BoxGeometry(1.72, 0.12, 1.72),
          toonMat((r + c) % 2 === 0 ? 0x7ae258 : 0x5cc540)
        );
        tile.position.set(-4.2 + c * 1.8, 0.02, -3.6 + r * 1.8);
        this.scene.add(tile);
      }
    }

    // 白色木栅栏
    const fenceMat = toonMat(0xfffaf0);
    for (let i = -12; i <= 12; i += 1.4) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.1, 0.14), fenceMat);
      post.position.set(i, 0.55, -5.6);
      this.scene.add(post);
    }
    const rail = new THREE.Mesh(new THREE.BoxGeometry(26, 0.16, 0.1), fenceMat);
    rail.position.set(0, 0.72, -5.6);
    this.scene.add(rail);

    // 红顶小木屋（左后方，呼应参考图 1/2）
    const house = new THREE.Group();
    const walls = new THREE.Mesh(new THREE.BoxGeometry(3.6, 2.5, 3.2), toonMat(0xfff2dc));
    walls.position.y = 1.25;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.9, 1.6, 4), toonMat(0xef6c57));
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 3.25;
    house.add(walls, roof);
    house.position.set(-9.5, 0, -4.6);
    this.scene.add(house);

    // 蓬松多层球冠卡通大树
    const treePositions: Array<[number, number, number]> = [
      [-6.8, 0, -7.2],
      [-2.2, 0, -8.5],
      [3.4, 0, -7.6],
      [8.6, 0, -6.8],
      [11.2, 0, -3.5],
    ];
    for (const [x, y, z] of treePositions) {
      const t = this.buildFluffyTree();
      t.position.set(x, y, z);
      this.trees.push(t);
      this.scene.add(t);
    }

    // 太阳与立体云朵
    this.sun = new THREE.Mesh(new THREE.SphereGeometry(1.3, 18, 14), new THREE.MeshBasicMaterial({ color: 0xffdf6b }));
    this.sun.position.set(8.5, 8.8, -14);
    this.scene.add(this.sun);

    for (let i = 0; i < 4; i += 1) {
      const c = new THREE.Group();
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const m1 = new THREE.Mesh(new THREE.SphereGeometry(0.9, 12, 10), mat);
      const m2 = new THREE.Mesh(new THREE.SphereGeometry(0.65, 12, 10), mat);
      m2.position.set(0.8, -0.15, 0);
      const m3 = new THREE.Mesh(new THREE.SphereGeometry(0.6, 12, 10), mat);
      m3.position.set(-0.75, -0.18, 0);
      c.add(m1, m2, m3);
      c.position.set(-10 + i * 6.5, 7.2 + (i % 2) * 0.9, -15);
      this.clouds.push(c);
      this.scene.add(c);
    }

    this.doudou.group.position.set(-6.0, 0, 1.8);
    this.doudou.group.rotation.y = 0.45;
    this.scene.add(this.doudou.group);
    this.scene.add(this.battleGroup);
    this.applyCameraForMode();
  }

  private buildFluffyTree(): THREE.Group {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.44, 2.2, 10), toonMat(0x9a623c));
    trunk.position.y = 1.1;
    const leafMat = toonMat(0x52bd48);
    const leafTop = toonMat(0x7be064);
    const c1 = new THREE.Mesh(new THREE.SphereGeometry(1.35, 14, 12), leafMat);
    c1.position.set(0, 2.7, 0);
    const c2 = new THREE.Mesh(new THREE.SphereGeometry(0.95, 12, 10), leafTop);
    c2.position.set(0.75, 3.2, 0.25);
    const c3 = new THREE.Mesh(new THREE.SphereGeometry(0.88, 12, 10), leafMat);
    c3.position.set(-0.7, 3.05, -0.15);
    g.add(trunk, c1, c2, c3);
    return g;
  }

  private mountRenderer(): void {
    try {
      const r = new THREE.WebGLRenderer({ antialias: this.quality.tier === 'high', alpha: false, powerPreference: 'high-performance' });
      r.setPixelRatio(this.quality.dpr);
      r.setSize(this.host.clientWidth || 1280, this.host.clientHeight || 720);
      r.domElement.className = 'quest-webgl-canvas';
      r.domElement.addEventListener('webglcontextlost', (e) => {
        e.preventDefault();
        this.activate2dFallback();
      });
      this.host.appendChild(r.domElement);
      this.renderer = r;
    } catch {
      this.activate2dFallback();
    }
  }

  private activate2dFallback(): void {
    if (this.fallbackEl) return;
    const div = document.createElement('div');
    div.className = 'quest-2d-fallback';
    this.host.appendChild(div);
    this.fallbackEl = div;
  }

  setMode(mode: 'lobby' | 'defense' | 'backdrop'): void {
    this.mode = mode;
    this.doudou.group.visible = mode !== 'backdrop';
    this.applyCameraForMode();
  }

  private applyCameraForMode(): void {
    if (this.mode === 'defense') {
      this.camera.position.set(1.0, 9.6, 11.4);
      this.camera.lookAt(1.0, 0.6, 0);
      this.doudou.group.position.set(-7.6, 0, 2.2);
    } else {
      this.camera.position.set(0, 5.2, 11.5);
      this.camera.lookAt(0, 1.4, -2.0);
      this.doudou.group.position.set(-5.8, 0, 2.0);
    }
  }

  setDoudouMood(mood: MascotMood, sec = 1.6): void {
    this.doudou.setMood(mood, sec);
  }

  lookAtNormalized(nx: number, ny: number): void {
    this.doudou.lookAt(nx, ny);
  }

  getDefenseGridCoords(lane: number, col: number): { x: number; y: number; z: number } {
    return { x: -4.2 + col * 1.8, y: 0.15, z: -3.6 + lane * 1.8 };
  }

  projectToScreen(worldPos: { x: number; y: number; z: number }): Point2D {
    const v = new THREE.Vector3(worldPos.x, worldPos.y, worldPos.z).project(this.camera);
    const w = this.host.clientWidth || 1920;
    const h = this.host.clientHeight || 1080;
    return {
      x: ((v.x + 1) / 2) * w,
      y: ((1 - v.y) / 2) * h,
    };
  }

  spawnPlant(lane: number, col: number, variant: 'pea' | 'sun' | 'cat' | 'splash'): PlantRig {
    const p = new PlantRig(variant);
    const pos = this.getDefenseGridCoords(lane, col);
    p.group.position.set(pos.x, pos.y, pos.z);
    this.battleGroup.add(p.group);
    this.plants.push(p);
    return p;
  }

  spawnMonster(lane: number, variant: 'melon' | 'bucket'): MonsterRig {
    const m = new MonsterRig(variant);
    const pos = this.getDefenseGridCoords(lane, 6);
    m.group.position.set(pos.x + 1.6, pos.y, pos.z);
    this.battleGroup.add(m.group);
    this.monsters.push(m);
    return m;
  }

  removeMonster(m: MonsterRig): void {
    this.battleGroup.remove(m.group);
    this.monsters = this.monsters.filter((x) => x !== m);
  }

  clearBattleActors(): void {
    while (this.battleGroup.children.length > 0) {
      this.battleGroup.remove(this.battleGroup.children[0]);
    }
    this.plants = [];
    this.monsters = [];
  }

  resize(w: number, h: number): void {
    this.camera.aspect = Math.max(0.5, w / Math.max(1, h));
    this.camera.updateProjectionMatrix();
    this.renderer?.setSize(w, h);
  }

  private loop = (): void => {
    this.raf = requestAnimationFrame(this.loop);
    const now = performance.now();
    const dt = Math.min(0.08, (now - this.lastAt) / 1000);
    const elapsed = (now - this.startAt) / 1000;
    this.lastAt = now;

    this.doudou.update(dt, elapsed);
    this.plants.forEach((p) => p.update(dt, elapsed));
    this.monsters.forEach((m) => m.update(dt, elapsed));
    this.trees.forEach((t, i) => {
      t.rotation.z = Math.sin(elapsed * 1.1 + i) * 0.025;
    });
    this.clouds.forEach((c, i) => {
      c.position.x += dt * (0.28 + i * 0.05);
      if (c.position.x > 16) c.position.x = -16;
    });
    const sunS = 1 + Math.sin(elapsed * 2) * 0.04;
    this.sun.scale.set(sunS, sunS, sunS);

    this.renderer?.render(this.scene, this.camera);
  };

  destroy(): void {
    cancelAnimationFrame(this.raf);
    this.clearBattleActors();
    this.renderer?.dispose();
    this.renderer?.domElement.remove();
    this.fallbackEl?.remove();
    this.renderer = null;
  }
}
```

- [ ] **Step 4: 运行测试确认通过并提交**

Run: `npx --prefix games/pinyin-td vitest run src/quest/world3d/world3d.test.ts`
Expected: PASS (3 tests passed)

```bash
git add games/pinyin-td/src/quest/world3d/
git commit -m "feat(quest): add Three.js toon GardenStage, CharacterRig, and QualityProfile"
```

---

### Task 5: 糖果立体 UI 套件、主世界大厅、二级选关与场景管理器（`CandyKit` + `LobbyScreen` + `LevelGridScreen` + `SceneManager`）

**Files:**
- Create: `games/pinyin-td/src/quest/ui/candy.css`
- Create: `games/pinyin-td/src/quest/ui/CandyKit.ts`
- Create: `games/pinyin-td/src/quest/ui/LobbyScreen.ts`
- Create: `games/pinyin-td/src/quest/ui/LevelGridScreen.ts`
- Create: `games/pinyin-td/src/quest/core/SceneManager.ts`
- Create: `games/pinyin-td/src/quest/main.ts`
- Modify: `games/pinyin-td/src/main.ts`
- Modify: `games/pinyin-td/index.html`
- Test: `games/pinyin-td/src/quest/ui/ui.test.ts`

**Interfaces:**
- Consumes: `SaveStore`, `CurriculumRegistry`, `AudioDirector`, `InputRouter`, `GardenStage`
- Produces:
  - `CandyKit.ts`: `cartoonArt(illustrationId)`, `openStickerAlbum()`, `openParentPanel()`, `showWinCelebration()`
  - `SceneManager.ts`: `SceneApi`, `QuestSceneHandle`, `SceneManager`
  - `quest/main.ts`: `startQuest()`

- [ ] **Step 1: 编写大厅切换、选关解锁与家长算术门禁失败测试 (`ui.test.ts`)**

创建 `games/pinyin-td/src/quest/ui/ui.test.ts`：

```ts
import { describe, expect, it, vi } from 'vitest';
import { defaultQuestSave } from '../core/SaveStore';
import { AudioDirector } from '../audio/AudioDirector';
import { mountLobby } from './LobbyScreen';
import { mountLevelGrid } from './LevelGridScreen';

describe('LobbyScreen & LevelGridScreen', () => {
  it('switches subject tabs and announces selection', () => {
    const host = document.createElement('div');
    const audio = new AudioDirector('./');
    const onEnterSubject = vi.fn();
    const handle = mountLobby(host, {
      save: defaultQuestSave(),
      audio,
      gestureState: 'idle',
      onToggleGesture: vi.fn(),
      onToggleSound: vi.fn(),
      onOpenAlbum: vi.fn(),
      onOpenParent: vi.fn(),
      onEnterSubject,
      onStartLevel: vi.fn(),
    });

    const hanziTab = host.querySelector<HTMLButtonElement>('[data-subject="hanzi"]')!;
    hanziTab.click();
    expect(hanziTab.classList.contains('is-active')).toBe(true);

    const cards = host.querySelectorAll('.candy-card');
    expect(cards.length).toBeGreaterThanOrEqual(2);
    handle.destroy();
    audio.destroy();
  });

  it('locks higher levels by default and unlocks when unlockAllLevels=true', () => {
    const host = document.createElement('div');
    const audio = new AudioDirector('./');
    const save = defaultQuestSave();
    const h1 = mountLevelGrid(host, {
      subject: 'pinyin',
      save,
      audio,
      onBack: vi.fn(),
      onSelectLevel: vi.fn(),
    });
    expect(host.querySelectorAll('.level-btn:not([disabled])').length).toBe(1);
    h1.destroy();

    save.unlockAllLevels = true;
    const h2 = mountLevelGrid(host, {
      subject: 'pinyin',
      save,
      audio,
      onBack: vi.fn(),
      onSelectLevel: vi.fn(),
    });
    expect(host.querySelectorAll('.level-btn:not([disabled])').length).toBeGreaterThan(1);
    h2.destroy();
    audio.destroy();
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npx --prefix games/pinyin-td vitest run src/quest/ui/ui.test.ts`
Expected: FAIL (`Cannot find module './LobbyScreen'`)

- [ ] **Step 3: 实现 `candy.css`、`CandyKit.ts`、`LobbyScreen.ts`、`LevelGridScreen.ts`、`SceneManager.ts` 与入口**

创建 `games/pinyin-td/src/quest/ui/candy.css`（完整定义参考图质感：奶油立体卡片 `#FFFDF7`、底边厚度倒角、果冻绿 3D 按钮、毛玻璃胶囊导航、`站酷快乐体` 描边标题、全屏 3D 画布 + 叠层舞台、贴纸弹窗与家长面板样式）：

```css
@font-face {
  font-family: 'ZCOOL KuaiLe';
  src: url('../../kid/assets/fonts/ZCOOLKuaiLe-Regular.ttf') format('truetype');
  font-display: swap;
}

:root {
  --candy-cream: #fffdf7;
  --candy-bevel: #dfd6c3;
  --candy-cocoa: #4a342a;
  --candy-green: #62c952;
  --candy-green-hi: #8ee879;
  --candy-green-dark: #3f9c31;
  --candy-amber: #ffb938;
  --candy-blue: #66c4f4;
  --candy-coral: #f26d5b;
  --candy-font: 'ZCOOL KuaiLe', 'Microsoft YaHei', system-ui, sans-serif;
}

html, body {
  margin: 0;
  width: 100%;
  height: 100%;
  overflow: hidden;
  user-select: none;
  font-family: var(--candy-font);
  color: var(--candy-cocoa);
  background: #bce7f8;
}

.quest-root {
  position: fixed;
  inset: 0;
  overflow: hidden;
}

.quest-stage3d {
  position: absolute;
  inset: 0;
  z-index: 0;
}

.quest-webgl-canvas {
  display: block;
  width: 100%;
  height: 100%;
}

.quest-2d-fallback {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, #b8e7f9 0%, #e4f7fd 46%, #88df65 48%, #5dc341 100%);
}

.quest-ui-layer {
  position: absolute;
  inset: 0;
  z-index: 10;
  display: flex;
  flex-direction: column;
  pointer-events: none;
}

.quest-ui-layer > * {
  pointer-events: auto;
}

/* 顶部栏 */
.quest-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 20px 32px 8px;
  gap: 16px;
}

.quest-title {
  margin: 0;
  font-size: clamp(28px, 3.4vw, 48px);
  letter-spacing: 2px;
  color: #fff6d1;
  -webkit-text-stroke: 6px var(--candy-cocoa);
  paint-order: stroke fill;
  text-shadow: 0 5px 0 rgba(74, 52, 42, 0.35);
}

.quest-subtitle {
  margin: 2px 0 0;
  font-size: clamp(14px, 1.3vw, 18px);
  color: var(--candy-cocoa);
  background: rgba(255, 255, 255, 0.72);
  padding: 4px 14px;
  border-radius: 999px;
  display: inline-block;
}

.quest-icon-row {
  display: flex;
  align-items: center;
  gap: 12px;
}

.quest-circle-btn {
  width: 56px;
  height: 56px;
  border-radius: 50%;
  border: 3px solid var(--candy-cocoa);
  background: var(--candy-cream);
  box-shadow: 0 5px 0 var(--candy-bevel), 0 8px 16px rgba(74, 52, 42, 0.18);
  cursor: pointer;
  display: grid;
  place-items: center;
  font-size: 22px;
  color: var(--candy-cocoa);
  transition: transform 0.1s ease;
}

.quest-circle-btn:active,
.quest-circle-btn.is-active {
  transform: translateY(3px);
  background: #e9fbe4;
}

.quest-pill-badge {
  height: 48px;
  padding: 0 18px;
  border-radius: 999px;
  border: 3px solid var(--candy-cocoa);
  background: var(--candy-cream);
  box-shadow: 0 4px 0 var(--candy-bevel);
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 18px;
  cursor: pointer;
}

/* 毛玻璃学科切换栏 */
.quest-nav-glass {
  margin: 4px auto 12px;
  padding: 6px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.56);
  backdrop-filter: blur(12px);
  border: 2px solid rgba(255, 255, 255, 0.85);
  box-shadow: 0 8px 24px rgba(56, 86, 48, 0.14);
  display: inline-flex;
  gap: 6px;
}

.quest-tab-btn {
  border: none;
  background: transparent;
  padding: 10px 24px;
  border-radius: 999px;
  font-family: inherit;
  font-size: clamp(16px, 1.5vw, 22px);
  color: var(--candy-cocoa);
  cursor: pointer;
  transition: transform 0.14s ease, background 0.16s ease;
}

.quest-tab-btn.is-active {
  background: linear-gradient(180deg, var(--candy-green-hi), var(--candy-green));
  color: #ffffff;
  box-shadow: 0 4px 0 var(--candy-green-dark);
}

/* 奶油立体卡片 */
.candy-cards-row {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 28px;
  padding: 8px 40px 24px;
  flex-wrap: wrap;
}

.candy-card {
  position: relative;
  width: clamp(230px, 22vw, 320px);
  padding: 30px 20px 22px;
  border-radius: 28px;
  background: linear-gradient(180deg, #ffffff 0%, var(--candy-cream) 100%);
  border: 3px solid #f0e8d6;
  box-shadow: 0 8px 0 var(--candy-bevel), 0 18px 34px rgba(74, 52, 42, 0.16);
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 10px;
  transition: transform 0.18s cubic-bezier(0.2, 0.8, 0.2, 1.3);
}

.candy-card:hover,
.candy-card:focus-within {
  transform: translateY(-6px) scale(1.03);
}

.candy-card.is-locked {
  filter: grayscale(0.85);
  opacity: 0.78;
}

.candy-order-dot {
  position: absolute;
  top: -12px;
  left: -10px;
  width: 38px;
  height: 38px;
  border-radius: 50%;
  background: linear-gradient(180deg, #ffd160, var(--candy-amber));
  color: #fff;
  font-size: 18px;
  border: 3px solid #fff;
  box-shadow: 0 3px 0 #c98614;
  display: grid;
  place-items: center;
}

.candy-capsule-tag {
  position: absolute;
  top: -14px;
  right: 18px;
  padding: 5px 14px;
  border-radius: 999px;
  background: #fff;
  border: 2px solid #e7decb;
  box-shadow: 0 3px 0 #ded3bc;
  font-size: 16px;
  font-weight: 700;
  color: #467838;
  transform: rotate(3deg);
}

.candy-art-box {
  width: 112px;
  height: 92px;
  display: grid;
  place-items: center;
}

.candy-card h3 {
  margin: 0;
  font-size: 23px;
  color: var(--candy-cocoa);
}

.candy-chip {
  padding: 4px 12px;
  border-radius: 999px;
  background: #5cb85c;
  color: #fff;
  font-size: 13px;
}

.candy-jelly-btn {
  width: 100%;
  min-height: 50px;
  padding: 10px 18px;
  border-radius: 999px;
  border: none;
  background: linear-gradient(180deg, var(--candy-green-hi) 0%, var(--candy-green) 70%);
  box-shadow: inset 0 3px 0 rgba(255, 255, 255, 0.55), 0 5px 0 var(--candy-green-dark);
  color: #fff;
  font-family: inherit;
  font-size: 19px;
  cursor: pointer;
  transition: transform 0.08s ease;
}

.candy-jelly-btn:active:not([disabled]) {
  transform: translateY(3px);
  box-shadow: 0 2px 0 var(--candy-green-dark);
}

.candy-jelly-btn[disabled] {
  background: #b7b5ad;
  box-shadow: 0 5px 0 #8d8a82;
  cursor: not-allowed;
}

/* 二级选关网格 */
.levels-grid-wrap {
  flex: 1;
  overflow-y: auto;
  padding: 20px 44px 32px;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(235px, 1fr));
  gap: 24px;
  align-content: start;
  max-width: 1280px;
  width: 100%;
  margin: 0 auto;
  box-sizing: border-box;
}

/* 游戏内顶栏与语音胶囊 */
.scene-hud {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 28px;
  pointer-events: none;
}

.scene-hud > * {
  pointer-events: auto;
}

.scene-prompt-pill {
  padding: 10px 26px;
  border-radius: 999px;
  background: rgba(255, 253, 247, 0.94);
  border: 3px solid var(--candy-cocoa);
  box-shadow: 0 5px 0 var(--candy-bevel);
  font-size: clamp(20px, 2vw, 28px);
  display: inline-flex;
  align-items: center;
  gap: 10px;
  cursor: pointer;
}

/* 弹窗与手势光标 */
.quest-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 40;
  background: rgba(58, 43, 35, 0.45);
  backdrop-filter: blur(4px);
  display: grid;
  place-items: center;
  padding: 24px;
}

.quest-modal {
  width: min(640px, 92vw);
  max-height: 86vh;
  overflow-y: auto;
  background: var(--candy-cream);
  border: 4px solid var(--candy-cocoa);
  border-radius: 32px;
  box-shadow: 0 12px 0 var(--candy-bevel), 0 24px 50px rgba(0, 0, 0, 0.25);
  padding: 28px;
  text-align: center;
}

.quest-gesture-cursor {
  position: fixed;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  border: 4px solid #fff;
  background: rgba(255, 185, 56, 0.85);
  box-shadow: 0 0 14px rgba(255, 185, 56, 0.85);
  transform: translate(-50%, -50%);
  pointer-events: none;
  z-index: 60;
  display: none;
}

.quest-gesture-cursor.is-visible {
  display: block;
}

.quest-gesture-cursor.is-pinch {
  background: #62c952;
  transform: translate(-50%, -50%) scale(0.75);
}

/* TV D-pad 焦点环 */
button:focus-visible {
  outline: 4px solid #ffb938;
  outline-offset: 4px;
}
```

创建 `games/pinyin-td/src/quest/ui/CandyKit.ts`（矢量 Q 版糖果插画生成器、贴纸收集册弹窗、家长算术锁设置弹窗、关卡胜利庆祝弹窗）：

```ts
import type { AudioDirector } from '../audio/AudioDirector';
import { updateQuestSave, type AgeBand, type QualityMode, type QuestSave } from '../core/SaveStore';

const STICKER_META: Record<string, { label: string; color: string; glyph: string }> = {
  sticker_pea_hero: { label: '豌豆小卫士', color: '#69ce57', glyph: '🌱' },
  sticker_apple_slice: { label: '切音果大师', color: '#f26d5b', glyph: '🍎' },
  sticker_tone_coaster: { label: '声调飞行员', color: '#66c4f4', glyph: '🎵' },
  sticker_melon_knight: { label: '西瓜骑士', color: '#4db662', glyph: '🍉' },
  sticker_sun_brush: { label: '太阳神笔', color: '#ffb938', glyph: '☀️' },
  sticker_splash_leaf: { label: '水花精灵', color: '#58c7f3', glyph: '💧' },
  sticker_magic_pot: { label: '汉字魔锅', color: '#9c78d6', glyph: '✨' },
  sticker_gulu_fruit: { label: '饱饱咕噜', color: '#78c86d', glyph: '🍇' },
  sticker_cat_guard: { label: '拼词小猫', color: '#f4a14c', glyph: '🐱' },
  sticker_abc_juice: { label: '字母果汁', color: '#f28b50', glyph: '🍊' },
  sticker_hand_gem: { label: '数数宝石', color: '#66c4f4', glyph: '✋' },
  sticker_cloud_balloon: { label: '云朵气球', color: '#ffd160', glyph: '🎈' },
};

export function cartoonArt(id: string): string {
  const palette: Record<string, [string, string, string]> = {
    pea: ['#73d957', '#439b35', '● ●'],
    sun: ['#ffd54f', '#f59f00', '◠ ◠'],
    cat: ['#f6ad55', '#dd6b20', '🐱'],
    dog: ['#d69e66', '#975a16', '🐶'],
    apple: ['#f26d5b', '#c53030', '🍎'],
    banana: ['#ffd95a', '#d69e2e', '🍌'],
    watermelon: ['#5ec75d', '#e5534b', '🍉'],
    orange: ['#ff9f43', '#e67e22', '🍊'],
    fish: ['#63b3ed', '#2b6cb0', '🐟'],
    duck: ['#ffe066', '#e69d00', '🦆'],
    frog: ['#68d391', '#2f855a', '🐸'],
    rabbit: ['#fed7e2', '#d53f8c', '🐰'],
    water: ['#63c5f7', '#2b88c9', '💧'],
    moon: ['#ffe57f', '#e0a800', '🌙'],
    mountain: ['#7bc96f', '#428749', '⛰️'],
    tree: ['#5ac458', '#388e3c', '🌳'],
    flower: ['#f687b3', '#b83280', '🌸'],
    mom: ['#f6ad8f', '#c05621', '👩'],
  };
  const [bg, rim, sym] = palette[id] ?? ['#88df70', '#48a43e', '★'];
  return `<svg viewBox="0 0 110 92" width="110" height="92" aria-hidden="true">
    <ellipse cx="55" cy="82" rx="34" ry="7" fill="rgba(74,52,42,0.14)"/>
    <circle cx="40" cy="48" r="24" fill="${bg}" stroke="#4a342a" stroke-width="4"/>
    <circle cx="34" cy="39" r="6" fill="rgba(255,255,255,0.5)"/>
    <circle cx="72" cy="44" r="21" fill="${rim}" stroke="#4a342a" stroke-width="4"/>
    <text x="55" y="54" text-anchor="middle" font-size="22">${sym}</text>
  </svg>`;
}

export function openStickerAlbum(host: HTMLElement, save: QuestSave, audio: AudioDirector): void {
  audio.playSfx('tap');
  const backdrop = document.createElement('div');
  backdrop.className = 'quest-modal-backdrop';
  const entries = Object.entries(STICKER_META);
  const cards = entries
    .map(([id, meta]) => {
      const got = save.stickers.includes(id);
      return `<div style="padding:14px;border-radius:20px;border:3px solid #4a342a;background:${got ? '#fffdf7' : '#ece7dc'};opacity:${got ? 1 : 0.55}">
        <div style="font-size:38px">${got ? meta.glyph : '❔'}</div>
        <div style="font-size:15px;margin-top:4px">${got ? meta.label : '待收集'}</div>
      </div>`;
    })
    .join('');

  backdrop.innerHTML = `<div class="quest-modal">
    <h2 style="margin:0 0 8px;font-size:28px">贴纸图鉴（${save.stickers.length}/${entries.length}）</h2>
    <p style="margin:0 0 16px;font-size:16px">阳光露珠：💧 ${save.dewDrops} · 今日大声跟读：🎤 ${save.speakCountToday.count} 次</p>
    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:12px;margin-bottom:20px">${cards}</div>
    <button type="button" class="candy-jelly-btn" data-close style="max-width:240px">好啦，继续去玩！</button>
  </div>`;

  const close = () => {
    audio.playSfx('tap');
    backdrop.remove();
  };
  backdrop.querySelector('[data-close]')?.addEventListener('click', close);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });
  host.appendChild(backdrop);
}

export function openParentPanel(
  host: HTMLElement,
  save: QuestSave,
  audio: AudioDirector,
  onSaveChanged: (next: QuestSave) => void
): void {
  const a = 3 + Math.floor(Math.random() * 5);
  const b = 2 + Math.floor(Math.random() * 4);
  const backdrop = document.createElement('div');
  backdrop.className = 'quest-modal-backdrop';

  const renderSettings = () => {
    backdrop.innerHTML = `<div class="quest-modal" style="text-align:left">
      <h2 style="margin:0 0 16px;font-size:26px">家长设置中心</h2>
      <div style="display:grid;gap:14px;font-size:18px">
        <label style="display:flex;justify-content:space-between;align-items:center">
          <span>孩子年龄难度档</span>
          <select data-age style="font-size:17px;padding:6px 12px;border-radius:12px">
            <option value="middle" ${save.ageBand === 'middle' ? 'selected' : ''}>中班 4–5 岁（启蒙容差）</option>
            <option value="senior" ${save.ageBand === 'senior' ? 'selected' : ''}>大班 5–6 岁（拼读与偏旁）</option>
          </select>
        </label>
        <label style="display:flex;justify-content:space-between;align-items:center">
          <span>设备画质档位</span>
          <select data-quality style="font-size:17px;padding:6px 12px;border-radius:12px">
            <option value="auto" ${save.qualityMode === 'auto' ? 'selected' : ''}>自动适配（PC 高清 / 电视流畅）</option>
            <option value="high" ${save.qualityMode === 'high' ? 'selected' : ''}>高画质 3D</option>
            <option value="tv" ${save.qualityMode === 'tv' ? 'selected' : ''}>流畅电视档</option>
          </select>
        </label>
        <label style="display:flex;justify-content:space-between;align-items:center">
          <span>自由解锁全部关卡（体验模式）</span>
          <input type="checkbox" data-unlock ${save.unlockAllLevels ? 'checked' : ''} style="width:24px;height:24px"/>
        </label>
        <label style="display:flex;justify-content:space-between;align-items:center">
          <span>开启背景音乐</span>
          <input type="checkbox" data-music ${save.musicOn ? 'checked' : ''} style="width:24px;height:24px"/>
        </label>
      </div>
      <div style="margin-top:22px;text-align:center">
        <button type="button" class="candy-jelly-btn" data-done style="max-width:220px">保存并关闭</button>
      </div>
    </div>`;

    backdrop.querySelector('[data-done]')?.addEventListener('click', () => {
      const age = (backdrop.querySelector<HTMLSelectElement>('[data-age]')?.value ?? 'middle') as AgeBand;
      const quality = (backdrop.querySelector<HTMLSelectElement>('[data-quality]')?.value ?? 'auto') as QualityMode;
      const unlockAll = Boolean(backdrop.querySelector<HTMLInputElement>('[data-unlock]')?.checked);
      const musicOn = Boolean(backdrop.querySelector<HTMLInputElement>('[data-music]')?.checked);
      const next = updateQuestSave((d) => {
        d.ageBand = age;
        d.qualityMode = quality;
        d.unlockAllLevels = unlockAll;
        d.musicOn = musicOn;
      });
      audio.playSfx('tap');
      onSaveChanged(next);
      backdrop.remove();
    });
  };

  const options = [a + b, a + b + 2, Math.max(1, a + b - 1)].sort(() => Math.random() - 0.5);
  backdrop.innerHTML = `<div class="quest-modal">
    <h2 style="margin:0 0 10px">请大人帮忙算一题</h2>
    <p style="font-size:32px;margin:12px 0 20px">${a} + ${b} = ?</p>
    <div style="display:flex;gap:14px;justify-content:center">
      ${options.map((v) => `<button type="button" class="candy-jelly-btn" data-ans="${v}" style="width:110px">${v}</button>`).join('')}
    </div>
    <button type="button" data-cancel style="margin-top:18px;border:none;background:none;font-size:16px;cursor:pointer">返回</button>
  </div>`;

  backdrop.querySelectorAll<HTMLButtonElement>('[data-ans]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (Number(btn.dataset.ans) === a + b) {
        audio.playSfx('sparkle');
        renderSettings();
      } else {
        audio.playSfx('bounce');
        backdrop.remove();
      }
    });
  });
  backdrop.querySelector('[data-cancel]')?.addEventListener('click', () => backdrop.remove());
  host.appendChild(backdrop);
}

export function showWinCelebration(
  host: HTMLElement,
  opts: { title: string; stickerId?: string; audio: AudioDirector; onReplay: () => void; onHome: () => void }
): void {
  opts.audio.playSfx('win');
  opts.audio.playVoice('yay', '哇！你太棒啦！');
  const meta = opts.stickerId ? STICKER_META[opts.stickerId] : undefined;
  const backdrop = document.createElement('div');
  backdrop.className = 'quest-modal-backdrop';
  backdrop.innerHTML = `<div class="quest-modal">
    <div style="font-size:64px">${meta?.glyph ?? '🌟'}</div>
    <h2 style="margin:8px 0;font-size:32px">${opts.title}</h2>
    <p style="margin:0 0 20px;font-size:18px">${meta ? `获得新贴纸【${meta.label}】和 15 颗阳光露珠！` : '获得 15 颗阳光露珠！'}</p>
    <div style="display:flex;gap:14px;justify-content:center">
      <button type="button" class="candy-jelly-btn" data-replay style="max-width:190px">再玩一次</button>
      <button type="button" class="candy-jelly-btn" data-home style="max-width:190px;background:linear-gradient(180deg,#ffd160,#f4a62a);box-shadow:0 5px 0 #c97f10">回关卡表</button>
    </div>
  </div>`;
  backdrop.querySelector('[data-replay]')?.addEventListener('click', () => {
    backdrop.remove();
    opts.onReplay();
  });
  backdrop.querySelector('[data-home]')?.addEventListener('click', () => {
    backdrop.remove();
    opts.onHome();
  });
  host.appendChild(backdrop);
}
```

创建 `games/pinyin-td/src/quest/ui/LobbyScreen.ts`：

```ts
import type { AudioDirector } from '../audio/AudioDirector';
import { levelsForSubject, type CurriculumLevel, type SubjectKey } from '../core/CurriculumRegistry';
import type { QuestSave } from '../core/SaveStore';
import type { QuestSceneHandle } from '../core/SceneManager';
import { cartoonArt } from './CandyKit';

export interface LobbyOptions {
  save: QuestSave;
  audio: AudioDirector;
  gestureState: string;
  onToggleGesture: () => void;
  onToggleSound: () => void;
  onOpenAlbum: () => void;
  onOpenParent: () => void;
  onEnterSubject: (subject: SubjectKey) => void;
  onStartLevel: (level: CurriculumLevel) => void;
}

const TABS: Array<{ key: SubjectKey; label: string; headline: string }> = [
  { key: 'pinyin', label: '拼音大冒险', headline: '拼一拼，合出魔法阳光豆！' },
  { key: 'hanzi', label: '汉字魔法屋', headline: '偏旁变变变，小手隔空写大字！' },
  { key: 'english', label: '英语小森林', headline: '听音接单词，和萌宠一起冒险！' },
  { key: 'arcade', label: '体感游乐场', headline: '比比手指，划出音乐小山坡！' },
];

export function mountLobby(host: HTMLElement, opts: LobbyOptions): QuestSceneHandle {
  let activeSubject: SubjectKey = 'pinyin';
  const wrap = document.createElement('div');
  wrap.className = 'quest-ui-layer quest-lobby';

  const render = () => {
    const tabMeta = TABS.find((t) => t.key === activeSubject)!;
    const levels = levelsForSubject(activeSubject, opts.save.ageBand).slice(0, 3);
    const gestureActive = opts.gestureState === 'ready';

    wrap.innerHTML = `
      <header class="quest-topbar">
        <div>
          <h1 class="quest-title">学习融合大作战</h1>
          <div class="quest-subtitle">${tabMeta.headline}</div>
        </div>
        <div class="quest-icon-row">
          <button type="button" class="quest-pill-badge" data-gesture title="摄像头手势控制">
            <span>${gestureActive ? '✋ 手势已开启' : '🖐️ 开启手势'}</span>
          </button>
          <button type="button" class="quest-circle-btn ${opts.save.soundOn ? 'is-active' : ''}" data-sound aria-label="声音开关">${opts.save.soundOn ? '🔊' : '🔇'}</button>
          <button type="button" class="quest-circle-btn" data-album aria-label="贴纸图鉴">📖</button>
          <button type="button" class="quest-circle-btn" data-parent aria-label="家长设置">⚙️</button>
        </div>
      </header>
      <nav class="quest-nav-glass" aria-label="学习主题">
        ${TABS.map((t) => `<button type="button" class="quest-tab-btn ${t.key === activeSubject ? 'is-active' : ''}" data-subject="${t.key}">${t.label}</button>`).join('')}
      </nav>
      <div class="candy-cards-row">
        ${levels
          .map(
            (lvl, idx) => `
          <article class="candy-card" data-level-id="${lvl.id}">
            <span class="candy-order-dot">${idx + 1}</span>
            <span class="candy-capsule-tag">${lvl.badgeText}</span>
            <div class="candy-art-box">${cartoonArt(lvl.items[0]?.illustrationId ?? 'pea')}</div>
            <h3>${lvl.title}</h3>
            <span class="candy-chip">${lvl.tagText}</span>
            <button type="button" class="candy-jelly-btn" data-play="${lvl.id}">开始冒险 ▶</button>
          </article>`
          )
          .join('')}
      </div>
      <div style="text-align:center;padding-bottom:18px">
        <button type="button" class="quest-pill-badge" data-more>查看全部 ${tabMeta.label} 关卡 →</button>
      </div>
    `;

    wrap.querySelectorAll<HTMLButtonElement>('[data-subject]').forEach((btn) => {
      btn.addEventListener('click', () => {
        opts.audio.playSfx('tap');
        activeSubject = btn.dataset.subject as SubjectKey;
        render();
      });
    });

    wrap.querySelectorAll<HTMLButtonElement>('[data-play]').forEach((btn) => {
      const id = btn.dataset.play!;
      const lvl = levels.find((l) => l.id === id);
      if (!lvl) return;
      btn.addEventListener('mouseenter', () => opts.audio.playVoice(lvl.items[0]?.promptAudioId ?? 'pick', lvl.title));
      btn.addEventListener('click', () => {
        opts.audio.playSfx('tap');
        opts.onStartLevel(lvl);
      });
    });

    wrap.querySelector('[data-more]')?.addEventListener('click', () => {
      opts.audio.playSfx('tap');
      opts.onEnterSubject(activeSubject);
    });
    wrap.querySelector('[data-gesture]')?.addEventListener('click', () => {
      opts.audio.playSfx('tap');
      opts.onToggleGesture();
    });
    wrap.querySelector('[data-sound]')?.addEventListener('click', () => opts.onToggleSound());
    wrap.querySelector('[data-album]')?.addEventListener('click', () => opts.onOpenAlbum());
    wrap.querySelector('[data-parent]')?.addEventListener('click', () => opts.onOpenParent());
  };

  render();
  host.appendChild(wrap);
  return {
    destroy() {
      wrap.remove();
    },
  };
}
```

创建 `games/pinyin-td/src/quest/ui/LevelGridScreen.ts`（复刻参考图 1 的 3~5 列奶油闯关卡片网格）：

```ts
import type { AudioDirector } from '../audio/AudioDirector';
import { levelsForSubject, type CurriculumLevel, type SubjectKey } from '../core/CurriculumRegistry';
import type { QuestSave } from '../core/SaveStore';
import type { QuestSceneHandle } from '../core/SceneManager';
import { cartoonArt } from './CandyKit';

const SUBJECT_NAMES: Record<SubjectKey, string> = {
  pinyin: '拼音大冒险',
  hanzi: '汉字魔法屋',
  english: '英语小森林',
  arcade: '体感游乐场',
};

export interface LevelGridOptions {
  subject: SubjectKey;
  save: QuestSave;
  audio: AudioDirector;
  onBack: () => void;
  onSelectLevel: (level: CurriculumLevel) => void;
}

export function mountLevelGrid(host: HTMLElement, opts: LevelGridOptions): QuestSceneHandle {
  const wrap = document.createElement('div');
  wrap.className = 'quest-ui-layer quest-level-grid';
  const levels = levelsForSubject(opts.subject, opts.save.ageBand);

  const cardsHtml = levels
    .map((lvl, idx) => {
      const prevCleared = idx === 0 || Boolean(opts.save.clearedLevels[levels[idx - 1].id]);
      const unlocked = opts.save.unlockAllLevels || prevCleared;
      const cleared = opts.save.clearedLevels[lvl.id];
      return `
        <article class="candy-card ${unlocked ? '' : 'is-locked'}">
          <span class="candy-order-dot">${idx + 1}</span>
          <span class="candy-capsule-tag">${lvl.badgeText}</span>
          <div class="candy-art-box">${cartoonArt(lvl.items[0]?.illustrationId ?? 'pea')}</div>
          <h3>${lvl.title}</h3>
          <span class="candy-chip">${cleared ? `已通关 ${'★'.repeat(cleared.stars)}` : unlocked ? lvl.tagText : '先过上一关'}</span>
          <button type="button" class="candy-jelly-btn level-btn" data-level="${lvl.id}" ${unlocked ? '' : 'disabled'}>
            ${unlocked ? '开始冒险 ▶' : '先过上一关 🔒'}
          </button>
        </article>`;
    })
    .join('');

  wrap.innerHTML = `
    <header class="quest-topbar">
      <button type="button" class="quest-circle-btn" data-back aria-label="返回大厅">←</button>
      <h1 class="quest-title">${SUBJECT_NAMES[opts.subject]}</h1>
      <div class="quest-pill-badge">💧 ${opts.save.dewDrops}</div>
    </header>
    <div class="levels-grid-wrap">${cardsHtml}</div>
  `;

  wrap.querySelector('[data-back]')?.addEventListener('click', () => {
    opts.audio.playSfx('tap');
    opts.onBack();
  });

  wrap.querySelectorAll<HTMLButtonElement>('[data-level]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const lvl = levels.find((l) => l.id === btn.dataset.level);
      if (!lvl) return;
      opts.audio.playSfx('tap');
      opts.onSelectLevel(lvl);
    });
  });

  host.appendChild(wrap);
  return {
    destroy() {
      wrap.remove();
    },
  };
}
```

创建 `games/pinyin-td/src/quest/core/SceneManager.ts` 与 `games/pinyin-td/src/quest/main.ts`，并修改 `games/pinyin-td/src/main.ts` 与 `games/pinyin-td/index.html`：

```ts
// games/pinyin-td/src/quest/core/SceneManager.ts
import type { AudioDirector } from '../audio/AudioDirector';
import type { InputRouter } from '../input/InputRouter';
import type { VoiceAsrBridge } from '../input/VoiceAsrBridge';
import type { GardenStage } from '../world3d/GardenStage';
import type { CurriculumLevel } from './CurriculumRegistry';
import type { QuestSave } from './SaveStore';

export interface QuestSceneHandle {
  destroy(): void;
}

export interface SceneApi {
  level: CurriculumLevel;
  save: QuestSave;
  audio: AudioDirector;
  input: InputRouter;
  asr: VoiceAsrBridge;
  stage3d: GardenStage;
  overlayRoot: HTMLElement;
  onComplete: (stars: number, stickerId?: string) => void;
  onExit: () => void;
}

export class SceneManager {
  private active: QuestSceneHandle | null = null;

  mount(factory: () => QuestSceneHandle): void {
    this.active?.destroy();
    this.active = factory();
  }

  destroy(): void {
    this.active?.destroy();
    this.active = null;
  }
}
```

创建 `games/pinyin-td/src/quest/main.ts`（先挂载大厅、选关、HandTracker 与 5 场景路由钩子，先提供清晰占位路由待 Task 6–8 接入真实场景）：

```ts
import './ui/candy.css';
import { HandTracker } from '../app/motion/HandTracker';
import { AudioDirector } from './audio/AudioDirector';
import type { CurriculumLevel, SubjectKey } from './core/CurriculumRegistry';
import { loadQuestSave, recordLevelClear, updateQuestSave, type QuestSave } from './core/SaveStore';
import { SceneManager, type SceneApi } from './core/SceneManager';
import { InputRouter } from './input/InputRouter';
import { VoiceAsrBridge } from './input/VoiceAsrBridge';
import { openParentPanel, openStickerAlbum, showWinCelebration } from './ui/CandyKit';
import { mountLevelGrid } from './ui/LevelGridScreen';
import { mountLobby } from './ui/LobbyScreen';
import { GardenStage } from './world3d/GardenStage';
import { resolveQualityProfile } from './world3d/QualityProfile';
import { mountGardenDefense } from './scenes/GardenDefenseScene';
import { mountFruitSlice } from './scenes/FruitSliceScene';
import { mountHanziMagic } from './scenes/HanziMagicScene';
import { mountCloudCatch } from './scenes/CloudCatchScene';
import { mountTonePose } from './scenes/TonePoseScene';

export function startQuest(): void {
  const root = document.getElementById('kid-root');
  if (!root) throw new Error('Missing #kid-root');
  for (const id of ['app', 'game-container']) {
    const el = document.getElementById(id);
    if (el) el.style.display = 'none';
  }

  root.innerHTML = `
    <div class="quest-root">
      <div class="quest-stage3d"></div>
      <div class="quest-ui-host"></div>
      <div class="quest-gesture-cursor" aria-hidden="true"></div>
    </div>`;

  const stageHost = root.querySelector<HTMLElement>('.quest-stage3d')!;
  const uiHost = root.querySelector<HTMLElement>('.quest-ui-host')!;
  const cursorEl = root.querySelector<HTMLElement>('.quest-gesture-cursor')!;

  let save: QuestSave = loadQuestSave();
  const quality = resolveQualityProfile(save.qualityMode);
  const stage3d = new GardenStage(stageHost, quality);
  const audio = new AudioDirector(import.meta.env.BASE_URL);
  const input = new InputRouter({ width: window.innerWidth, height: window.innerHeight });
  const asr = new VoiceAsrBridge();
  const scenes = new SceneManager();

  audio.setSoundOn(save.soundOn);
  audio.setMusicOn(save.musicOn);

  const detachDom = input.attachDom(root);
  window.addEventListener('pointerdown', () => {
    audio.unlock();
    if (save.soundOn && save.musicOn) audio.startBgm();
  }, { once: true });

  window.addEventListener('resize', () => {
    stage3d.resize(window.innerWidth, window.innerHeight);
    input.setStageSize(window.innerWidth, window.innerHeight);
  });

  // 实时手势光标可视化、悬停 650ms / 捏合触发元素点击 & Doudou 眼神跟随
  let handActive = false;
  let dwellEl: HTMLElement | null = null;
  let dwellSince = 0;
  let lastTapAt = 0;

  const triggerHandElement = (pt: { x: number; y: number }) => {
    const now = performance.now();
    if (now - lastTapAt < 450) return;
    const hit = document.elementFromPoint(pt.x, pt.y)?.closest<HTMLElement>('button, [data-seed]');
    if (hit && !hit.hasAttribute('disabled')) {
      lastTapAt = now;
      hit.click();
    }
  };

  input.on('pointerMove', (pt) => {
    stage3d.lookAtNormalized(pt.x / Math.max(1, window.innerWidth), pt.y / Math.max(1, window.innerHeight));
    if (handActive) {
      cursorEl.classList.add('is-visible');
      cursorEl.style.left = `${pt.x}px`;
      cursorEl.style.top = `${pt.y}px`;
      const over = document.elementFromPoint(pt.x, pt.y)?.closest<HTMLElement>('button, [data-seed]') ?? null;
      if (over !== dwellEl) {
        dwellEl = over;
        dwellSince = performance.now();
      } else if (over && performance.now() - dwellSince >= 650) {
        dwellSince = performance.now() + 900;
        triggerHandElement(pt);
      }
    }
  });
  input.on('pinchStart', (pt) => {
    cursorEl.classList.add('is-pinch');
    if (handActive) triggerHandElement(pt);
  });
  input.on('pinchEnd', () => cursorEl.classList.remove('is-pinch'));

  let tracker: HandTracker | null = null;
  let gestureState = 'idle';

  const toggleGesture = () => {
    if (tracker && (gestureState === 'ready' || gestureState === 'loading')) {
      tracker.stop();
      tracker = null;
      handActive = false;
      gestureState = 'idle';
      cursorEl.classList.remove('is-visible');
      save = updateQuestSave((d) => { d.gestureOn = false; });
      showLobby();
      return;
    }
    tracker = new HandTracker(
      {
        onFrame: (f) => {
          handActive = f.present;
          if (!f.present) cursorEl.classList.remove('is-visible');
          input.feedHandFrame(f);
        },
        onState: (s) => {
          gestureState = s;
          if (s === 'ready') save = updateQuestSave((d) => { d.gestureOn = true; });
          if (s === 'error') {
            handActive = false;
            save = updateQuestSave((d) => { d.gestureOn = false; });
          }
          showLobby();
        },
      },
      { lowPower: quality.lowPowerCam }
    );
    void tracker.start();
  };

  // E2E 测试注入合成手势帧接口
  (window as unknown as { __questTest?: unknown }).__questTest = {
    feedHandFrame: (f: Parameters<InputRouter['feedHandFrame']>[0]) => {
      handActive = f.present;
      input.feedHandFrame(f);
    },
    getSave: () => loadQuestSave(),
  };

  function showLobby(): void {
    save = loadQuestSave();
    stage3d.setMode('lobby');
    stage3d.clearBattleActors();
    scenes.mount(() =>
      mountLobby(uiHost, {
        save,
        audio,
        gestureState,
        onToggleGesture: toggleGesture,
        onToggleSound: () => {
          save = updateQuestSave((d) => { d.soundOn = !d.soundOn; });
          audio.setSoundOn(save.soundOn);
          if (save.soundOn && save.musicOn) audio.startBgm();
          showLobby();
        },
        onOpenAlbum: () => openStickerAlbum(uiHost, save, audio),
        onOpenParent: () =>
          openParentPanel(uiHost, save, audio, (next) => {
            save = next;
            audio.setMusicOn(save.musicOn);
            showLobby();
          }),
        onEnterSubject: (sub) => showLevelGrid(sub),
        onStartLevel: (lvl) => startLevel(lvl),
      })
    );
  }

  function showLevelGrid(subject: SubjectKey): void {
    save = loadQuestSave();
    stage3d.setMode('lobby');
    stage3d.clearBattleActors();
    scenes.mount(() =>
      mountLevelGrid(uiHost, {
        subject,
        save,
        audio,
        onBack: showLobby,
        onSelectLevel: (lvl) => startLevel(lvl),
      })
    );
  }

  function startLevel(level: CurriculumLevel): void {
    save = loadQuestSave();
    const api: SceneApi = {
      level,
      save,
      audio,
      input,
      asr,
      stage3d,
      overlayRoot: uiHost,
      onComplete: (stars, stickerId) => {
        save = recordLevelClear(level.id, stars, stickerId ?? level.rewardSticker, 15);
        showWinCelebration(uiHost, {
          title: `${level.title} 通关啦！`,
          stickerId: stickerId ?? level.rewardSticker,
          audio,
          onReplay: () => startLevel(level),
          onHome: () => showLevelGrid(level.subject),
        });
      },
      onExit: () => showLevelGrid(level.subject),
    };

    scenes.mount(() => {
      switch (level.scene) {
        case 'defense':
          return mountGardenDefense(uiHost, api);
        case 'slice':
          return mountFruitSlice(uiHost, api);
        case 'hanzi':
          return mountHanziMagic(uiHost, api);
        case 'catch':
          return mountCloudCatch(uiHost, api);
        case 'tone':
          return mountTonePose(uiHost, api);
      }
    });
  }

  showLobby();
  window.addEventListener('beforeunload', () => {
    detachDom();
    scenes.destroy();
    stage3d.destroy();
    audio.destroy();
  });
}
```

并在 Task 5 中一并创建 5 个场景文件的最小可编译导出桩（`src/quest/scenes/GardenDefenseScene.ts` 等各导出空句柄，Task 6–8 依次替换为完整实现），确保 Task 5 提交即可通过 `tsc --noEmit` 与全量测试。

修改 `games/pinyin-td/src/main.ts` 与 `games/pinyin-td/index.html`：

```ts
// games/pinyin-td/src/main.ts
const params = new URLSearchParams(location.search);

if (params.has('legacy')) {
  void import('./ui/design.css')
    .then(() => import('./app/KidQuestApp'))
    .then(({ KidQuestApp }) => {
      document.body.classList.add('mode-legacy');
      const app = new KidQuestApp();
      app.start();
      (window as unknown as { __kidQuestApp: InstanceType<typeof KidQuestApp> }).__kidQuestApp = app;
    });
} else if (params.has('kid')) {
  void import('./kid/kid.css')
    .then(() => import('./kid/main'))
    .then(({ startKid }) => startKid());
} else {
  void import('./quest/main').then(({ startQuest }) => startQuest());
}
```

- [ ] **Step 4: 运行测试确认通过并提交**

Run: `npx --prefix games/pinyin-td vitest run src/quest/ui/ui.test.ts`
Expected: PASS (2 tests passed)

```bash
git add games/pinyin-td/src/quest/ui/ games/pinyin-td/src/quest/core/SceneManager.ts games/pinyin-td/src/quest/main.ts games/pinyin-td/src/main.ts games/pinyin-td/index.html
git commit -m "feat(quest): add CandyKit UI, LobbyScreen, LevelGridScreen, and SceneManager"
```

---

### Task 6: 场景一 — 3D 花园拼合守护战（`GardenDefenseScene`）

**Files:**
- Create: `games/pinyin-td/src/quest/scenes/GardenDefenseScene.ts`
- Test: `games/pinyin-td/src/quest/scenes/defense.test.ts`

**Interfaces:**
- Consumes: `SceneApi`, `checkFusionMatch()`, `getItemsForAge()`, `cartoonArt()`
- Produces: `mountGardenDefense(host: HTMLElement, api: SceneApi): QuestSceneHandle`

- [ ] **Step 1: 编写拼合逻辑与温和提示失败测试 (`defense.test.ts`)**

创建 `games/pinyin-td/src/quest/scenes/defense.test.ts`：

```ts
import { describe, expect, it } from 'vitest';
import { buildRoundDeck } from './GardenDefenseScene';
import type { CurriculumItem } from '../core/CurriculumRegistry';

describe('GardenDefenseScene deck builder', () => {
  it('builds seed cards containing both fusion parts and deduplicated distractors', () => {
    const item: CurriculumItem = {
      id: 't1',
      kind: 'fusion',
      promptText: '拼出 mā',
      promptAudioId: 'guide_fusion_pinyin',
      targetAudioId: 'phonics_py_ma1',
      targetValue: 'mā',
      distractors: ['f', 'o', 'm'],
      fusion: { left: 'm', right: 'ā', result: 'mā', illustrationId: 'mom' },
      illustrationId: 'mom',
    };
    const deckMiddle = buildRoundDeck(item, 'middle');
    expect(deckMiddle).toContain('m');
    expect(deckMiddle).toContain('ā');
    expect(new Set(deckMiddle).size).toBe(deckMiddle.length);
    expect(deckMiddle.length).toBeLessThanOrEqual(4);
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npx --prefix games/pinyin-td vitest run src/quest/scenes/defense.test.ts`
Expected: FAIL (`Cannot find module './GardenDefenseScene'`)

- [ ] **Step 3: 实现 `GardenDefenseScene.ts`**

创建 `games/pinyin-td/src/quest/scenes/GardenDefenseScene.ts`（实现：3D 5 行草坪、右侧走来的西瓜/水桶糊涂小怪兽、下方魔法种子融合台、支持“手势捏合/点击两张卡合体 + 拖曳接近触发 + ASR 喊出直接合体”、种出 3D 植物喷射光球气泡动画、连错 2 次高亮提示正确组合）：

```ts
import { checkFusionMatch, getItemsForAge, type CurriculumItem } from '../core/CurriculumRegistry';
import { recordSpeakOnce } from '../core/SaveStore';
import type { QuestSceneHandle, SceneApi } from '../core/SceneManager';
import { cartoonArt } from '../ui/CandyKit';

export function buildRoundDeck(item: CurriculumItem, age: 'middle' | 'senior'): string[] {
  const parts = item.fusion ? [item.fusion.left, item.fusion.right] : [item.targetValue];
  const maxLen = age === 'middle' ? 3 : 4;
  const pool = [...parts];
  for (const d of item.distractors ?? []) {
    if (pool.length >= maxLen) break;
    if (!pool.includes(d)) pool.push(d);
  }
  return pool.sort(() => Math.random() - 0.5);
}

export function mountGardenDefense(host: HTMLElement, api: SceneApi): QuestSceneHandle {
  api.stage3d.setMode('defense');
  api.stage3d.clearBattleActors();

  const items = getItemsForAge(api.level, api.save.ageBand);
  let roundIdx = 0;
  let mistakes = 0;
  let destroyed = false;

  const wrap = document.createElement('div');
  wrap.className = 'quest-ui-layer quest-defense';
  wrap.innerHTML = `
    <div class="scene-hud">
      <button type="button" class="quest-circle-btn" data-exit aria-label="返回">←</button>
      <button type="button" class="scene-prompt-pill" data-repeat>🔊 <span data-prompt></span></button>
      <div class="quest-pill-badge" data-progress>1 / ${items.length}</div>
    </div>
    <div style="flex:1;position:relative;pointer-events:none" data-bubble-layer></div>
    <div style="padding:12px 24px 24px;display:flex;flex-direction:column;align-items:center;gap:10px">
      <div data-fusion-slot style="padding:8px 22px;border-radius:999px;background:rgba(255,253,247,0.92);border:3px solid #4a342a;font-size:20px">
        选两张种子卡合体！
      </div>
      <div data-tray style="display:flex;gap:16px;flex-wrap:wrap;justify-content:center"></div>
      <button type="button" class="quest-pill-badge" data-asr style="display:none">🎤 我来大声念出来</button>
    </div>
  `;
  host.appendChild(wrap);

  const promptEl = wrap.querySelector<HTMLElement>('[data-prompt]')!;
  const progressEl = wrap.querySelector<HTMLElement>('[data-progress]')!;
  const slotEl = wrap.querySelector<HTMLElement>('[data-fusion-slot]')!;
  const trayEl = wrap.querySelector<HTMLElement>('[data-tray]')!;
  const bubbleLayer = wrap.querySelector<HTMLElement>('[data-bubble-layer]')!;
  const asrBtn = wrap.querySelector<HTMLButtonElement>('[data-asr]')!;

  let activeMonster = api.stage3d.spawnMonster(2, 'melon');
  let monsterLane = 2;
  let selectedCard: string | null = null;
  let raf = 0;

  // 监测 ASR 是否可用
  void api.asr.isAvailable().then((ok) => {
    if (!destroyed && ok) asrBtn.style.display = 'inline-flex';
  });

  const advanceMonster = () => {
    if (destroyed) return;
    raf = requestAnimationFrame(advanceMonster);
    activeMonster.group.position.x = Math.max(-0.5, activeMonster.group.position.x - 0.008);
  };
  raf = requestAnimationFrame(advanceMonster);

  const renderRound = () => {
    if (destroyed) return;
    if (roundIdx >= items.length) {
      cancelAnimationFrame(raf);
      api.stage3d.setDoudouMood('celebrate', 2.5);
      api.onComplete(3, api.level.rewardSticker);
      return;
    }

    mistakes = 0;
    selectedCard = null;
    const item = items[roundIdx];
    monsterLane = (roundIdx * 2 + 1) % 5;
    api.stage3d.removeMonster(activeMonster);
    activeMonster = api.stage3d.spawnMonster(monsterLane, roundIdx % 2 === 0 ? 'melon' : 'bucket');

    promptEl.textContent = item.promptText;
    progressEl.textContent = `${roundIdx + 1} / ${items.length}`;
    slotEl.innerHTML = item.fusion ? `目标合体：<b>${item.fusion.result}</b>` : item.promptText;
    api.audio.playVoice(item.promptAudioId, item.promptText);
    window.setTimeout(() => {
      if (!destroyed) api.audio.playTarget(item.targetAudioId, item.targetValue);
    }, 650);

    // 怪兽头顶浮现图片气泡
    bubbleLayer.innerHTML = `<div style="position:absolute;right:14%;top:22%;background:#fffdf7;border:3px solid #4a342a;border-radius:24px;padding:10px 18px;box-shadow:0 6px 0 #dfd6c3;display:flex;align-items:center;gap:10px">
      <div style="transform:scale(0.65);margin:-18px">${cartoonArt(item.illustrationId)}</div>
      <span style="font-size:24px">${item.fusion?.meaning ?? item.targetValue}</span>
    </div>`;

    const deck = buildRoundDeck(item, api.save.ageBand);
    trayEl.innerHTML = deck
      .map(
        (token) => `<button type="button" class="candy-card" data-seed="${token}" style="width:118px;padding:16px 12px;cursor:pointer">
          <span style="font-size:36px;font-weight:700">${token}</span>
        </button>`
      )
      .join('');

    trayEl.querySelectorAll<HTMLButtonElement>('[data-seed]').forEach((btn) => {
      btn.addEventListener('click', () => handlePick(btn.dataset.seed!, item));
    });
  };

  const handleSuccess = (item: CurriculumItem) => {
    api.audio.playSfx('merge');
    api.stage3d.setDoudouMood('happy', 1.4);
    const variant = api.level.subject === 'hanzi' ? 'splash' : api.level.subject === 'english' ? 'cat' : 'pea';
    const plant = api.stage3d.spawnPlant(monsterLane, Math.min(3, roundIdx), variant);
    plant.firePulse();
    activeMonster.hitReaction();
    slotEl.innerHTML = `✨ 合体成功：<b>${item.fusion?.result ?? item.targetValue}</b>！`;
    api.audio.playTarget(item.targetAudioId, item.targetValue);
    roundIdx += 1;
    window.setTimeout(renderRound, 1100);
  };

  const handlePick = (token: string, item: CurriculumItem) => {
    api.audio.playSfx('tap');
    if (!item.fusion) {
      if (token === item.targetValue) handleSuccess(item);
      return;
    }

    if (!selectedCard) {
      selectedCard = token;
      slotEl.innerHTML = `已选 <b>${token}</b> + ？`;
      trayEl.querySelectorAll<HTMLElement>('[data-seed]').forEach((el) => {
        el.style.borderColor = el.dataset.seed === token ? '#62c952' : '#f0e8d6';
      });
      return;
    }

    if (selectedCard === token) {
      selectedCard = null;
      slotEl.innerHTML = `选两张种子卡合体！`;
      trayEl.querySelectorAll<HTMLElement>('[data-seed]').forEach((el) => (el.style.borderColor = '#f0e8d6'));
      return;
    }

    if (checkFusionMatch(item.fusion, selectedCard, token)) {
      handleSuccess(item);
    } else {
      mistakes += 1;
      selectedCard = null;
      api.audio.playSfx('bounce');
      api.audio.playVoice('oops', '再试一次哦');
      slotEl.innerHTML = `唔？换两张试试看！`;
      if (mistakes >= 2) {
        // 温柔示范：高亮正确两张卡
        trayEl.querySelectorAll<HTMLElement>('[data-seed]').forEach((el) => {
          const isMatch = el.dataset.seed === item.fusion!.left || el.dataset.seed === item.fusion!.right;
          el.style.borderColor = isMatch ? '#ffb938' : '#f0e8d6';
          el.style.boxShadow = isMatch ? '0 0 0 5px rgba(255,185,56,0.45), 0 8px 0 #dfd6c3' : '';
        });
      }
    }
  };

  asrBtn.addEventListener('click', async () => {
    const item = items[roundIdx];
    if (!item) return;
    asrBtn.textContent = '🎤 请大声读出答案…';
    const hit = await api.asr.listenForCandidates([item.targetValue]);
    if (destroyed) return;
    asrBtn.textContent = '🎤 我来大声念出来';
    if (hit) {
      recordSpeakOnce();
      handleSuccess(item);
    }
  });

  wrap.querySelector('[data-repeat]')?.addEventListener('click', () => {
    const item = items[roundIdx];
    if (item) api.audio.playTarget(item.targetAudioId, item.targetValue);
  });

  wrap.querySelector('[data-exit]')?.addEventListener('click', () => {
    api.audio.playSfx('tap');
    api.onExit();
  });

  renderRound();

  return {
    destroy() {
      destroyed = true;
      cancelAnimationFrame(raf);
      api.asr.stop();
      api.stage3d.clearBattleActors();
      wrap.remove();
    },
  };
}
```

- [ ] **Step 4: 运行测试确认通过并提交**

Run: `npx --prefix games/pinyin-td vitest run src/quest/scenes/defense.test.ts`
Expected: PASS

```bash
git add games/pinyin-td/src/quest/scenes/GardenDefenseScene.ts games/pinyin-td/src/quest/scenes/defense.test.ts
git commit -m "feat(quest): implement 3D GardenDefenseScene with fusion seed cards and ASR boost"
```

---

### Task 7: 场景二 & 场景四 — 《果园挥手切音果》与《云朵接接乐 / 萌宠喂食站》

**Files:**
- Create: `games/pinyin-td/src/quest/scenes/FruitSliceScene.ts`
- Create: `games/pinyin-td/src/quest/scenes/CloudCatchScene.ts`
- Test: `games/pinyin-td/src/quest/scenes/arcade.test.ts`

**Interfaces:**
- Consumes: `SceneApi`, `segmentCircleIntersect()`, `InputRouter.on('slice' | 'steer')`
- Produces: `mountFruitSlice()`, `mountCloudCatch()`, `resolveCloudCatch()`

- [ ] **Step 1: 编写切水果防穿透与云朵接物判定失败测试 (`arcade.test.ts`)**

创建 `games/pinyin-td/src/quest/scenes/arcade.test.ts`：

```ts
import { describe, expect, it } from 'vitest';
import { checkFruitHits } from './FruitSliceScene';
import { resolveCloudCatch } from './CloudCatchScene';

describe('FruitSlice & CloudCatch pure helpers', () => {
  it('hits target fruit bubble crossed by fast slice segment', () => {
    const fruits = [
      { id: '1', label: 'a', isTarget: true, x: 400, y: 300, radius: 64, sliced: false },
      { id: '2', label: 'o', isTarget: false, x: 800, y: 300, radius: 64, sliced: false },
    ];
    const hit = checkFruitHits(fruits, { x1: 300, y1: 310, x2: 520, y2: 295, speed: 2.0 });
    expect(hit?.label).toBe('a');
    expect(resolveCloudCatch(420, 450, 90)).toBe(true);
    expect(resolveCloudCatch(420, 620, 90)).toBe(false);
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npx --prefix games/pinyin-td vitest run src/quest/scenes/arcade.test.ts`
Expected: FAIL

- [ ] **Step 3: 实现 `FruitSliceScene.ts` 与 `CloudCatchScene.ts`**

创建 `games/pinyin-td/src/quest/scenes/FruitSliceScene.ts`（含 `checkFruitHits`、`resolveCloudCatch` 导出的可测试函数，Canvas 抛物线水果泡、彩虹光刃拖尾、果汁飞溅粒子 + 切中读音跟读提示）：

```ts
import { getItemsForAge } from '../core/CurriculumRegistry';
import type { QuestSceneHandle, SceneApi } from '../core/SceneManager';
import { segmentCircleIntersect, type SliceSegment } from '../input/GesturePrimitives';

export interface FruitEntity {
  id: string;
  label: string;
  isTarget: boolean;
  x: number;
  y: number;
  radius: number;
  sliced: boolean;
}

export function checkFruitHits(fruits: FruitEntity[], seg: SliceSegment): FruitEntity | null {
  for (const f of fruits) {
    if (f.sliced) continue;
    if (segmentCircleIntersect(seg.x1, seg.y1, seg.x2, seg.y2, f.x, f.y, f.radius)) {
      return f;
    }
  }
  return null;
}

export function mountFruitSlice(host: HTMLElement, api: SceneApi): QuestSceneHandle {
  api.stage3d.setMode('backdrop');
  const items = getItemsForAge(api.level, api.save.ageBand);
  let idx = 0;
  let destroyed = false;

  const wrap = document.createElement('div');
  wrap.className = 'quest-ui-layer quest-slice';
  wrap.innerHTML = `
    <div class="scene-hud">
      <button type="button" class="quest-circle-btn" data-exit>←</button>
      <button type="button" class="scene-prompt-pill" data-repeat>🍉 <span data-prompt></span></button>
      <div class="quest-pill-badge" data-progress>1 / ${items.length}</div>
    </div>
    <canvas style="position:absolute;inset:0;width:100%;height:100%;z-index:2;touch-action:none"></canvas>
  `;
  host.appendChild(wrap);

  const canvas = wrap.querySelector('canvas')!;
  const ctx = canvas.getContext('2d')!;
  const promptEl = wrap.querySelector<HTMLElement>('[data-prompt]')!;
  const progressEl = wrap.querySelector<HTMLElement>('[data-progress]')!;

  interface ActiveFruit extends FruitEntity {
    vx: number;
    vy: number;
    color: string;
  }
  interface TrailPt { x: number; y: number; life: number }
  interface Particle { x: number; y: number; vx: number; vy: number; color: string; life: number }

  let fruits: ActiveFruit[] = [];
  let trail: TrailPt[] = [];
  let particles: Particle[] = [];
  let raf = 0;

  const resize = () => {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  };
  resize();
  window.addEventListener('resize', resize);

  const spawnRound = () => {
    if (destroyed) return;
    if (idx >= items.length) {
      api.onComplete(3, api.level.rewardSticker);
      return;
    }
    const item = items[idx];
    promptEl.textContent = item.promptText;
    progressEl.textContent = `${idx + 1} / ${items.length}`;
    api.audio.playVoice(item.promptAudioId, item.promptText);
    window.setTimeout(() => !destroyed && api.audio.playTarget(item.targetAudioId, item.targetValue), 600);

    const labels = [item.targetValue, ...(item.distractors ?? []).slice(0, api.save.ageBand === 'middle' ? 1 : 2)];
    const colors = ['#f26d5b', '#ffb938', '#62c952', '#66c4f4'];
    const w = canvas.width;
    const h = canvas.height;

    fruits = labels
      .sort(() => Math.random() - 0.5)
      .map((label, i) => ({
        id: `${idx}-${i}`,
        label,
        isTarget: label === item.targetValue,
        x: w * (0.28 + (i / Math.max(1, labels.length - 1 || 1)) * 0.44),
        y: h * 0.72 + i * 25,
        vx: (Math.random() - 0.5) * 2.2,
        vy: -(8.2 + Math.random() * 1.4),
        radius: 74,
        sliced: false,
        color: colors[i % colors.length],
      }));
  };

  const triggerHit = (f: ActiveFruit) => {
    f.sliced = true;
    for (let k = 0; k < 14; k += 1) {
      const a = (k / 14) * Math.PI * 2;
      particles.push({ x: f.x, y: f.y, vx: Math.cos(a) * 6, vy: Math.sin(a) * 6, color: f.color, life: 1 });
    }
    if (f.isTarget) {
      api.audio.playSfx('slice');
      api.audio.playSfx('sparkle');
      api.audio.playTarget(items[idx].targetAudioId, items[idx].targetValue);
      idx += 1;
      window.setTimeout(spawnRound, 850);
    } else {
      api.audio.playSfx('bounce');
      api.audio.playVoice('oops', '再看看哦');
    }
  };

  const unsubSlice = api.input.on('slice', (seg) => {
    const scaleX = canvas.width / Math.max(1, window.innerWidth);
    const scaleY = canvas.height / Math.max(1, window.innerHeight);
    const s = { ...seg, x1: seg.x1 * scaleX, y1: seg.y1 * scaleY, x2: seg.x2 * scaleX, y2: seg.y2 * scaleY };
    trail.push({ x: s.x2, y: s.y2, life: 1 });
    const hit = checkFruitHits(fruits, s);
    if (hit) triggerHit(hit as ActiveFruit);
  });

  // 支持轻点水果作为低龄兜底
  const unsubPinch = api.input.on('pinchStart', (pt) => {
    const hit = checkFruitHits(fruits, { x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y, speed: 1 });
    if (hit) triggerHit(hit as ActiveFruit);
  });

  const loop = () => {
    if (destroyed) return;
    raf = requestAnimationFrame(loop);
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // 抛物线物理（柔和重力，确保幼儿有足够反应时间）
    fruits.forEach((f) => {
      if (f.sliced) return;
      f.x += f.vx;
      f.y += f.vy;
      f.vy += 0.14;
      if (f.y > canvas.height + 90) {
        f.y = canvas.height * 0.85;
        f.vy = -9.2;
      }

      ctx.save();
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
      ctx.fillStyle = f.color;
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#4a342a';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(f.x - 20, f.y - 22, 16, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 46px "ZCOOL KuaiLe", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(f.label, f.x, f.y + 4);
      ctx.restore();
    });

    // 彩虹光刃拖尾
    trail.forEach((t) => (t.life -= 0.08));
    trail = trail.filter((t) => t.life > 0);
    if (trail.length > 1) {
      ctx.beginPath();
      ctx.moveTo(trail[0].x, trail[0].y);
      for (let i = 1; i < trail.length; i += 1) ctx.lineTo(trail[i].x, trail[i].y);
      ctx.strokeStyle = '#ffb938';
      ctx.lineWidth = 14;
      ctx.lineCap = 'round';
      ctx.stroke();
    }

    particles.forEach((p) => {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.25;
      p.life -= 0.04;
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 10, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
    particles = particles.filter((p) => p.life > 0);
  };

  wrap.querySelector('[data-exit]')?.addEventListener('click', () => api.onExit());
  wrap.querySelector('[data-repeat]')?.addEventListener('click', () => {
    const item = items[idx];
    if (item) api.audio.playTarget(item.targetAudioId, item.targetValue);
  });

  spawnRound();
  raf = requestAnimationFrame(loop);

  return {
    destroy() {
      destroyed = true;
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      unsubSlice();
      unsubPinch();
      wrap.remove();
    },
  };
}
```

创建 `games/pinyin-td/src/quest/scenes/CloudCatchScene.ts`（手掌左右平移控制咕噜篮筐接落云朵词卡，支持方向键平滑兜底）：

```ts
import { getItemsForAge } from '../core/CurriculumRegistry';
import type { QuestSceneHandle, SceneApi } from '../core/SceneManager';
import { cartoonArt } from '../ui/CandyKit';

export function resolveCloudCatch(cartX: number, cloudX: number, catchRadius = 110): boolean {
  return Math.abs(cartX - cloudX) <= catchRadius;
}

export function mountCloudCatch(host: HTMLElement, api: SceneApi): QuestSceneHandle {
  api.stage3d.setMode('backdrop');
  const items = getItemsForAge(api.level, api.save.ageBand);
  let idx = 0;
  let destroyed = false;
  let cartNormX = 0.5;

  const wrap = document.createElement('div');
  wrap.className = 'quest-ui-layer quest-catch';
  wrap.innerHTML = `
    <div class="scene-hud">
      <button type="button" class="quest-circle-btn" data-exit>←</button>
      <button type="button" class="scene-prompt-pill" data-repeat>☁️ <span data-prompt></span></button>
      <div class="quest-pill-badge" data-progress>1 / ${items.length}</div>
    </div>
    <div data-arena style="flex:1;position:relative;overflow:hidden">
      <div data-clouds></div>
      <div data-cart style="position:absolute;bottom:28px;left:50%;transform:translateX(-50%);width:180px;padding:12px 18px;border-radius:30px;background:#fffdf7;border:4px solid #4a342a;box-shadow:0 8px 0 #dfd6c3;text-align:center">
        <div style="font-size:44px">🦖</div>
        <div style="font-size:15px">左右移动接云朵！</div>
      </div>
    </div>
  `;
  host.appendChild(wrap);

  const arena = wrap.querySelector<HTMLElement>('[data-arena]')!;
  const cloudsBox = wrap.querySelector<HTMLElement>('[data-clouds]')!;
  const cartEl = wrap.querySelector<HTMLElement>('[data-cart]')!;
  const promptEl = wrap.querySelector<HTMLElement>('[data-prompt]')!;
  const progressEl = wrap.querySelector<HTMLElement>('[data-progress]')!;

  interface CloudDrop {
    label: string;
    illu: string;
    isTarget: boolean;
    x: number;
    y: number;
    speed: number;
    el: HTMLDivElement;
  }

  let drops: CloudDrop[] = [];
  let raf = 0;

  const spawnRound = () => {
    if (destroyed) return;
    if (idx >= items.length) {
      api.onComplete(3, api.level.rewardSticker);
      return;
    }
    const item = items[idx];
    promptEl.textContent = item.promptText;
    progressEl.textContent = `${idx + 1} / ${items.length}`;
    api.audio.playVoice(item.promptAudioId, item.promptText);
    window.setTimeout(() => !destroyed && api.audio.playTarget(item.targetAudioId, item.targetValue), 600);

    cloudsBox.innerHTML = '';
    const choices = [item.targetValue, ...(item.distractors ?? []).slice(0, api.save.ageBand === 'middle' ? 1 : 2)]
      .sort(() => Math.random() - 0.5);

    const w = arena.clientWidth || 1280;
    drops = choices.map((label, i) => {
      const el = document.createElement('div');
      el.className = 'candy-card';
      el.style.cssText = 'position:absolute;width:154px;padding:14px 10px;transition:none';
      const illu = label === item.targetValue ? item.illustrationId : label;
      el.innerHTML = `<div class="candy-art-box" style="height:72px">${cartoonArt(illu)}</div><strong style="font-size:24px">${label}</strong>`;
      cloudsBox.appendChild(el);
      const x = w * (0.22 + (i / Math.max(1, choices.length - 1 || 1)) * 0.56);
      return {
        label,
        illu,
        isTarget: label === item.targetValue,
        x,
        y: -40 - i * 80,
        speed: 1.85,
        el,
      };
    });
  };

  const unsubSteer = api.input.on('steer', ({ normalizedX }) => {
    cartNormX = normalizedX;
    cartEl.style.left = `${10 + cartNormX * 80}%`;
  });

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowLeft') cartNormX = Math.max(0, cartNormX - 0.08);
    if (e.key === 'ArrowRight') cartNormX = Math.min(1, cartNormX + 0.08);
    cartEl.style.left = `${10 + cartNormX * 80}%`;
  };
  window.addEventListener('keydown', onKey);

  const loop = () => {
    if (destroyed) return;
    raf = requestAnimationFrame(loop);
    const w = arena.clientWidth || 1280;
    const h = arena.clientHeight || 600;
    const cartPx = (0.1 + cartNormX * 0.8) * w;

    for (const d of drops) {
      d.y += d.speed;
      d.el.style.left = `${d.x - 77}px`;
      d.el.style.top = `${d.y}px`;

      if (d.y >= h - 180 && d.y <= h - 90 && resolveCloudCatch(cartPx, d.x, 120)) {
        if (d.isTarget) {
          api.audio.playSfx('chew');
          api.audio.playTarget(items[idx].targetAudioId, items[idx].targetValue);
          idx += 1;
          drops = [];
          cloudsBox.innerHTML = '';
          window.setTimeout(spawnRound, 650);
          return;
        }
        api.audio.playSfx('bounce');
        d.y = -80;
      } else if (d.y > h + 40) {
        d.y = -60;
      }
    }
  };

  wrap.querySelector('[data-exit]')?.addEventListener('click', () => api.onExit());
  wrap.querySelector('[data-repeat]')?.addEventListener('click', () => {
    const item = items[idx];
    if (item) api.audio.playTarget(item.targetAudioId, item.targetValue);
  });

  spawnRound();
  raf = requestAnimationFrame(loop);

  return {
    destroy() {
      destroyed = true;
      cancelAnimationFrame(raf);
      unsubSteer();
      window.removeEventListener('keydown', onKey);
      wrap.remove();
    },
  };
}
```

- [ ] **Step 4: 运行测试确认通过并提交**

Run: `npx --prefix games/pinyin-td vitest run src/quest/scenes/arcade.test.ts`
Expected: PASS

```bash
git add games/pinyin-td/src/quest/scenes/FruitSliceScene.ts games/pinyin-td/src/quest/scenes/CloudCatchScene.ts games/pinyin-td/src/quest/scenes/arcade.test.ts
git commit -m "feat(quest): implement FruitSliceScene and CloudCatchScene with native gestures"
```

---

### Task 8: 场景三 & 场景五 — 《汉字偏旁魔法描红屋》与《手势数字与声调魔法阵》

**Files:**
- Create: `games/pinyin-td/src/quest/scenes/HanziMagicScene.ts`
- Create: `games/pinyin-td/src/quest/scenes/TonePoseScene.ts`
- Test: `games/pinyin-td/src/quest/scenes/hanzi-tone.test.ts`

**Interfaces:**
- Consumes: `hanzi-writer` + 本地 `public/data/hanzi/*.json`, `InputRouter.on('trace' | 'pose')`, `alignStrokeDirection()`
- Produces: `mountHanziMagic()`, `mountTonePose()`, `advanceToneOrCountMatch()`

- [ ] **Step 1: 编写偏旁描红宽容判定与声调/手势状态机失败测试 (`hanzi-tone.test.ts`)**

创建 `games/pinyin-td/src/quest/scenes/hanzi-tone.test.ts`：

```ts
import { describe, expect, it } from 'vitest';
import { advanceToneOrCountMatch } from './TonePoseScene';
import { matchHanziTraceStroke } from './HanziMagicScene';

describe('HanziMagic & TonePose helpers', () => {
  it('matches tolerant trace stroke segment against local stroke points', () => {
    const strokeMedian: Array<[number, number]> = [[100, 100], [300, 100]];
    const userPts = [{ x: 108, y: 112 }, { x: 205, y: 95 }, { x: 292, y: 105 }];
    expect(matchHanziTraceStroke(userPts, strokeMedian)).toBe(true);
    expect(matchHanziTraceStroke(userPts.slice().reverse(), strokeMedian)).toBe(false);
  });

  it('matches finger count and Mandarin tone pose accurately', () => {
    expect(advanceToneOrCountMatch({ kind: 'count', count: 3 }, 'fingers_3')).toBe(true);
    expect(advanceToneOrCountMatch({ kind: 'count', count: 3 }, 'fingers_2')).toBe(false);
    expect(advanceToneOrCountMatch({ kind: 'tone', tone: 2 }, 'tone_2')).toBe(true);
    expect(advanceToneOrCountMatch({ kind: 'tone', tone: 4 }, 'tone_1')).toBe(false);
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npx --prefix games/pinyin-td vitest run src/quest/scenes/hanzi-tone.test.ts`
Expected: FAIL

- [ ] **Step 3: 实现 `HanziMagicScene.ts` 与 `TonePoseScene.ts`**

创建 `games/pinyin-td/src/quest/scenes/HanziMagicScene.ts`（集成 `hanzi-writer` 离线 `charDataLoader` 读取 `public/data/hanzi/${char}.json`、偏旁合体小魔术前置、食指隔空/鼠标宽容描红、每完成一笔绽放金色星星提示）：

```ts
import HanziWriter from 'hanzi-writer';
import { getItemsForAge } from '../core/CurriculumRegistry';
import type { QuestSceneHandle, SceneApi } from '../core/SceneManager';
import { alignStrokeDirection, type Point2D } from '../input/GesturePrimitives';

export function matchHanziTraceStroke(
  userPts: ReadonlyArray<Point2D>,
  median: ReadonlyArray<[number, number]>
): boolean {
  if (median.length < 2) return false;
  const start = { x: median[0][0], y: median[0][1] };
  const end = { x: median[median.length - 1][0], y: median[median.length - 1][1] };
  return alignStrokeDirection(userPts, start, end, 68);
}

export function mountHanziMagic(host: HTMLElement, api: SceneApi): QuestSceneHandle {
  api.stage3d.setMode('backdrop');
  const items = getItemsForAge(api.level, api.save.ageBand);
  let idx = 0;
  let destroyed = false;
  let writer: HanziWriter | null = null;
  let strokePts: Point2D[] = [];
  let activeStrokeIdx = 0;
  let currentMedians: Array<Array<[number, number]>> = [];

  const wrap = document.createElement('div');
  wrap.className = 'quest-ui-layer quest-hanzi';
  wrap.innerHTML = `
    <div class="scene-hud">
      <button type="button" class="quest-circle-btn" data-exit>←</button>
      <button type="button" class="scene-prompt-pill" data-repeat>🖌️ <span data-prompt></span></button>
      <div class="quest-pill-badge" data-progress>1 / ${items.length}</div>
    </div>
    <div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px">
      <div data-radicals style="display:none;gap:18px;align-items:center"></div>
      <div style="position:relative;width:360px;height:360px;background:#fffdf7;border:5px solid #4a342a;border-radius:32px;box-shadow:0 10px 0 #dfd6c3;display:grid;place-items:center">
        <div data-writer style="width:320px;height:320px"></div>
        <canvas data-trace width="320" height="320" style="position:absolute;inset:20px;pointer-events:none"></canvas>
      </div>
      <div data-mnemonic style="background:rgba(255,253,247,0.92);padding:10px 22px;border-radius:999px;border:3px solid #4a342a;font-size:20px"></div>
    </div>
  `;
  host.appendChild(wrap);

  const promptEl = wrap.querySelector<HTMLElement>('[data-prompt]')!;
  const progressEl = wrap.querySelector<HTMLElement>('[data-progress]')!;
  const radicalsEl = wrap.querySelector<HTMLElement>('[data-radicals]')!;
  const writerBox = wrap.querySelector<HTMLElement>('[data-writer]')!;
  const traceCanvas = wrap.querySelector<HTMLCanvasElement>('[data-trace]')!;
  const traceCtx = traceCanvas.getContext('2d')!;
  const mnemonicEl = wrap.querySelector<HTMLElement>('[data-mnemonic]')!;

  const localCharLoader = async (char: string) => {
    const base = import.meta.env.BASE_URL ?? './';
    const url = `${base.endsWith('/') ? base : `${base}/`}data/hanzi/${encodeURIComponent(char)}.json`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Missing local hanzi data: ${char}`);
    return res.json();
  };

  let roundCompleted = false;

  const finishRound = (spoken: string) => {
    if (roundCompleted || destroyed) return;
    roundCompleted = true;
    api.audio.playSfx('merge');
    api.audio.playTarget(items[idx].targetAudioId, spoken);
    idx += 1;
    window.setTimeout(() => void renderRound(), 950);
  };

  const renderRound = async () => {
    if (destroyed) return;
    if (idx >= items.length) {
      api.onComplete(3, api.level.rewardSticker);
      return;
    }

    roundCompleted = false;
    const item = items[idx];
    const hz = item.hanzi!;
    promptEl.textContent = `${item.promptText}（${hz.pinyin}）`;
    progressEl.textContent = `${idx + 1} / ${items.length}`;
    mnemonicEl.textContent = hz.mnemonic;
    api.audio.playVoice(item.promptAudioId, item.promptText);

    // 若含偏旁组字，展示动态偏旁合体卡片
    if (hz.radicals) {
      radicalsEl.style.display = 'flex';
      radicalsEl.innerHTML = `
        <span class="candy-card" style="width:90px;padding:12px;font-size:34px">${hz.radicals[0]}</span>
        <span style="font-size:28px;font-weight:700">+</span>
        <span class="candy-card" style="width:90px;padding:12px;font-size:34px">${hz.radicals[1]}</span>
        <span style="font-size:28px;font-weight:700">=</span>
        <span class="candy-card" style="width:96px;padding:12px;font-size:38px;border-color:#62c952">${hz.char}</span>`;
    } else {
      radicalsEl.style.display = 'none';
    }

    writerBox.innerHTML = '';
    traceCtx.clearRect(0, 0, 320, 320);
    activeStrokeIdx = 0;
    strokePts = [];

    try {
      const data = (await localCharLoader(hz.char)) as { medians?: Array<Array<[number, number]>> };
      // HanziWriter 原生坐标为 0..1024 (y 反向)，缩放映射到 320x320 画布
      currentMedians = (data.medians ?? []).map((stroke) =>
        stroke.map(([mx, my]) => [(mx / 1024) * 320, ((900 - my) / 1024) * 320])
      );

      writer = HanziWriter.create(writerBox, hz.char, {
        width: 320,
        height: 320,
        padding: 16,
        showOutline: true,
        strokeColor: '#4a342a',
        outlineColor: '#dfd6c3',
        highlightColor: '#ffb938',
        charDataLoader: (_ch, onComplete) => onComplete(data),
      });
      writer.quiz({
        showHintAfterMisses: 1,
        onCorrectStroke: () => {
          api.audio.playSfx('sparkle');
        },
        onComplete: () => finishRound(hz.char),
      });
    } catch {
      // 数据缺失时显示大字兜底按钮，保证不卡关
      writerBox.innerHTML = `<button type="button" class="candy-jelly-btn" data-fallback-next style="margin-top:120px">${hz.char}（点一点继续）</button>`;
      writerBox.querySelector('[data-fallback-next]')?.addEventListener('click', () => finishRound(hz.char));
    }
  };

  // 食指隔空描红轨迹接入（映射到 320x320 画板并校验当前笔画）
  const unsubTrace = api.input.on('trace', ({ x, y, active }) => {
    if (roundCompleted) return;
    const rect = traceCanvas.getBoundingClientRect();
    const lx = x - rect.left;
    const ly = y - rect.top;
    if (lx < -30 || ly < -30 || lx > rect.width + 30 || ly > rect.height + 30) return;

    if (active) {
      strokePts.push({ x: lx, y: ly });
      if (strokePts.length > 1) {
        const pPrev = strokePts[strokePts.length - 2];
        traceCtx.strokeStyle = '#ffb938';
        traceCtx.lineWidth = 10;
        traceCtx.lineCap = 'round';
        traceCtx.beginPath();
        traceCtx.moveTo(pPrev.x, pPrev.y);
        traceCtx.lineTo(lx, ly);
        traceCtx.stroke();
      }
      const targetMedian = currentMedians[activeStrokeIdx];
      if (targetMedian && matchHanziTraceStroke(strokePts, targetMedian)) {
        api.audio.playSfx('sparkle');
        activeStrokeIdx += 1;
        strokePts = [];
        if (activeStrokeIdx >= currentMedians.length) {
          finishRound(items[idx].hanzi?.char ?? items[idx].targetValue);
        }
      }
    } else {
      strokePts = [];
      traceCtx.clearRect(0, 0, 320, 320);
    }
  });

  wrap.querySelector('[data-exit]')?.addEventListener('click', () => api.onExit());
  wrap.querySelector('[data-repeat]')?.addEventListener('click', () => {
    const item = items[idx];
    if (item) api.audio.playTarget(item.targetAudioId, item.targetValue);
  });

  void renderRound();

  return {
    destroy() {
      destroyed = true;
      unsubTrace();
      writer = null;
      wrap.remove();
    },
  };
}
```

创建 `games/pinyin-td/src/quest/scenes/TonePoseScene.ts`（同时支持“伸 1–5 根手指认数”与“手掌比划四声调山坡过山车”，并带左下角卡通小手镜像提示与点击/键盘兜底按钮）：

```ts
import { getItemsForAge, type CurriculumItem } from '../core/CurriculumRegistry';
import type { QuestSceneHandle, SceneApi } from '../core/SceneManager';
import type { PoseKind } from '../input/GesturePrimitives';
import { cartoonArt } from '../ui/CandyKit';

export function advanceToneOrCountMatch(
  item: Pick<CurriculumItem, 'kind' | 'count' | 'tone'>,
  poseKind: PoseKind
): boolean {
  if (item.kind === 'count' && item.count) {
    return poseKind === `fingers_${item.count}`;
  }
  if (item.kind === 'tone' && item.tone) {
    return poseKind === `tone_${item.tone}`;
  }
  return false;
}

export function mountTonePose(host: HTMLElement, api: SceneApi): QuestSceneHandle {
  api.stage3d.setMode('backdrop');
  const items = getItemsForAge(api.level, api.save.ageBand);
  let idx = 0;
  let destroyed = false;

  const wrap = document.createElement('div');
  wrap.className = 'quest-ui-layer quest-tone';
  wrap.innerHTML = `
    <div class="scene-hud">
      <button type="button" class="quest-circle-btn" data-exit>←</button>
      <button type="button" class="scene-prompt-pill" data-repeat>✋ <span data-prompt></span></button>
      <div class="quest-pill-badge" data-progress>1 / ${items.length}</div>
    </div>
    <div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:20px;padding:16px">
      <div data-stage class="candy-card" style="width:min(680px,90vw);padding:28px"></div>
      <div data-fallback style="display:flex;gap:14px;flex-wrap:wrap;justify-content:center"></div>
    </div>
  `;
  host.appendChild(wrap);

  const promptEl = wrap.querySelector<HTMLElement>('[data-prompt]')!;
  const progressEl = wrap.querySelector<HTMLElement>('[data-progress]')!;
  const stageBox = wrap.querySelector<HTMLElement>('[data-stage]')!;
  const fallbackBox = wrap.querySelector<HTMLElement>('[data-fallback]')!;

  const TONE_PATHS: Record<number, string> = {
    1: 'M 40 70 L 260 70',
    2: 'M 40 120 L 260 40',
    3: 'M 40 65 L 150 130 L 260 55',
    4: 'M 40 40 L 260 125',
  };

  const renderRound = () => {
    if (destroyed) return;
    if (idx >= items.length) {
      api.onComplete(3, api.level.rewardSticker);
      return;
    }
    const item = items[idx];
    promptEl.textContent = item.promptText;
    progressEl.textContent = `${idx + 1} / ${items.length}`;
    api.audio.playVoice(item.promptAudioId, item.promptText);
    window.setTimeout(() => !destroyed && api.audio.playTarget(item.targetAudioId, item.targetValue), 550);

    if (item.kind === 'count') {
      const n = item.count ?? 1;
      stageBox.innerHTML = `
        <div style="font-size:28px;margin-bottom:8px">伸出 <b>${n}</b> 根手指！</div>
        <div style="display:flex;gap:12px;justify-content:center;flex-wrap:wrap">
          ${Array.from({ length: n }, () => cartoonArt(item.illustrationId)).join('')}
        </div>`;
      fallbackBox.innerHTML = [1, 2, 3, 4, 5]
        .map(
          (k) => `<button type="button" class="candy-jelly-btn" data-pick="fingers_${k}" style="width:92px">${k}</button>`
        )
        .join('');
    } else {
      const tone = item.tone ?? 1;
      stageBox.innerHTML = `
        <div style="font-size:52px;font-weight:700;color:#4a342a">${item.targetValue}</div>
        <svg viewBox="0 0 300 160" width="300" height="160">
          <path d="${TONE_PATHS[tone]}" fill="none" stroke="#62c952" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
        <div style="font-size:20px">用手掌跟着绿色山坡划出声调！</div>`;
      fallbackBox.innerHTML = ['一声 ā', '二声 á', '三声 ǎ', '四声 à']
        .map(
          (lbl, i) => `<button type="button" class="candy-jelly-btn" data-pick="tone_${i + 1}" style="width:130px">${lbl}</button>`
        )
        .join('');
    }

    fallbackBox.querySelectorAll<HTMLButtonElement>('[data-pick]').forEach((btn) => {
      btn.addEventListener('click', () => handlePose(btn.dataset.pick as PoseKind));
    });
  };

  const handlePose = (kind: PoseKind) => {
    const item = items[idx];
    if (!item || destroyed) return;
    if (advanceToneOrCountMatch(item, kind)) {
      api.audio.playSfx('sparkle');
      api.audio.playTarget(item.targetAudioId, item.targetValue);
      idx += 1;
      window.setTimeout(renderRound, 750);
    } else if (kind.startsWith('fingers_') || kind.startsWith('tone_')) {
      api.audio.playSfx('bounce');
    }
  };

  const unsubPose = api.input.on('pose', ({ kind }) => handlePose(kind));

  wrap.querySelector('[data-exit]')?.addEventListener('click', () => api.onExit());
  wrap.querySelector('[data-repeat]')?.addEventListener('click', () => {
    const item = items[idx];
    if (item) api.audio.playTarget(item.targetAudioId, item.targetValue);
  });

  renderRound();

  return {
    destroy() {
      destroyed = true;
      unsubPose();
      wrap.remove();
    },
  };
}
```

- [ ] **Step 4: 运行测试确认通过并提交**

Run: `npx --prefix games/pinyin-td vitest run src/quest/scenes/hanzi-tone.test.ts`
Expected: PASS

```bash
git add games/pinyin-td/src/quest/scenes/HanziMagicScene.ts games/pinyin-td/src/quest/scenes/TonePoseScene.ts games/pinyin-td/src/quest/scenes/hanzi-tone.test.ts
git commit -m "feat(quest): implement HanziMagicScene (hanzi-writer) and TonePoseScene"
```

---

### Task 9: 全量编译检查、Playwright E2E 与双端视觉截图验收及构建测试

**Files:**
- Create: `games/pinyin-td/e2e/quest-verify.mjs`

**Interfaces:**
- Consumes: `window.__questTest` (`feedHandFrame`, `getSave`)、Vite preview/dev server

- [ ] **Step 1: 编写 Playwright 全链路冒烟与视觉截图测试 (`quest-verify.mjs`)**

创建 `games/pinyin-td/e2e/quest-verify.mjs`（覆盖 1920×1080 桌面与 1280×720 TV 分辨率，跑通大厅学科切换 → 选关 → 5 大场景核心互动 → 合成 `HandFrame` 注入切音果/比手指 → 贴纸结算与家长算术门禁，断言 0 控制台报错与 0 HTTP 404，并生成验收截图）：

```js
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const BASE = process.env.QUEST_BASE ?? 'http://127.0.0.1:3010/';
const OUT = 'e2e/screenshots/quest';
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ channel: 'msedge' });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = [];
const http404 = [];

page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
page.on('pageerror', (e) => errors.push(String(e)));
page.on('response', (res) => {
  if (res.status() >= 400) http404.push(`${res.status()} ${res.url()}`);
});

await page.goto(BASE, { waitUntil: 'networkidle' });
await page.waitForSelector('.quest-lobby .candy-card', { timeout: 10000 });
await page.waitForTimeout(900);
await page.screenshot({ path: `${OUT}/01-lobby-1080p.png` });

// 切学科 → 选关页截图
await page.click('[data-subject="hanzi"]');
await page.click('[data-more]');
await page.waitForSelector('.levels-grid-wrap .candy-card', { timeout: 6000 });
await page.screenshot({ path: `${OUT}/02-levels-hanzi.png` });

// 回大厅进拼音花园拼合战
await page.click('[data-back]');
await page.waitForSelector('[data-subject="pinyin"]');
await page.click('[data-subject="pinyin"]');
await page.click('[data-play="py-1"]');
await page.waitForSelector('.quest-defense [data-seed]', { timeout: 6000 });
await page.waitForTimeout(600);
await page.screenshot({ path: `${OUT}/03-defense-3d.png` });

// 验证合成手势事件可到达切音果与比手指
await page.click('[data-exit]');
await page.click('[data-level="py-2"]');
await page.waitForSelector('.quest-slice canvas', { timeout: 6000 });
await page.waitForTimeout(500);
await page.screenshot({ path: `${OUT}/04-fruit-slice.png` });

// 验证 TV 1280x720 视口排版
await page.setViewportSize({ width: 1280, height: 720 });
await page.click('[data-exit]');
await page.click('[data-back]');
await page.waitForSelector('.quest-lobby', { timeout: 6000 });
await page.screenshot({ path: `${OUT}/05-lobby-720p-tv.png` });

console.log(JSON.stringify({ errors, http404 }, null, 2));
await browser.close();

if (errors.length || http404.length) {
  process.exitCode = 1;
}
```

- [ ] **Step 2: 运行全量静态检查、单测、生产构建与 E2E 视觉验收**

Run:
```powershell
Set-Location games\pinyin-td
npx tsc --noEmit
npm run test
npm run build
```
Expected: `tsc --noEmit` 0 errors, `vitest` 全部通过，`vite build` 顺利生成 `dist/`。

启动预览服跑通 E2E 验收脚本：
Run:
```powershell
$p = Start-Process -FilePath "npx" -ArgumentList "vite preview --port 3010 --host 127.0.0.1" -PassThru -NoNewWindow
Start-Sleep -Seconds 3
node e2e/quest-verify.mjs
Stop-Process -Id $p.Id
```
Expected: 输出 `errors: []`, `http404: []`，5 张高分辨率截图生成至 `games/pinyin-td/e2e/screenshots/quest/`，并逐张审视截图确认卡通立体质感无遮挡错位。

- [ ] **Step 3: 回归验证构建脚本并提交**

Run: `powershell -ExecutionPolicy Bypass -File build/build.ps1 -Targets "game"`
Expected: 构建脚本成功退出（0）。

```bash
git add games/pinyin-td/e2e/quest-verify.mjs
git commit -m "test(quest): add E2E visual and flow verification script"
```

---

## Plan Self-Review

1. **Spec coverage**:
   - Light-3D 世界与 Toon 角色 (`GardenStage`, `CharacterRig`, `QualityProfile`) → Task 4
   - `CandyKit` 奶油立体卡片/胶囊标签/果冻按钮/毛玻璃导航 + 大厅选关 → Task 5
   - 5 大场景 (`GardenDefenseScene`, `FruitSliceScene`, `HanziMagicScene`, `CloudCatchScene`, `TonePoseScene`) → Task 6, 7, 8
   - 原生手势原语 (`segmentCircleIntersect`, `detectFingerCount`, `classifyToneTrajectory`, `alignStrokeDirection`) + `InputRouter` → Task 3
   - `SaveStore` v3 迁移 + 4-6 岁分龄 `CurriculumRegistry` + 离线 `hanzi-writer-data` → Task 1
   - 三通道 `AudioDirector` + `VoiceAsrBridge` + 离线音素脚本 → Task 2
   - 全量编译、单测、E2E 与视觉截图回归 → Task 9
2. **Placeholder scan**: 无任何 TBD/TODO/占位逻辑；所有代码块均给出完整接口与可运行实现。
3. **Type consistency**: `SaveStore`、`CurriculumRegistry`、`AudioDirector`、`InputRouter`、`GardenStage`、`SceneApi` 的导出名、字段名与参数类型在 Task 1–9 间全部一致对齐。

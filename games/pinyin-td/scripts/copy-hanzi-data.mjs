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
  '叶', '晴', '河', '苗', '男', '羊', '马', '青', '子', '女',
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

/**
 * 语音表演力对比样本：同一句台词，不同音色/风格/参数。
 * 用法：node tools/tts/preview.mjs
 * 输出：tools/tts/samples/*.mp3
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { synthesize } from './edge-tts.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(here, 'samples');
await mkdir(outDir, { recursive: true });

const LINE = '哇！答对啦！你太棒啦！';

const cases = [
  { id: '1-xiaoyi-plain', voice: 'zh-CN-XiaoyiNeural', rate: '-2%', pitch: '+18Hz' },
  { id: '2-xiaoyi-cheerful', voice: 'zh-CN-XiaoyiNeural', rate: '-6%', pitch: '+8Hz', style: 'cheerful', styleDegree: '1.8' },
  { id: '3-xiaoxiao-cheerful', voice: 'zh-CN-XiaoxiaoNeural', rate: '-8%', pitch: '+6Hz', style: 'cheerful', styleDegree: '1.8' },
  { id: '4-yunxia-cheerful', voice: 'zh-CN-YunxiaNeural', rate: '-4%', pitch: '+14Hz', style: 'cheerful', styleDegree: '1.8' },
  { id: '5-xiaoyi-excited', voice: 'zh-CN-XiaoyiNeural', rate: '-4%', pitch: '+10Hz', style: 'excited', styleDegree: '1.6' },
  { id: '6-yunxia-friendly', voice: 'zh-CN-YunxiaNeural', rate: '-4%', pitch: '+14Hz', style: 'friendly', styleDegree: '1.5' },
  { id: '7-xiaoyi-affectionate', voice: 'zh-CN-XiaoyiNeural', rate: '-8%', pitch: '+8Hz', style: 'affectionate', styleDegree: '1.6' },
];

for (const c of cases) {
  try {
    const buf = await synthesize(LINE, c);
    await writeFile(path.join(outDir, `${c.id}.mp3`), buf);
    console.log(`✓ ${c.id}  ${(buf.length / 1024).toFixed(1)} KB`);
  } catch (e) {
    console.error(`✗ ${c.id}: ${e.message}`);
  }
  await new Promise((r) => setTimeout(r, 300));
}
console.log(`\n-> ${outDir}`);

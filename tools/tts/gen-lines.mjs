/**
 * 从 TTS manifest 生成前端回退台词表。
 * 音频缺失/解码失败时，voice.ts 用这张表回退到系统语音，保证"永远有声音"。
 *
 * 用法：node tools/tts/gen-lines.mjs
 */
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCsv } from './edge-tts.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const manifest = path.join(here, 'manifest-v2.csv');
const out = path.join(root, 'games/pinyin-td/src/app/lines.ts');

const rows = parseCsv(await readFile(manifest, 'utf8'));
const body = rows
  .map((r) => `  ${r.id}: ${JSON.stringify(r.text)},`)
  .join('\n');
const roles = rows
  .map((r) => {
    const role = /Yunxia/i.test(r.voice ?? '') ? 'buddy' : 'narrator';
    return `  ${r.id}: '${role}',`;
  })
  .join('\n');

const content = `/**
 * 自动生成，请勿手改。
 * 来源：tools/tts/manifest-v2.csv
 * 重新生成：node tools/tts/gen-lines.mjs
 */

export type VoiceRole = 'buddy' | 'narrator';

export const LINE_TEXT: Record<string, string> = {
${body}
};

export const LINE_ROLE: Record<string, VoiceRole> = {
${roles}
};
`;

await writeFile(out, content, 'utf8');
console.log(`✓ ${path.relative(root, out)} (${rows.length} 条)`);

/**
 * 语音答题端到端：用假麦克风播放「爸」，题目 b/p 应自动选中 b。
 * 前置：node tools/asr/sidecar.mjs
 */
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../../');
const wav = process.env.ASR_WAV || resolve(repoRoot, 'spikes/asr-bench/samples/tts_ba.wav');
if (!fs.existsSync(wav)) throw new Error('缺少测试音频: ' + wav);

const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: [
    '--use-fake-ui-for-media-stream',
    '--use-fake-device-for-media-stream',
    `--use-file-for-fake-audio-capture=${wav}`,
    '--autoplay-policy=no-user-gesture-required',
  ],
});
const ctx = await browser.newContext({ permissions: ['microphone'] });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
await page.goto('http://127.0.0.1:3010/', { waitUntil: 'networkidle' });
await page.evaluate(() => {
  localStorage.clear();
  localStorage.setItem('kidquest.save.v1', JSON.stringify({ stars: {}, settings: { level: 'middle', voiceOn: false, gestureOn: false, gestureGain: 1.5, dailyMinutes: 20, parentPin: '' }, wrongBook: [] }));
});
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(1200);
await page.locator('[data-action="play"][data-game="pinyin"]').first().click();

// 等第一题出现，并用键盘强制选到一道字母题？直接看实际题目
await page.locator('.quiz-hit').first().waitFor({ timeout: 40000 });
for (let i = 0; i < 14; i++) {
  const q = await page.evaluate(() => window.__kidQuestQuiz || null);
  if (q) console.log('QUIZ', JSON.stringify(q));
  if (q && q.state === 'correct') {
    console.log('ASR_AUTO_SELECTED after', i, 's');
    break;
  }
  if (i === 0) await page.waitForTimeout(1500);
  else await page.waitForTimeout(1000);
}
console.log('FINAL', JSON.stringify(await page.evaluate(() => window.__kidQuestQuiz || null)));
console.log('ERRORS', errs.length ? errs.join('\n') : 'none');
await browser.close();

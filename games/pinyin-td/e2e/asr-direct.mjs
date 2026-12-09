/** 直接验证 ASR 链路：假麦克风播放「妈」，候选 [m,f] 应匹配 m */
import { chromium } from '@playwright/test';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../../');
const wav = process.env.ASR_WAV || resolve(repoRoot, 'spikes/asr-bench/samples/tts_ma.wav');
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
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
await page.goto('http://127.0.0.1:3010/', { waitUntil: 'networkidle' });
const result = await page.evaluate(async () => {
  const mod = await import('/src/app/speech/asr.ts');
  const ok = await mod.asrAvailable();
  if (!ok) return { ok, result: null };
  const r = await mod.listenOnce(['m', 'f'], 7000);
  return { ok, result: r };
});
console.log('ASR', JSON.stringify(result));
console.log('ERRORS', errs.length ? errs.join('\n') : 'none');
await browser.close();

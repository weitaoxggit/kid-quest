/** 验证拼读分段播放顺序：blend_ba -> py_b, py_a, syl_ba */
import { chromium } from '@playwright/test';
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
const audio = [];
const errs = [];
page.on('request', (r) => { if (r.url().includes('/audio/tts-v2/')) audio.push(r.url().split('/tts-v2/')[1]); });
page.on('pageerror', (e) => errs.push(e.message));
await page.goto('http://127.0.0.1:3010/', { waitUntil: 'networkidle' });
await page.waitForTimeout(1800);
for (let i = 0; i < 3; i++) { const b = page.locator('.coach-next'); if (await b.count()) await b.click().catch(() => {}); await page.waitForTimeout(300); }
await page.waitForTimeout(1200);
audio.length = 0;
await page.evaluate(async () => {
  const m = await import('/src/app/voice.ts');
  m.playQuestionVoice('blend_ba');
});
await page.waitForTimeout(4000);
console.log('ORDER', audio.join(' -> '));
// 单字母读两遍
audio.length = 0;
await page.evaluate(async () => {
  const m = await import('/src/app/voice.ts');
  m.playQuestionVoice('py_b');
});
await page.waitForTimeout(3000);
console.log('SINGLE', audio.join(' -> '));
console.log('ERRORS', errs.length ? errs.join('\n') : 'none');
await browser.close();

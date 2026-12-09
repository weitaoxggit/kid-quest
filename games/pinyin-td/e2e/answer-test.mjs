/** 验证答题 DOM 命中层（手势依赖它） */
import { chromium } from '@playwright/test';
const url = process.argv[2] || 'http://127.0.0.1:3010/';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
await page.goto(url, { waitUntil: 'networkidle' });
await page.evaluate(() => {
  localStorage.clear();
  localStorage.setItem('kidquest.save.v1', JSON.stringify({ stars: {}, settings: { level: 'middle', voiceOn: false, gestureOn: false, gestureGain: 1.5, dailyMinutes: 20, parentPin: '' }, wrongBook: [] }));
});
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(1500);
await page.locator('[data-action="play"][data-game="pinyin"]').first().click();
await page.locator('.quiz-hit').first().waitFor({ timeout: 35000 });
const info = await page.evaluate(() => [...document.querySelectorAll('.quiz-hit')].map((e) => {
  const r = e.getBoundingClientRect();
  return { label: e.getAttribute('aria-label'), x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
}));
console.log('QUIZ HITS', JSON.stringify(info));
console.log('QUIZ BEFORE', JSON.stringify(await page.evaluate(() => window.__kidQuestQuiz)));
await page.locator('.quiz-hit').first().click();
await page.waitForTimeout(1800);
console.log('QUIZ AFTER ', JSON.stringify(await page.evaluate(() => window.__kidQuestQuiz)));
console.log('ERRORS', errs.length ? errs.join('\n') : 'none');
await browser.close();

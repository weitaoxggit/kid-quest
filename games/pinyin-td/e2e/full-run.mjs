/**
 * 完整一局：只答题、不手动种植物，验证保底能赢。
 */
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
await page.waitForTimeout(1200);
await page.locator('[data-action="play"][data-game="pinyin"]').first().click();

let answered = 0;
let lastId = '';
const started = Date.now();
while (Date.now() - started < 150000) {
  const result = await page.evaluate(() => window.__kidQuestResult || null);
  if (result) {
    console.log('RESULT', result, 'answered', answered, 'after', Math.round((Date.now() - started) / 1000), 's');
    break;
  }
  const quiz = await page.evaluate(() => window.__kidQuestQuiz || null);
  if (quiz && quiz.state === 'open' && quiz.id !== lastId) {
    lastId = quiz.id;
    const hit = page.locator('.quiz-hit').nth(quiz.answer);
    if (await hit.count()) {
      await hit.click().catch(() => {});
      answered++;
      console.log('answered', quiz.id, 'correct index', quiz.answer);
    }
  }
  await page.waitForTimeout(700);
}
const final = await page.evaluate(() => window.__kidQuestResult || null);
if (!final) console.log('NO RESULT in 150s, answered', answered);
console.log('ERRORS', errs.length ? errs.slice(0, 5).join('\n') : 'none');
await browser.close();

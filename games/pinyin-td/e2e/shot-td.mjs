import { chromium } from '@playwright/test';
const url = process.argv[2] || 'http://127.0.0.1:3010/';
const wait = Number(process.argv[3] || 60000);
const out = process.argv[4] || 'e2e/screenshots/repro/td-state.png';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
await page.goto(url, { waitUntil: 'networkidle' });
await page.evaluate(() => {
  localStorage.clear();
  localStorage.setItem('kidquest.save.v1', JSON.stringify({ stars: {}, settings: { level: 'middle', voiceOn: false, gestureOn: false, gestureGain: 1.5, dailyMinutes: 20, parentPin: '' }, wrongBook: [] }));
});
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(1200);
await page.locator('[data-action="play"][data-game="pinyin"]').first().click();
// 自动答题
const t0 = Date.now();
while (Date.now() - t0 < wait) {
  const quiz = await page.evaluate(() => window.__kidQuestQuiz || null);
  if (quiz && quiz.state === 'open') {
    const hit = page.locator('.quiz-hit').nth(quiz.answer);
    if (await hit.count()) await hit.click().catch(() => {});
  }
  await page.waitForTimeout(800);
}
await page.screenshot({ path: out });
console.log('result', await page.evaluate(() => window.__kidQuestResult || null));
await browser.close();

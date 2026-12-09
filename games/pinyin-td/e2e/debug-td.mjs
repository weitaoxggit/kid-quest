import { chromium } from '@playwright/test';
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--disable-background-timer-throttling','--disable-renderer-backgrounding'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
await page.goto('http://127.0.0.1:3010/', { waitUntil: 'networkidle' });
await page.evaluate(() => {
  localStorage.clear();
  localStorage.setItem('kidquest.save.v1', JSON.stringify({ stars: {}, settings: { level: 'middle', voiceOn: false, gestureOn: false, gestureGain: 1.5, dailyMinutes: 20, parentPin: '' }, wrongBook: [] }));
});
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(1200);
await page.locator('[data-action="play"][data-game="pinyin"]').first().click();
const t0 = Date.now();
while (Date.now() - t0 < 60000) {
  const quiz = await page.evaluate(() => window.__kidQuestQuiz || null);
  if (quiz && quiz.state === 'open') {
    const hit = page.locator('.quiz-hit').nth(quiz.answer);
    if (await hit.count()) await hit.click().catch(() => {});
  }
  await page.waitForTimeout(900);
  if ((Date.now() - t0) % 10000 < 1000) {
    const d = await page.evaluate(() => ({ d: window.__kidQuestDebug, p: window.__lastProj }));
    console.log(Math.round((Date.now()-t0)/1000)+'s', JSON.stringify(d));
  }
}
console.log('FINAL', JSON.stringify(await page.evaluate(() => window.__kidQuestDebug || null)));
await page.screenshot({ path: 'e2e/screenshots/repro/debug-60s.png' });
await browser.close();

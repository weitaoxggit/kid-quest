import { chromium } from '@playwright/test';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
await page.goto('http://127.0.0.1:3010/', { waitUntil: 'networkidle' });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(1500);
for (let i = 0; i < 3; i++) { const b = page.locator('.coach-next'); if (await b.count()) await b.click().catch(() => {}); await page.waitForTimeout(300); }

// 连击
const combo = await page.evaluate(async () => {
  const m = await import('/src/app/effects.ts');
  m.bumpCombo(); m.bumpCombo(); m.bumpCombo();
  const pill = document.querySelector('.combo-pill');
  return { text: pill?.textContent, show: pill?.classList.contains('is-show'), stars: document.querySelectorAll('.burst-star').length };
});
console.log('COMBO', JSON.stringify(combo));

// 开口计数（直接记 2 次，再看家长页）
await page.evaluate(async () => {
  const m = await import('/src/games/kit/save.ts');
  m.addSpeak(1); m.addSpeak(1);
});
await page.locator('[data-action="parent"]').first().click();
await page.waitForTimeout(600);
const rows = await page.locator('.setting-row').allTextContents();
console.log('家长页开口行', rows.find((r) => r.includes('开口练习')));
await page.screenshot({ path: 'e2e/screenshots/repro/v5-parent.png' });
await page.locator('[data-close]').first().click();
await page.waitForTimeout(400);
const stat = await page.locator('.stat-row').textContent();
console.log('大厅统计', stat?.replace(/\s+/g, ' ').trim());
await page.screenshot({ path: 'e2e/screenshots/repro/v5-home.png' });
console.log('ERRORS', errs.length ? errs.join('\n') : 'none');
await browser.close();

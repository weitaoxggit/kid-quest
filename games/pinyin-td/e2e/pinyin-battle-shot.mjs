/** 首关实景截图：自动种植物、禁用随堂小测并等待僵尸出现 */
import { chromium } from '@playwright/test';

const url = process.argv[2] || 'http://localhost:3011/';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));

await page.goto(url, { waitUntil: 'networkidle' });
await page.waitForTimeout(1200);
await page.locator('[data-action="play"][data-game="pinyin"]').first().click();
await page.waitForSelector('#game-container.is-active canvas', { timeout: 30000 });
await page.waitForTimeout(5000);

const info = await page.evaluate(() => {
  const s = window.__kidQuestGame.scene.getScene('GameScene');
  if (!s) return 'no-scene';
  s.economySystem.addSun(800);
  const plan = [
    ['sunflower', 2, 0],
    ['peashooter', 2, 1],
    ['peashooter', 1, 1],
    ['peashooter', 3, 1],
    ['wallnut', 2, 3],
    ['snow_pea', 0, 1],
  ];
  for (const [id, row, col] of plan) {
    s.selectPlant(id, 0);
    s.onGridCellClick(row, col);
  }
  // 截图用：关掉随堂小测，避免遮住战斗画面
  s.quizLoop?.remove?.();
  s.showQuiz = () => {};
  return { wave: !!s.waveSystem, level: s.levelData?.id };
});

// 循环答掉随堂小测，让波次继续推进
let answered = 0;
for (let i = 0; i < 40; i++) {
  const r = await page.evaluate(() => {
    const s2 = window.__kidQuestGame.scene.getScene('GameScene');
    const q = s2.children.list.find((o) => o.question && typeof o.choose === 'function');
    if (!q) return 'none';
    q.choose(q.question.answer);
    return 'ok';
  });
  if (r === 'ok') answered++;
  await page.waitForTimeout(1500);
}
await page.waitForTimeout(3000);
const zcount = await page.evaluate(() => {
  const s = window.__kidQuestGame.scene.getScene('GameScene');
  return s.zombieLayer?.getChildren?.().length ?? -1;
});
await page.screenshot({ path: 'e2e/screenshots/32-pinyin-battle.png' });

console.log(JSON.stringify({ info, answered, zcount, errors: errors.slice(0, 6) }, null, 2));
await browser.close();

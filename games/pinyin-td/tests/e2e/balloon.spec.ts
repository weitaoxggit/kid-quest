import { expect, test } from '@playwright/test';

test('地图进入热气球，切换试听版本并使用选中音频', async ({ page }) => {
  await page.goto('/?e2e');
  await page.waitForFunction(() => (window as any).__v5?.sceneName() === 'map');
  await expect(page.locator('.v5-boot')).toHaveCount(0);
  const { x, y } = await page.evaluate(() => (window as any).__v5.designToScreen(960, 167));
  await page.mouse.click(x, y);
  const game = page.frameLocator('iframe.balloon-lesson');
  await game.locator('#openStudio').click();
  const input = game.locator('#syllable');
  const start = game.locator('#startPractice');
  const choices = game.locator('#versions');
  await input.fill('ma');
  await game.locator('#tones').getByText('mà', { exact: true }).click();
  await expect(game.locator('#activeTarget')).toHaveText('mà');
  for (const [label, dir] of [['合成女声', 'female'], ['合成男声', 'male'], ['本地 AI', 'ai']]) {
    await choices.getByRole('button', { name: label }).click();
    await expect(start).toBeDisabled();
    const audio = page.waitForResponse(r => r.url().endsWith('/balloon/' + dir + '/ma4.mp3') && r.ok());
    await game.locator('#preview').click();
    await audio;
    await expect(start).toBeEnabled();
  }
  await input.fill('ma3');
  await expect(start).toBeDisabled();
  await expect(choices.getByRole('button', { name: '合成女声' })).toBeDisabled();
  await game.locator('#preview').click();
  await expect(start).toBeEnabled();
  await start.click();
  await expect(game.locator('#reading')).toHaveAttribute('aria-label', '听 mǎ 的读音');
  await expect(game.locator('#bankLabel')).toHaveText('本地 AI');
  await expect(game.locator('#listen')).toBeEnabled({ timeout: 10000 });
  await game.locator('#home').click();
  await expect(page.locator('iframe.balloon-lesson')).toHaveCount(0);
});

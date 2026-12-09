/**
 * 复现脚本：真实点进去玩，记录音频请求、答题状态、报错。
 * 用法：node e2e/repro.mjs
 */
import { chromium } from '@playwright/test';
import fs from 'node:fs';

const url = process.argv[2] || 'http://127.0.0.1:3010/';
const out = 'e2e/screenshots/repro';
fs.mkdirSync(out, { recursive: true });

const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--autoplay-policy=no-user-gesture-required'],
});
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const audio = [];
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message + '\n' + (e.stack || '')));
page.on('console', (m) => {
  if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type() + ': ' + m.text());
});
page.on('response', async (r) => {
  if (r.url().includes('/audio/')) {
    audio.push(`${r.status()} ${r.headers()['content-type'] || '?'} ${r.url().split('/audio/')[1]}`);
  }
});

await page.goto(url, { waitUntil: 'networkidle' });
await page.evaluate(() => {
  localStorage.clear();
  localStorage.setItem(
    'kidquest.save.v1',
    JSON.stringify({
      stars: {},
      settings: {
        level: 'middle',
        voiceOn: true,
        gestureOn: false,
        gestureGain: 1.5,
        dailyMinutes: 20,
        parentPin: '',
      },
      wrongBook: [],
    })
  );
});
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(2500);

// 触发一条语音（大厅欢迎卡）
await page.locator('[data-action="voice"]').first().click().catch(() => {});
await page.waitForTimeout(1200);
const playing = await page.evaluate(() => {
  const a = [...document.querySelectorAll('audio')];
  return a.map((x) => ({ src: x.src.split('/audio/')[1], paused: x.paused, t: x.currentTime, err: x.error?.code }));
});
console.log('AUDIO ELEMENTS:', JSON.stringify(playing));

await page.screenshot({ path: `${out}/01-home.png` });

// 进入拼音保卫战
await page.locator('[data-action="play"][data-game="pinyin"]').first().click();
console.log('clicked pinyin, waiting for scene...');
for (let i = 0; i < 20; i++) {
  await page.waitForTimeout(1000);
  const st = await page.evaluate(() => ({
    quiz: window.__kidQuestQuiz || null,
    scene: window.__kidQuestSceneKey || null,
    canvas: !!document.querySelector('#game-container canvas'),
    bodyClass: document.body.className,
  }));
  console.log(`t=${i + 1}s`, JSON.stringify(st));
  if (i === 9) await page.screenshot({ path: `${out}/02-td-10s.png` });
  if (st.quiz && st.quiz.state === 'open') break;
}
await page.screenshot({ path: `${out}/03-td-quiz.png` });

const quiz = await page.evaluate(() => window.__kidQuestQuiz || null);
console.log('QUIZ:', JSON.stringify(quiz));
const ui = await page.evaluate(() => window.__kidQuestQuizUI || null);
console.log('QUIZ UI:', JSON.stringify(ui));

// 用键盘答题（QuizOverlay 绑定 ONE/TWO/THREE）
if (quiz) {
  await page.keyboard.press(String(quiz.answer + 1));
  await page.waitForTimeout(2500);
  const after = await page.evaluate(() => window.__kidQuestQuiz || null);
  console.log('AFTER KEY:', JSON.stringify(after));
  await page.screenshot({ path: `${out}/04-after-key.png` });
}

// 再用鼠标点第一个选项（验证 canvas 点击路径）
await page.waitForTimeout(1500);
const q2 = await page.evaluate(() => window.__kidQuestQuiz || null);
if (q2 && q2.state === 'open') {
  const rect = await page.evaluate(() => {
    const c = document.querySelector('#game-container canvas');
    const r = c.getBoundingClientRect();
    const ui = window.__kidQuestQuizUI;
    const opt = ui.options[0];
    // 世界坐标 → 屏幕：相机 scroll 会影响，用 UI 记录值推算
    return {
      left: r.left,
      top: r.top,
      w: r.width,
      h: r.height,
      ox: opt.x,
      oy: opt.y,
      scrollX: ui.scrollX,
      cardX: ui.cardX,
      cardY: ui.cardY,
    };
  });
  console.log('CANVAS RECT:', JSON.stringify(rect));
  const scaleX = rect.w / 800;
  const scaleY = rect.h / 600;
  const screenX = rect.left + (rect.cardX + rect.ox) * scaleX;
  const screenY = rect.top + (rect.cardY + rect.oy) * scaleY;
  console.log('click at', screenX, screenY);
  await page.mouse.click(screenX, screenY);
  await page.waitForTimeout(2500);
  const after2 = await page.evaluate(() => window.__kidQuestQuiz || null);
  console.log('AFTER MOUSE:', JSON.stringify(after2));
  await page.screenshot({ path: `${out}/05-after-mouse.png` });
}

console.log('--- AUDIO REQUESTS ---');
console.log(audio.length ? audio.join('\n') : 'NONE');
console.log('--- ERRORS ---');
console.log(errors.length ? errors.slice(0, 30).join('\n') : 'none');

await browser.close();

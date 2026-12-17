// Run after build:desktop. Offline Edge real pointer/audio test against a temporary loopback preview of dist.
import { chromium } from '@playwright/test';
import { strict as assert } from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';

import { preview } from 'vite';
const out = process.argv[2];
if (out) fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ viewport: {width: 1280, height: 720} });
const issues = [];
const tracks = new Set();
page.on('pageerror', e => issues.push(e.message));
page.on('console', m => { if (m.type() === 'error') issues.push(m.text()); });
// AudioWorklet 加载发生在独立线程里，需要可访问的本地 URL。
const server = await preview({ configFile: false, preview: { host: '127.0.0.1', port: 0, open: false } });
page.on('response', r => {
  const url = new URL(r.url());
  if (!r.ok() && r.status() !== 304) issues.push(r.status() + ' ' + url.pathname);
  if (url.pathname.startsWith('/audio/music/')) tracks.add(path.basename(url.pathname, '.mp3'));
});
await page.addInitScript(() => {
  const play = HTMLMediaElement.prototype.play;
  const pause = HTMLMediaElement.prototype.pause;
  window.historyAudio = [];
  const mark = (el, type) => window.historyAudio.push({
    name: el.src.split('/').pop(), type, time: Math.round(el.currentTime * 1000)
  });
  HTMLMediaElement.prototype.play = function () {
    mark(this, 'start');
    this.addEventListener('ended', () => mark(this, 'end'), {once: true});
    return play.call(this);
  };
  HTMLMediaElement.prototype.pause = function () {
    if (!this.ended) mark(this, 'cut');
    return pause.call(this);
  };
});
const shot = async name => {
  if (out) await page.screenshot({path: path.join(out, name + '.jpg'), quality: 89});
};
const pos = ({x,y}) => page.evaluate(([x,y]) => window.__v5.designToScreen(x,y), [x,y]);
async function click(x,y) {
  const p = await pos({x,y});
  await page.mouse.click(p.x,p.y);
}
async function scene(id) {
  await page.waitForFunction(n => window.__v5?.sceneName() === n, id);
  await page.waitForTimeout(810);
  await shot(id);
}
const back = async () => { await page.keyboard.press('Escape'); await scene('map'); };
async function drag(from, to) {
  const a = await pos(from), b = await pos(to);
  await page.mouse.move(a.x,a.y);
  await page.mouse.down();
  await page.waitForTimeout(80);
  await page.mouse.move(b.x,b.y,{steps:12});
  await page.waitForTimeout(130);
  await page.mouse.up();
}
const clear = () => page.evaluate(() => window.historyAudio.splice(0));
async function checkAudio(label, prefixes) {
  const events = await clear();
  const ended = events.filter(e => e.type === 'end').map(e => e.name);
  console.log(label, ended.join(' '));
  assert.deepEqual(events.filter(e => e.type === 'cut'), []);
  for (const prefix of prefixes) assert(ended.some(n => n.startsWith(prefix)), prefix);
}
try {
  await page.goto(server.resolvedUrls.local[0] + '?e2e', {waitUntil:'networkidle'});
  await scene('map');
  assert.match(await page.title(), /5\.2/);
  assert.equal(await page.locator('canvas').count(), 1);
  await click(940,990);
  await page.waitForTimeout(900);
  await click(535,682);
  await scene('feed_gulu');
  await clear();
  await page.waitForFunction(() => window.historyAudio.some(e => e.name.startsWith('v5_py_rhyme_') && e.type === 'end'));
  await checkAudio('First rhyme', ['v5_py_rhyme_']);
  const feed = await page.evaluate(() => window.__v5.getFeedState());
  await drag(feed.slots.find(s => s.isTarget),feed.mouth);
  await page.waitForFunction(() => {
    const f = window.__v5.getFeedState();
    return f.round === 1 && !f.locked;
  });
  await checkAudio('Feed', ['yum_', 'py_']);
  await back();
  await clear();
  await click(678,468);
  await scene('train');
  await page.waitForFunction(() => window.historyAudio.some(e => e.name.startsWith('py_') && e.type === 'end'));
  await clear();
  const train = () => page.evaluate(() => window.__v5.getTrainState());
  const first = await train();
  const correct = st => st.slots.find(s => s.isTarget);
  await drag(correct(first), first.hitch);
  await page.waitForFunction(() => { const s=window.__v5.getTrainState();return s.round===1 && !s.locked; });
  await checkAudio('Blend', ['py_init_', 'py_' + first.syllable.replace('ü','v')]);
  await page.waitForTimeout(2450);
  const second = await train();
  assert.deepEqual(second.hitch, first.hitch);
  await shot('train-2');
  await drag(correct(second), {x:first.hitch.x+900,y:first.hitch.y});
  await page.waitForTimeout(650);
  assert.equal((await train()).round,1);
  assert.equal((await train()).locked,false);
  await drag(correct(second),first.hitch);
  await page.waitForFunction(() => {const s=window.__v5.getTrainState();return s.round===2 && !s.locked;});
  console.log('Both rounds use visible target',second.hitch);
  await back();
  await clear();
  await click(1418,642);
  await scene('count');
  await page.waitForFunction(() => window.historyAudio.some(e => e.name.startsWith('v5_count_ask_') && e.type==='end'));
  await checkAudio('Count intro', ['v5_count_intro', 'v5_count_ask_']);
  const c = await page.evaluate(() => window.__v5.getCountState());
  for (const item of c.treeFruits.slice(0,c.target)) await drag(item,c.basketPos);
  await page.waitForFunction(() => window.__v5.getCountState().round === 2);
  await checkAudio('Count sequence', [...Array.from({length:c.target},(_,i)=>'num_'+(i+1)), 'count_']);
  await back();
  await click(968,486);
  await scene('slide');
  await page.evaluate(async () => {
    const ctx = new AudioContext();
    await ctx.resume();
    const dest = ctx.createMediaStreamDestination();
    navigator.mediaDevices.getUserMedia = async () => dest.stream;
    window.emitTone = tone => {
      const osc = ctx.createOscillator();
      const start = ctx.currentTime + 0.05;
      const ramps = {1:[240,240,240],2:[150,200,270],3:[250,150,260],4:[285,215,150]};
      ramps[tone].forEach((f,i) => osc.frequency.linearRampToValueAtTime(f,start+0.26*i));
      osc.connect(dest); osc.start(start); osc.stop(start+0.53);
    };
  });
  assert(await page.evaluate(() => window.__v5.toggleVoice()));
  const target = await page.evaluate(() => window.__v5.getSlideState().tone);
  const waitClip = name => page.waitForFunction(prefix => window.historyAudio.some(e =>
    e.type === 'end' && e.name.startsWith(prefix)), name);
  await waitClip('v5_mic_on');
  await page.waitForTimeout(480);
  await clear();
  await page.evaluate(t => window.emitTone(t), target);
  await waitClip('toneGood_');
  await checkAudio('Synthetic pitch, matching contour', ['toneGood_']);
  await page.waitForTimeout(480);
  await page.evaluate(t => window.emitTone(t), target === 1 ? 2 : 1);
  await waitClip('py_');
  await checkAudio('Synthetic pitch, correction', [['', 'toneFlat', 'toneUp', 'toneDip', 'toneDown'][target], 'py_']);
  assert.equal(await page.evaluate(() => window.__v5.getSlideState().round), 0);
  await page.evaluate(() => window.__v5.toggleVoice());
  await back();
  for (const [x,y,id] of [[1132,652,'hanzi'],[1388,408,'shape'],[1612,130,'book']]) {
    await click(x,y); await scene(id); await back();
  }
  assert.equal(tracks.size,8);
  console.log('Themes', [...tracks].join(', '));
  // Inject elapsed minutes only. The normal ticker decides when to show the dialog.
  await page.evaluate(() => window.__v5.advancePlayTime(15 * 60000));
  const dialog = page.locator('dialog');
  await dialog.waitFor({state:'visible'});
  await page.waitForTimeout(500);
  await shot('rest');
  await waitClip('rest_');
  await dialog.locator('button').click();
  await dialog.waitFor({state:'hidden'});
  await click(535,682);
  await scene('feed_gulu');
  assert.deepEqual(issues,[]);
  console.log('Rest and resume OK. No page errors or missing files.');
} finally {
  if (issues.length) console.error(issues);
  await browser.close();
  server.httpServer.close();
}

import { toneStroke, strokeStep, onStart } from './handwriting.ts';
import * as Sense from '../input/Reading.ts';
import { marked } from './pinyin.ts';
import { setupStudio } from './studio.js';
import { preferredVoice, pinyinSource } from '../audio/PinyinVoice.ts';
import { courses, lessonVoice } from './courses.ts';
import m01 from './m01.json';
import catalog from './catalog.json';

const soundBank = {};
for (const [bank, keys] of Object.entries({ ...catalog, m01: Object.keys(m01) })) {
  for (const key of keys) {
    soundBank[bank === 'original' ? key : bank + '/' + key] = './' + pinyinSource(bank, key);
  }
}
const guideAudio = (name) => './balloon/guide/' + name + '.mp3';
for (let t = 1; t <= 4; t++) {
  soundBank['hint' + t] = guideAudio('v5_slide_t' + t);
  soundBank['tip' + t] = guideAudio(['', 'toneFlat', 'toneUp', 'toneDip', 'toneDown'][t] + '_0');
}
for (const { stops } of courses) {
  for (const { word } of stops) if (word) soundBank[word] = guideAudio(word);
}
for (const name of ['fly', 'pen', 'win']) soundBank[name] = guideAudio(name);
const processor = './audio/read-aloud.js';

const $ = (id) => document.getElementById(id);
// 量的是相对音高变化，单位为半音。只用老师的录音校准竖轴，不把孩子的升降幅度拉伸成标准答案。
const limits = (v, a, b) => Math.max(a, Math.min(b, v));
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] || 0;

const targets = new Map();
function pitchTrack(frames) {
  const s = [];
  for (const frame of frames) {
    for (const sub of [frame.subarray(0, 320), frame.subarray(320, 640)]) {
      let e = 0;
      for (const z of sub) e += z * z;
      if (e / sub.length < 0.00006) continue;
      const f = Sense.pitchHz(sub);
      if (!f || f < 89 || f > 590) continue;
      let note = 12 * Math.log2(f / 220);
      if (s.length > 1) {
        const d = note - median(s.slice(-3));
        if (Math.abs(d) > 8.7) note -= Math.round(d / 12) * 12;
        if (Math.abs(note - s[s.length - 1]) > 6.2) continue;
      }
      s.push(note);
    }
  }
  // 20 ms 一点，用三点中值抑制瞬时跳动。
  const a = s.map((_, i) => median(s.slice(Math.max(i - 1, 0), i + 2)));
  const base = median(a.slice(0, 3));
  return a.map((x) => x - base);
}
async function teacher(id) {
  if (targets.has(id)) return targets.get(id);
  // 这位男声的低音可低于 90 Hz。预先从原 WAV 提取轮廓，保留儿童跟读的独立检测范围。
  if (id.startsWith('m01/')) {
    const [first, last, points] = m01[id.slice(4)];
    const ref = { first, last, points, n: points.length, tone: Number(id.slice(-1)) };
    targets.set(id, ref);
    return ref;
  }
  const ctx = new OfflineAudioContext(1, 1, 16000);
  const response = await fetch(soundBank[id]);
  if (!response.ok) throw Error('找不到示范录音');
  const arr = (await ctx.decodeAudioData(await response.arrayBuffer())).getChannelData(0);
  if (id.startsWith('local/') && arr.length > 48000) throw Error('请使用三秒内的单音节录音');
  const buf = new Sense.ReadingBuffer();
  let frames = null,
    first = 0,
    last = 0;
  for (let i = 0; i < arr.length + 6400; i += 640) {
    const frame = new Float32Array(640);
    frame.set(arr.subarray(i, i + 640));
    frames = buf.push(frame);
    if (frames) {
      last = (i - 7 * 640) / 16000;
      first = last - frames.length * 0.04;
      break;
    }
  }
  const points = pitchTrack(frames || []);
  const r = { points, n: points.length, first, last, tone: Sense.readingTone(frames || []) };
  if (r.n < 5) throw Error('缺少示范音高');
  targets.set(id, r);
  return r;
}
function traceFrame(p, frame) {
  let e = 0;
  for (const v of frame) e += v * v;
  if (e / frame.length < 0.014 * 0.014) return;
  p.push(frame);
}
function prepareScale(ref) {
  if (writing) return;
  const small = phone.matches,
    a = ref.points;
  const smooth = a.map((x, i) => (2 * x + (a[i - 1] ?? x) + (a[i + 1] ?? x)) / 4);
  const lo = Math.min(0, ...smooth),
    hi = Math.max(0, ...smooth),
    turn = smooth.indexOf(lo);
  const left = small ? 160 : 190,
    right = small ? 850 : 846;
  // 绿线与范读共用同一纵轴，给拼音牌和草地上的操作盘留出空间。
  let base = 295, scale = 11;
  if (track === 2) {
    base = 361;
    scale = 108 / Math.max(3, hi);
  }
  if (track === 3) {
    scale = 115 / Math.max(4.5, hi - lo);
    base = Math.max(260, 365 + lo * scale);
    scale = Math.min(scale, (365 - base) / Math.max(.01, -lo));
  }
  if (track === 4) {
    base = 262;
    scale = 109 / Math.max(2.6, -lo);
  }
  ref.view = { left, right, base, scale };
  // 仅对老师的示范线消除小抖动，跟读线始终来自麦克风。
  const contour = smooth.slice();
  if (track === 1) contour.fill(0);
  else {
    contour[0] = 0;
    for (let i = 1; i < a.length; i++) {
      const rise = track === 2 || (track === 3 && i > turn);
      contour[i] = rise ? Math.max(contour[i - 1], smooth[i]) : Math.min(contour[i - 1], smooth[i]);
    }
  }
  const clean = contour.map((v, i) =>
    i === 0 || i === a.length - 1 ? v : (contour[i - 1] + v * 2 + contour[i + 1]) / 4
  );
  const points = clean.map((v, i) => mapPitch(ref, v, i / (clean.length - 1)));
  $('path').setAttribute('d', curve(points));
  $('light').setAttribute('d', curve(points));
  position('goal', points[points.length - 1]);
  progress(0, false);
}
function curve(points) {
  const f = (v) => v.toFixed(2),
    xy = (p) => f(p.x) + ' ' + f(p.y);
  let d = 'M' + xy(points[0]);
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 2] || points[0],
      b = points[i - 1],
      c = points[i],
      e = points[i + 1] || c;
    d +=
      ' C' +
      f(b.x + (c.x - a.x) / 6) +
      ' ' +
      f(b.y + (c.y - a.y) / 6) +
      ' ' +
      f(c.x - (e.x - b.x) / 6) +
      ' ' +
      f(c.y - (e.y - b.y) / 6) +
      ' ' +
      xy(c);
  }
  return d;
}
function mapPitch(ref, shift, t) {
  const { left, right, base, scale } = ref.view;
  const x = left + (right - left) * t;
  const y = limits(base - shift * scale, 235, 385);
  return { x, y };
}
function hideTrace() {
  $('live').setAttribute('visibility', 'hidden');
  $('actual').removeAttribute('d');
}
function showTrace(levels, ref, final = false) {
  if (levels.length < 2) return;
  const n = levels.length;
  // 说话时按示范时长预估进度；读完后按本人的实际时长对齐两端。
  const total = final ? n - 1 : Math.max(ref.n - 1, (n - 1) / 0.96);
  const points = levels.map((shift, i) => mapPitch(ref, shift, i / total));
  const p = points[points.length - 1];
  $('actual').setAttribute('d', curve(points));
  for (const id of ['cursor', 'halo']) {
    $(id).setAttribute('cx', p.x);
    $(id).setAttribute('cy', p.y);
  }
  $('live').setAttribute('visibility', 'visible');
}
function gapFromTeacher(levels, ref) {
  if (levels.length < 5) return Infinity;
  // 在相同的相对时刻比较，既不比较绝对 Hz，也不靠音量加分。
  const sample = (xs, u) => {
    const i = u * (xs.length - 1),
      j = Math.floor(i);
    return xs[j] + (xs[Math.ceil(i)] - xs[j]) * (i - j);
  };
  let err = 0;
  for (let i = 0; i < 19; i++) err += Math.abs(sample(levels, i / 18) - sample(ref.points, i / 18));
  return err / 19;
}
function symbol(key, tone) {
  // 手写体单层 a 和带调 i，避免系统字体缺字或切换成印刷体 a。
  const g = $('letters'),
    a = key.endsWith('a'),
    v = key === 'v',
    multi = key.length > 1;
  if (!['a', 'o', 'e', 'i', 'u', 'v', 'ma', 'ba', 'tu'].includes(key)) {
    g.replaceChildren();
    const text = $('pinyin');
    text.setAttribute('visibility', 'visible');
    text.setAttribute('font-size', '192');
    const size = Math.min(192, (192 * 478) / Math.max(1, text.getComputedTextLength()));
    text.setAttribute('font-size', size);
    text.setAttribute('y', 139 + size * 0.34);
    return;
  }
  $('pinyin').setAttribute('visibility', 'hidden');
  const letters = {
    a: 'M66 107 V238 M65 172 A66 66 0 1 1 -67 172 A66 66 0 1 1 65 172',
    o: 'M67 172 A67 67 0 1 1 -67 172 A67 67 0 1 1 67 172',
    e: 'M-63 170 H62 C59 81 -64 80 -64 172 C-64 240 12 256 53 222',
    i: 'M0 106V238',
    u: 'M-63 106V182 C-63 264 59 248 59 178 M59 106V237',
    b: 'M-65 38V238 M-64 172 A65 65 0 1 1 66 172 A65 65 0 1 1 -64 172',
    m: 'M-88 238V106 M-88 146 C-88 93 0 84 0 155 V238 M0 146 C0 93 88 84 88 155 V238',
    t: 'M-4 47V198 Q-4 243 40 235 M-47 107H41',
  };
  const marks = ['M-43 39H43', 'M-33 59L33 20', 'M-41 21L0 58L41 21', 'M-33 20L33 59'];
  const body = multi ? (a ? 'a' : 'u') : v ? 'u' : key;
  const x = multi ? (key === 'ma' ? 120 : key === 'ba' ? 101 : 85) : 0;
  const pos = 260 + x;
  let s = '<path d="' + letters[body] + '" transform="translate(' + pos + ' ' + (v ? 37 : 0) + ')"/>';
  if (multi) s += '<path d="' + letters[key[0]] + '" transform="translate(' + (260 - x) + ' 0)"/>';
  if (v) s += '<path d="M-34 90h.01 M34 90h.01" transform="translate(260 0)"/>';
  s += '<path d="' + marks[tone - 1] + '" stroke-width="29" transform="translate(' + pos + ' 0)"/>';
  g.innerHTML = s;
  g.setAttribute('transform', v ? 'translate(31 4) scale(.88)' : multi ? 'translate(24 13) scale(.91)' : '');
}

const brief = ['一声，高高平平', '二声，往上扬', '三声，先降再升', '四声，从高落下'];
const tips = ['高高平平，跟我读', '从中间往上扬', '先放低，再抬起来', '从高处落下来'];
const pictureUrl = (key) => './assets/v5/fluent/' + key + '.png';
const phone = matchMedia('(max-aspect-ratio:1/1)');
const less = matchMedia('(prefers-reduced-motion:reduce)');
let custom = null;
let muted = new URLSearchParams(location.search).has('quiet');
const frame = window.frameElement;
$('home').hidden = $('back').hidden = !frame && location.protocol === 'file:';
$('home').onclick = () => { stop(); location.href = './index.html'; };
if (frame) {
  document.body.classList.add('embedded');
  const goHome = () => {
    stop();
    frame.dispatchEvent(new Event('back-map'));
  };
  $('home').onclick = goHome;
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !document.querySelector('dialog[open]')) {
      event.preventDefault();
      goHome();
    }
  });
}
$('back').onclick = () => $('home').click();
function setMuted(value) {
  muted = value;
  if (player) player.muted = value;
  const tip = muted ? '开启本关声音' : '关闭本关声音';
  $('toggleSound').classList.toggle('muted', muted);
  $('toggleSound').setAttribute('aria-label', tip);
  $('toggleSound').title = tip;
}
$('toggleSound').onclick = () => setMuted(!muted);
let course = courses[0],
  bank = lessonVoice(course, preferredVoice()),
  index = 0,
  track,
  reading,
  voiceId,
  heard = false,
  earned = false,
  phase = 'idle',
  rev = 0;
let player = null,
  raf = 0,
  activeMic = null,
  ctx;
// 描写声调和跟读共用选音与进度。书写笔迹只在当前画面显示。
let writing = new URLSearchParams(location.search).get('mode') === 'write';
let pen = null;
let drag = null;
let handTimer, handAnimation;
const practice = [];
const route = $('route');
function paintMode() {
  $('game').classList.toggle('writing', writing);
  $('write').setAttribute('aria-pressed', String(writing));
  $('writeLabel').textContent = writing ? '收笔' : '我来写';
  $('write').setAttribute('aria-label', $('writeLabel').textContent);
}
function clearInk() {
  const id = pen?.id;
  pen = null;
  if (id !== undefined && route.hasPointerCapture(id)) route.releasePointerCapture(id);
  $('ink').removeAttribute('d');
  $('penStart').removeAttribute('visibility');
}
function writingRoute() {
  const points = toneStroke(track, phone.matches);
  const d = points.map(({x,y},i) => (i ? 'L' : 'M') + x + ' ' + y).join(' ');
  for (const el of [$('path'), $('light')]) el.setAttribute('d', d);
  const {x,y} = points[0];
  const ratio = route.clientHeight / route.clientWidth / 0.56;
  const scale = Math.min(1.75, Math.max(1, 650 / route.clientWidth));
  $('penStart').setAttribute('transform', 'translate(' + x + ' ' + y + ') scale(' + scale + ' ' + scale/ratio + ')');
  position('goal', points[points.length-1]);
  progress(0, false);
}
function penPoint(e) {
  const box = route.getBoundingClientRect();
  return { x: (e.clientX - box.left)*1000/box.width, y: (e.clientY - box.top)*560/box.height };
}
// 拖球只需要带着豆豆向前飞，轨迹自动吸附。选择画笔后才检查笔画。
function hideHand() {
  clearTimeout(handTimer);
  handAnimation?.cancel();
  $('hintHand').hidden = true;
}
function hintLater() {
  hideHand();
  if (earned || less.matches || $('lesson').hidden) return;
  handTimer = setTimeout(() => {
    if (!['idle', 'ready'].includes(phase) || document.hidden || document.querySelector('dialog[open]')) return;
    const hand = $('hintHand');
    hand.hidden = false;
    const frames = Array.from({ length: 31 }, (_, i) => {
      const p = at(i / 30);
      return { left: p.x / 10 + '%', top: p.y / 5.6 + '%', opacity: Math.min(i, 30 - i, 3) / 3 };
    });
    handAnimation = hand.animate(frames, { duration: 2100, easing: 'ease-in-out' });
    handAnimation.onfinish = () => { hand.hidden = true; };
  }, 2700);
}
route.addEventListener('pointerdown', (event) => {
  if (writing || !event.isPrimary || event.button !== 0 || !['idle', 'ready', 'demo'].includes(phase)) return;
  const p = penPoint(event);
  const start = at(0);
  if (Math.abs(start.x - p.x) > 108 || p.y < start.y - 171 || p.y > start.y + 88) return;
  event.preventDefault();
  stop();
  sound();
  stage('drag');
  drag = { id: event.pointerId, start: p.x, t: 0 };
  route.setPointerCapture(drag.id);
  $('flight').classList.add('flying');
  $('goal').classList.remove('got');
  progress(0, true);
});
function steer(event) {
  if (drag?.id !== event.pointerId) return;
  const x = penPoint(event).x;
  drag.t = limits((x - drag.start) / (at(1).x - at(0).x), 0, 1);
  progress(drag.t, true);
}
route.addEventListener('pointermove', steer);
function land() {
  drag = null;
  $('flight').classList.remove('flying');
  progress(0, false);
  stage('ready');
}
for (const event of ['pointercancel', 'lostpointercapture']) {
  route.addEventListener(event, (e) => { if (drag?.id === e.pointerId) land(); });
}
route.addEventListener('pointerup', async (event) => {
  if (drag?.id !== event.pointerId) return;
  steer(event);
  const { t } = drag;
  drag = null;
  if (t < .86) {
    land();
    if (t < .04) await demo();
    else message('拖着气球飞到星星');
    return;
  }
  const token = rev;
  stage('feedback');
  progress(1, true);
  $('goal').classList.add('got');
  earned = true;
  updateStars();
  chime(false);
  message(brief[track - 1]);
  await delay(300);
  if (token !== rev) return;
  const ok = await play(voiceId, token);
  if (token !== rev) return;
  heard ||= ok;
  if (bank === 'ai' && !custom && course.stops[index].word) {
    await play(course.stops[index].word, token);
    if (token !== rev) return;
  }
  land();
  $('goal').classList.remove('got');
  message(custom ? '再飞一次，或换个音' : index === 3 ? '四颗星星到齐啦！' : '摘到啦，去下一站！');
});

function retryStroke() {
  clearInk();
  progress(0,false);
  stage('ready');
  message('从圆点沿着虚线写');
}
route.addEventListener('pointerdown', e => {
  if (!writing || pen || !e.isPrimary || e.button !== 0 || !['idle','ready'].includes(phase)) return;
  const points = toneStroke(track,phone.matches);
  const dot = penPoint(e);
  if (!onStart(dot, points[0])) {
    message('从橙色圆点开始写');
    return;
  }
  e.preventDefault();
  sound();
  clearInk();
  stage('drawing');
  pen = { id:e.pointerId, points, t:0, d:'M'+dot.x+' '+dot.y };
  route.setPointerCapture(e.pointerId);
  $('goal').classList.remove('got');
  $('penStart').setAttribute('visibility','hidden');
  $('ink').setAttribute('d',pen.d);
  message(brief[track-1]);
});
function movePen(e) {
  if (pen?.id !== e.pointerId) return;
  const dot = penPoint(e);
  const t = strokeStep(pen.points, pen.t, dot);
  if (t === null) { retryStroke(); return; }
  pen.t = t;
  pen.d += ' L'+dot.x.toFixed(1)+' '+dot.y.toFixed(1);
  $('ink').setAttribute('d',pen.d);
  progress(t,true);
}
route.addEventListener('pointermove',movePen);
route.addEventListener('pointerup',async e => {
  movePen(e);
  if (pen?.id !== e.pointerId) return;
  if (pen.t < 0.91) { retryStroke(); return; }
  const token = rev;
  pen = null;
  stage('feedback');
  progress(1,true);
  earned = true;
  updateStars();
  $('goal').classList.add('got');
  message('写好啦，听一听');
  chime(false);
  await delay(420);
  if (token !== rev) return;
  const ok = await play(voiceId,token);
  if (token !== rev) return;
  heard = heard || ok;
  progress(0,false);
  $('penStart').removeAttribute('visibility');
  $('goal').classList.remove('got');
  stage('ready');
  message(custom ? '再写一次，或换个音' : '写好啦，去下一站');
});
for (const name of ['pointercancel','lostpointercapture']) {
  route.addEventListener(name,e => { if (pen?.id === e.pointerId) retryStroke(); });
}
function switchMode(value) {
  stop();
  writing = value;
  paintMode();
  drawRoute();
  message(writing ? '从圆点写到星星' : brief[track-1]);
  hintLater();
}
$('write').onclick = () => switchMode(!writing);
paintMode();

const stars = Array.from({ length: 4 }, () => {
  const el = document.createElement('span');
  el.append($('goal').firstElementChild.cloneNode());
  $('stars').append(el);
  return el;
});
function message(s) {
  $('guide').textContent = s;
  $('guide').classList.toggle('small', s.length > 8);
}
function stage(next) {
  phase = next;
  if (frame) frame.dataset.busy = String(!['idle', 'ready'].includes(next));
  $('game').classList.toggle('moving', ['drag', 'moving', 'drawing'].includes(next));
  hideHand();
  if (next === 'ready') hintLater();
  const busy = !['idle', 'ready'].includes(next);
  for (const k of ['reading', 'listen', 'go']) $(k).disabled = busy;
  $('write').disabled = busy;
  route.style.cursor = writing ? 'crosshair' : next === 'drag' ? 'grabbing' : 'grab';
  $('mic').disabled = busy && next !== 'record';
  $('listen').classList.toggle('playing', next === 'demo');
  $('mic').classList.toggle('active', next === 'record');
  $('micLabel').textContent = next === 'record' ? '在听啦' : '我来读';
}
function stop() {
  $('goal').classList.remove('got');
  if (drag && route.hasPointerCapture(drag.id)) route.releasePointerCapture(drag.id);
  drag = null;
  $('flight').classList.remove('flying');
  hideHand();
  clearInk();
  hideTrace();
  rev++;
  cancelAnimationFrame(raf);
  if (player) {
    player.pause();
    player.onended?.();
    player = null;
  }
  if (activeMic) activeMic(null);
  stage('idle');
}
function play(src, token, whenPlays) {
  if (token !== rev || !soundBank[src]) return Promise.resolve(false);
  if (muted) return Promise.resolve(true);
  if (player) {
    player.pause();
    player.onended?.();
  }
  const a = new Audio(soundBank[src]);
  player = a;
  a.muted = muted;
  return new Promise((resolve) => {
    let finished = false;
    const done = (ok) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      if (a === player) player = null;
      resolve(ok && token === rev);
    };
    const timer = setTimeout(() => {
      a.pause();
      done(false);
    }, 10000);
    a.onended = () => done(true);
    a.onerror = () => done(false);
    a.onplaying = () => {
      if (token === rev && whenPlays) whenPlays(a);
    };
    a.play().catch(() => done(false));
  });
}
const delay = (ms) => new Promise((r) => setTimeout(r, ms));
function drawRoute() {
  if (writing) { writingRoute(); return; }
  const paths = [
    'M190 295 L846 295',
    'M190 361 Q478 360 846 253',
    'M190 284 C338 300 440 375 544 363 S747 282 846 250',
    'M190 262 Q446 292 846 371',
  ];
  for (const k of ['path', 'light']) $(k).setAttribute('d', paths[track - 1]);
  const point = at(1);
  position('goal', point);
  progress(0, false);
  const id = voiceId;
  if (targets.has(id)) prepareScale(targets.get(id));
  else
    teacher(id)
      .then((ref) => {
        if (voiceId === id && phase === 'idle') prepareScale(ref);
      })
      .catch(() => {});
}
function at(f) {
  let p = $('path');
  return p.getPointAtLength(f * p.getTotalLength());
}
function position(id, p) {
  $(id).style.left = p.x / 10 + '%';
  $(id).style.top = p.y / 5.6 + '%';
}
function progress(t, fly) {
  const line = $('path'),
    n = line.getTotalLength(),
    p = at(t),
    x = phone.matches;
  $('light').style.strokeDasharray = n * t + ' ' + (n + 4);
  $('bead').setAttribute('cx', p.x);
  $('bead').setAttribute('cy', p.y);
  $('bead').setAttribute('visibility', !fly && t > 0 && t < 1 ? 'visible' : 'hidden');
  const natural = x ? 21 : limits((at(0).y - 94) / 9.7, 13, 18.5);
  const width = fly && !x ? Math.min(natural, 9.6 + 18 * Math.abs(.5 - t)) : natural;
  $('flight').style.width = (writing ? (x ? 15 : 11) : width) + '%';
  position('flight', fly ? p : at(0));
}
function fly(duration, move, token) {
  if (less.matches) {
    progress(1, false);
    return Promise.resolve();
  }
  cancelAnimationFrame(raf);
  return new Promise((resolve) => {
    let start = performance.now();
    $('flight').classList.toggle('flying', move);
    const tick = (ts) => {
      if (token !== rev) {
        resolve();
        return;
      }
      const f = Math.max(0, Math.min(1, (ts - start) / duration));
      progress(move ? f * f * (3 - 2 * f) : f, move);
      if (f < 1) raf = requestAnimationFrame(tick);
      else resolve();
    };
    raf = requestAnimationFrame(tick);
  });
}
function updateStars() {
  const count = index + Number(earned);
  $('game').classList.toggle('earned', earned);
  $('goLabel').textContent = custom ? '换个音' : index === 3 ? '收星星' : '下一站';
  stars.forEach((s, i) => {
    s.hidden = !!custom && i > 0;
    s.classList.toggle('lit', i < count);
    s.classList.toggle('current', i === index && !earned);
  });
  $('stars').setAttribute('aria-label', '已收集 ' + count + (custom ? ' 颗星，一共一颗' : ' 颗星，一共四颗'));
}
function loadItem() {
  stop();
  $('lesson').hidden = false;
  $('finish').hidden = true;
  $('game').classList.remove('complete');
  const item = custom ?? course.stops[index];
  const key = custom?.base ?? item.key.slice(0, -1);
  track = custom?.tone ?? Number(item.key.slice(-1));
  reading = marked(key, track);
  voiceId = custom?.id ?? (bank === 'original' ? '' : bank + '/') + item.key;
  practice[index] = { reading, voiceId };
  $('game').dataset.tone = track;
  $('game').classList.toggle('single', !!custom);
  $('courseName').textContent = custom ? custom.label : course.name + (course.name.length <= 2 ? ' 四声' : '');
  $('picture').hidden = !item.picture;
  if (item.picture) $('picture').src = pictureUrl(item.picture);
  heard = false;
  earned = false;
  $('goal').classList.remove('got');
  $('flight').classList.remove('flying');
  $('pinyin').textContent = reading;
  $('reading').setAttribute('aria-label', '听 ' + reading + ' 的读音');
  $('pinyin').setAttribute('font-size', key === 'v' || key.length > 1 ? 209 : 236);
  $('pinyin').setAttribute('y', key === 'v' ? 250 : 238);
  symbol(key, track);
  hideTrace();
  message(writing ? '从圆点写到星星' : brief[track - 1]);
  drawRoute();
  updateStars();
  hintLater();
}
function followVoice(a, ref, token) {
  if (!ref || ref.last <= ref.first) {
    void fly(Math.max(260, a.duration * 1000), false, token);
    return;
  }
  if (less.matches) return;
  cancelAnimationFrame(raf);
  const tick = () => {
    if (token !== rev || a !== player) return;
    const f = limits((a.currentTime - ref.first) / (ref.last - ref.first), 0, 1);
    progress(f, false);
    if (f < 1) raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
}
async function example(token, withHint = true) {
  clearInk();
  hideTrace();
  stage('demo');
  $('goal').classList.remove('got');
  progress(0, false);
  const ref = await teacher(voiceId).catch(() => null);
  if (token !== rev) return false;
  if (ref) prepareScale(ref);
  const show = () => play(voiceId, token, (a) => followVoice(a, ref, token));
  message(brief[track - 1]);
  let ok = await show();
  if (ok && withHint && !muted && token === rev) {
    await delay(180);
    // 家长选择的单音版本只重复本人读音，不插入其他人的提示。
    if (voiceId.startsWith('ai/')) {
      const cue = (!custom && course.stops[index].word) || 'hint' + track;
      ok = await play(cue, token, (el) => { void fly(el.duration * 1000, false, token); });
    }
    if (ok) {
      await delay(185);
      ok = await show();
    }
  }
  if (token !== rev) return false;
  if (!ok) {
    stage('idle');
    message('点喇叭，再听一听');
    return false;
  }
  heard = true;
  stage('ready');
  message(writing ? '从圆点写到星星' : brief[track - 1]);
  return true;
}
async function demo() {
  if ($('listen').disabled) return;
  const token = rev;
  await example(token);
}
function sound() {
  try {
    if (!ctx || ctx.state === 'closed') ctx = new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
  } catch {}
}
function chime(finish) {
  if (!ctx || muted) return;
  const list = finish ? [523.25, 659.26, 783.99, 1046.5] : [659.26, 987.77];
  list.forEach((hz, i) => {
    let t = ctx.currentTime + i * (finish ? 0.155 : 0.105),
      osc = ctx.createOscillator(),
      g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = hz;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.067, t + 0.018);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
    osc.connect(g).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.64);
  });
}
async function collect(token) {
  stage('moving');
  await fly(1250, true, token);
  if (token !== rev) return;
  $('goal').classList.add('got');
  earned = true;
  updateStars();
  chime(false);
  await delay(510);
  if (token !== rev) return;
  $('flight').classList.remove('flying');
  progress(0, false);
  $('goal').classList.remove('got');
  stage('ready');
}
async function record() {
  if (phase === 'record') {
    activeMic?.('cancel');
    return;
  }
  if ($('mic').disabled) return;
  if (writing) switchMode(false);
  const token = rev;
  sound();
  hideTrace();
  if (!heard && !(await example(token, false))) return;
  if (token !== rev) return;
  stage('opening');
  message('准备好，轮到你啦');
  let source,
    stream,
    node,
    timer;
  try {
    const ref = await teacher(voiceId);
    if (token !== rev) return;
    prepareScale(ref);
    const n = navigator.mediaDevices;
    // 使用点击时已唤醒的音频上下文，避免移动浏览器在示范结束后阻止新上下文。
    if (!n?.getUserMedia || !ctx?.audioWorklet || !window.AudioWorkletNode) throw Error('unavailable');
    if (ctx.state === 'suspended') await ctx.resume();
    if (token !== rev) return;
    await ctx.audioWorklet.addModule(processor);
    if (token !== rev) return;
    stream = await n.getUserMedia({
      video: false,
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    if (token !== rev) return;
    node = new AudioWorkletNode(ctx, 'read-aloud');
    const buffer = new Sense.ReadingBuffer();
    source = ctx.createMediaStreamSource(stream);
    source.connect(node).connect(ctx.destination);
    const samples = [];
    progress(0, false);
    stage('record');
    message('轮到你读啦');
    const result = await new Promise((resolve) => {
      activeMic = resolve;
      timer = setTimeout(() => resolve(null), 5600);
      node.port.onmessage = ({ data }) => {
        if (token !== rev || phase !== 'record') return;
        traceFrame(samples, data);
        if (samples.length > 40) {
          resolve(null);
          return;
        }
        showTrace(pitchTrack(samples), ref);
        const frames = buffer.push(data);
        if (frames) resolve(frames.length <= 40 ? frames : null);
      };
    });
    clearTimeout(timer);
    activeMic = null;
    stream.getTracks().forEach((q) => q.stop());
    node.port.close();
    if (token !== rev) return;
    stage('feedback');
    if (result === 'cancel') {
      hideTrace();
      message(brief[track - 1]);
      stage('ready');
      return;
    }
    const levels = pitchTrack(result || []);
    const direction = result ? Sense.readingTone(result) : null;
    const distance = gapFromTeacher(levels, ref);
    if (levels.length >= 5) {
      showTrace(levels, ref, true);
      message(direction === track && distance <= 1.45 ? '两条线靠得很近！' : '看看声音怎么走');
      await delay(1120);
      if (token !== rev) return;
    }
    hideTrace();
    if (direction === track) {
      message(distance <= 1.45 ? '两条线靠得很近！' : '声音的方向对啦！');
      await collect(token);
      if (token === rev) message(custom ? '再读一次，或换个音' : '读好啦，去下一站');
    } else {
      // Only the current target can ever be replayed. The input buffer is not an audio source.
      message(result === null ? '听豆豆再读一遍' : tips[track - 1]);
      if (result !== null && voiceId.startsWith('ai/')) await play('tip' + track, token);
      if (token !== rev) return;
      await play(voiceId, token, (a) => followVoice(a, ref, token));
      if (token === rev) {
        stage('ready');
        message(tips[track - 1]);
      }
    }
  } catch (error) {
    if (token === rev) {
      hideTrace();
      stage('ready');
      if (error.name === 'NotAllowedError') message('请家长允许麦克风，再点我来读');
      else if (error.name === 'NotFoundError') message('请接好麦克风，再点我来读');
      else if (error.name === 'NotReadableError') message('麦克风正忙，稍后再试');
      else message('可以拖气球或写声调');
    }
  } finally {
    clearTimeout(timer);
    source?.disconnect();
    node?.disconnect();
    node?.port.close();
    stream?.getTracks().forEach((q) => q.stop());
  }
}
async function advance() {
  if ($('go').disabled) return;
  if (custom) {
    $('openStudio').click();
    return;
  }
  const token = rev;
  sound();
  if (!earned) {
    message(writing ? '从圆点写到星星' : '拖着气球去摘星星');
    hintLater();
    if (bank === 'ai') await play(writing ? 'pen' : 'fly', token);
    return;
  }
  if (token !== rev) return;
  if (index < 3) {
    index++;
    loadItem();
    await demo();
    return;
  }
  stop();
  $('lesson').hidden = true;
  $('finish').hidden = false;
  $('game').classList.add('complete');
  $('review').replaceChildren();
  practice.forEach(({ reading, voiceId }, i) => {
    const button = document.createElement('button');
    const star = $('goal').firstElementChild.cloneNode();
    star.alt = '';
    button.append(star, reading);
    button.style.animationDelay = (i * 95) + 'ms';
    button.onclick = async () => {
      stop();
      const token = rev;
      button.classList.add('playing');
      stage('review');
      await play(voiceId, token);
      button.classList.remove('playing');
      if (token === rev) stage('idle');
    };
    $('review').appendChild(button);
  });
  chime(true);
  const done = rev;
  if (bank === 'ai') {
    await delay(480);
    if (done === rev) await play('win', done);
  }
}
function choose() {
  stop();
  if (!$('lesson').hidden) {
    drawRoute();
    message(brief[track - 1]);
    $('flight').classList.remove('flying');
  }
  [...$('courses').children].forEach((el, i) => {
    el.classList.toggle('selected', !custom && courses[i] === course);
    el.setAttribute('aria-pressed', String(!custom && courses[i] === course));
  });
  $('menu').showModal();
}
courses.forEach((choice) => {
  const el = document.createElement('button');
  const art = choice.stops[0].picture;
  if (choice.name.length >= 3) el.className = 'special';
  if (art) {
    const image = new Image();
    image.src = pictureUrl(art);
    image.alt = '';
    el.append(image);
  }
  el.append(choice.name);
  el.onclick = () => {
    custom = null;
    course = choice;
    bank = lessonVoice(course, preferredVoice());
    index = 0;
    $('menu').close();
    loadItem();
    void demo();
  };
  $('courses').append(el);
});
$('choose').onclick = $('change').onclick = choose;
$('close').onclick = () => $('menu').close();
$('menu').onclose = $('studio').onclose = hintLater;
$('again').onclick = () => {
  index = 0;
  loadItem();
  void demo();
};
$('listen').onclick = $('reading').onclick = demo;
$('go').onclick = advance;
$('mic').onclick = record;
const resetPreview = setupStudio({
  sounds: soundBank,
  stop: () => {
    stop();
    if (!$('lesson').hidden) {
      $('flight').classList.remove('flying');
      progress(0, false);
      message(brief[track - 1]);
    }
  },
  current: () => ({ bank: custom?.bank ?? bank, reading }),
  audition: async (item) => {
    const token = rev;
    stage('preview');
    try {
      const ref = await teacher(item.id);
      if (token !== rev || ref.tone !== item.tone) return false;
      if (item.tone === 3) {
        const low = Math.min(...ref.points);
        if (low > -1.4 || ref.points[ref.n - 1] - low < 1.6) return false;
      }
      // 只有家长主动试听时临时打开本关声音。
      setMuted(false);
      return await play(item.id, token);
    } finally {
      if (token === rev) stage('idle');
    }
  },
  begin: (item) => {
    custom = item;
    index = 0;
    loadItem();
    void demo();
  },
});
window.addEventListener('resize', () => {
  if (drag) stop();
  if (pen) retryStroke();
  hideHand();
  if (writing) clearInk();
  if (!$('lesson').hidden) { drawRoute(); hintLater(); }
});
window.addEventListener('pagehide', stop);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    resetPreview();
    stop();
    if (!$('lesson').hidden) {
      drawRoute();
      message(brief[track - 1]);
      $('flight').classList.remove('flying');
    }
  }
});
setMuted(muted);
loadItem();
if (frame && bank === 'ai' && !muted) void play(writing ? 'pen' : 'fly', rev);

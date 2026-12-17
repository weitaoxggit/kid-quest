import { toneStroke, strokeStep, onStart } from './handwriting.ts';
import * as Sense from '../input/Reading.ts';
import { marked } from './pinyin.ts';
import { setupStudio } from './studio.js';
import { preferredVoice, pinyinVoices } from '../audio/PinyinVoice.ts';
import m01 from './m01.json';
import catalog from './catalog.json';

const soundBank = {};
for (const key of Object.keys(m01)) soundBank['m01/' + key] = './balloon/m01/' + key + '.wav';
for (const [bank, keys] of Object.entries(catalog)) {
  for (const key of keys) {
    if (bank === 'original') soundBank[key] = './audio/phonics/py_' + key + '.mp3';
    else soundBank[bank + '/' + key] = './balloon/' + bank + '/' + key + '.mp3';
  }
}
for (let t = 1; t <= 4; t++) {
  soundBank['hint' + t] = './audio/tts-v5/v5_slide_t' + t + '.mp3';
  soundBank['tip' + t] = './audio/v52/' + ['', 'toneFlat', 'toneUp', 'toneDip', 'toneDown'][t] + '_0.mp3';
}
const processor = './audio/read-aloud.js';
const rewardSrc = './balloon/reward.gif',
  poster = './balloon/reward.png';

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
  // 两条线使用同一个比例。三声的低点取自范读，四声保留末尾较快的下落。
  let base, scale;
  if (track === 1) {
    base = small ? 275 : 280;
    scale = 13;
  }
  if (track === 2) {
    base = small ? 377 : 373;
    scale = (small ? 110 : 142) / Math.max(3, hi);
  }
  if (track === 3) {
    scale = (small ? 123 : 152) / Math.max(4.5, hi - lo);
    base = (small ? 390 : 384) + lo * scale;
    base = Math.max(small ? 292 : 269, base);
    scale = Math.min(scale, ((small ? 392 : 390) - base) / Math.max(0.01, -lo));
  }
  if (track === 4) {
    base = small ? 268 : 229;
    scale = (small ? 117 : 161) / Math.max(2.6, -lo);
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
  // 有些录音在中段已经升高，或到后段才下降。给这类曲线让出文字区。
  $('game').classList.toggle('lift', points.some(p => p.x >= 315 && p.x <= 685 && p.y < 270));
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
  let y = limits(base - shift * scale, phone.matches ? 245 : 192, phone.matches ? 425 : 422);
  // 留出拼音标签位置，跟读时标签会向上移。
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
const courses = ['a', 'o', 'e', 'i', 'u', 'v', 'ba', 'tu', 'dip'];
const names = ['a', 'o', 'e', 'i', 'u', 'ü', 'ba', 'tu', '练三声'];
const phone = matchMedia('(max-aspect-ratio:1/1)');
const less = matchMedia('(prefers-reduced-motion:reduce)');
let custom = null;
let muted = new URLSearchParams(location.search).has('quiet');
const frame = window.frameElement;
if (!frame && /^https?:$/.test(location.protocol)) {
  $('home').hidden = false;
  $('game').classList.add('embedded');
  $('home').onclick = () => { stop(); location.href = './'; };
}
if (frame) {
  $('game').classList.add('embedded');
  $('home').hidden = false;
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
function enableAudio() {
  muted = false;
  $('unmute').hidden = true;
}
$('unmute').hidden = !muted;
$('unmute').onclick = () => {
  enableAudio();
  $('menu').close();
  void demo();
};
let unit = 'a',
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
  $('game').classList.remove('lift');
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
  message(custom ? '再写一次，或换个音' : '再写一次，或点继续');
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
}
$('write').onclick = () => switchMode(!writing);
paintMode();

const stars = Array.from({ length: 4 }, () => {
  const el = new Image();
  el.src = $('goal').src;
  el.alt = '';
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
  $('game').classList.toggle('quiet', ['record', 'moving', 'feedback'].includes(next));
  const busy = !['idle', 'ready'].includes(next);
  for (const k of ['reading', 'listen', 'go']) $(k).disabled = busy;
  $('write').disabled = busy;
  $('mic').disabled = busy && next !== 'record';
  $('listen').classList.toggle('playing', next === 'demo');
  $('mic').classList.toggle('active', next === 'record');
  $('micLabel').textContent = next === 'record' ? '在听啦' : '我来读';
}
function stop() {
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
  if (token !== rev) return Promise.resolve(false);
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
  const x = phone.matches;
  const paths = x
    ? [
        'M160 282 L850 282',
        'M160 370 Q480 365 850 263',
        'M160 330 C320 333 448 406 565 388 S777 291 850 259',
        'M160 261 Q420 342 850 399',
      ]
    : [
        'M190 284 L846 284',
        'M190 380 Q478 379 846 230',
        'M190 313 C338 288 440 401 544 383 S747 279 846 222',
        'M190 228 Q446 327 846 405',
      ];
  $('path').setAttribute('d', paths[track - 1]);
  $('light').setAttribute('d', paths[track - 1]);
  for (const k of ['path', 'light']) $(k).setAttribute('stroke-width', x ? 10 : 8);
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
  let natural = x ? 33 : limits((at(0).y - 77) / 9.34, 16, 26);
  let scale = fly ? 1 - (x ? 0.27 : 0.46) * Math.sin(Math.PI * t) : 1;
  // Keep the letter and its tone mark visible while the balloon passes underneath.
  let width = natural * scale;
  if (fly && !x && track !== 2) width = Math.min(width, natural * (1 - 0.6 * Math.sin(Math.PI * t)));
  if (fly && !x) width = Math.min(width, 16 + 19 * Math.abs(0.5 - t), (p.y - 70) / 9.34);
  if (writing) width = x ? 24 : 13.5;
  $('flight').style.width = width + '%';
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
  let count = index + Number(earned);
  stars.forEach((s, i) => {
    s.hidden = !!custom && i > 0;
    s.classList.toggle('lit', i < count);
  });
  $('stars').setAttribute('aria-label', '已收集 ' + count + (custom ? ' 颗星，一共一颗' : ' 颗星，一共四颗'));
}
function loadItem() {
  stop();
  $('reward').removeAttribute('src');
  $('lesson').hidden = false;
  $('finish').hidden = true;
  const key = custom?.base ?? (unit === 'dip' ? ['a', 'ma', 'ba', 'tu'][index] : unit);
  track = custom?.tone ?? (unit === 'dip' ? 3 : index + 1);
  reading = marked(key, track);
  const bank = preferredVoice();
  const candidate = bank + '/' + key + track;
  voiceId = custom?.id ?? (soundBank[candidate] ? candidate : key + track);
  $('game').classList.toggle('single', !!custom);
  $('bankLabel').textContent = custom?.label ?? (bank === 'original' ? '拼音音库' :
    voiceId === candidate ? (bank === 'm01' ? '真人 M01' : pinyinVoices[bank]) : '原版补音');
  $('goLabel').textContent = custom ? '换个音' : '继续';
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
  if (ok && withHint && token === rev) {
    await delay(180);
    ok = await play('hint' + track, token, (el) => {
      void fly(el.duration * 1000, false, token);
    });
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
  if (!heard && !(await example(token))) return;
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
      if (token === rev) message(custom ? '再读一次，或换个音' : '再读一次，或点继续');
    } else {
      // Only the current target can ever be replayed. The input buffer is not an audio source.
      message(result === null ? '听豆豆再读一遍' : tips[track - 1]);
      if (result !== null) await play('tip' + track, token);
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
      else message('和家长一起读，再点继续');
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
  if (writing && !earned) {
    message('先从圆点写到星星');
    return;
  }
  if (!heard && !writing) {
    await example(token);
    return;
  }
  if (!earned) await collect(token);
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
  $('reward').src = less.matches ? poster : rewardSrc;
  const done = rev;
  setTimeout(
    () => {
      if (done === rev && !$('finish').hidden) chime(true);
    },
    less.matches ? 10 : 1400
  );
}
function choose() {
  stop();
  if (!$('lesson').hidden) {
    drawRoute();
    message(brief[track - 1]);
    $('flight').classList.remove('flying');
  }
  [...$('courses').children].forEach((el, i) => {
    el.classList.toggle('selected', courses[i] === unit);
    el.setAttribute('aria-pressed', courses[i] === unit ? 'true' : 'false');
  });
  $('menu').showModal();
}
courses.forEach((u, i) => {
  const el = document.createElement('button');
  el.textContent = names[i];
  el.onclick = () => {
    custom = null;
    unit = u;
    index = 0;
    $('menu').close();
    loadItem();
    void demo();
  };
  $('courses').append(el);
});
$('choose').onclick = $('change').onclick = choose;
$('close').onclick = () => $('menu').close();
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
  current: () => ({ bank: custom?.bank ?? preferredVoice(), reading }),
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
      enableAudio();
      return await play(item.id, token);
    } finally {
      if (token === rev) stage('idle');
    }
  },
  begin: (item) => {
    custom = item;
    unit = 'single';
    index = 0;
    loadItem();
    void demo();
  },
});
window.addEventListener('resize', () => {
  if (pen) retryStroke();
  if (writing) clearInk();
  if (!$('lesson').hidden) drawRoute();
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
loadItem();

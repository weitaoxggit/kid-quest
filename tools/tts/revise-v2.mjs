/**
 * 台词二次修订：卡通化口语 + 统一音色/语速。
 * 用法：node tools/tts/revise-v2.mjs
 */
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCsv } from './edge-tts.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const manifest = path.join(here, 'manifest-v2.csv');

/** 更像“动画配音”的台词：语气词、破折号、短句、问句 */
const TEXT = {
  ui_welcome: '嗨——我是小狐狸豆豆！我们一起玩，好不好呀？',
  ui_pick_game: '今天想玩哪一个呀？',
  ui_correct: '哇！答对啦！你太棒啦！',
  ui_wrong: '哎呀，差一点点～再试一次吧！',
  ui_try_again: '没关系，没关系，我们再来一次！',
  ui_star: '耶！又得到一颗小星星！',
  ui_back: '我们回乐园吧～',
  ui_parent: '这里是家长设置哦。',
  ui_ready: '准备好啦——开始！',
  ui_listen: '小耳朵，竖起来听好啦！',
  ui_look: '小眼睛，看这里哟！',
  ui_again: '我们再听一遍～',
  ui_wait: '等一等哦，还没好呢。',
  ui_great: '哇塞！你太厉害啦！',
  guide_hand_1: '来——把小手举到摄像头前面，让我看见你！',
  guide_hand_2: '停一下下哦，等圆圈转满——就选中啦！',
  guide_hand_3: '捏一下手指，也能马上选中哦！',
  guide_hand_ok: '哇！你会用手势啦！',
  guide_tap: '不想用手势的话，用小手指点一点，也可以哦。',
  guide_first_game: '先试这个吧！听声音，敲一敲，很简单～',
  td_intro: '小怪兽来啦！别怕——答对题，就能种出小植物，保护小花园！',
  td_answer_right: '答对啦！小豌豆种下啦！',
  td_answer_wrong: '哎呀，再想想～小怪兽慢一点啦。',
  td_wave: '注意！小怪兽来了一波！',
  td_win: '耶！花园守住啦！你太厉害啦！',
  td_lose: '哎呀，小怪兽有点厉害……我们再来一次吧！',
  td_plant: '先选一棵小植物，再点草地，种下去～',
  td_sun: '阳光够啦！可以种植物啦！',
  td_shovel: '点小铲子，可以把植物收起来哦。',
  mem_intro: '翻开两张一样的卡片，就配成一对啦！',
  mem_flip: '记住这张哦～',
  mem_pair: '哇！配对成功！',
  mem_miss: '哎呀，不一样呢……再记一记！',
  mem_step_1: '先翻开第一张卡片，看看是什么。',
  mem_step_2: '再找一张一样的，配成一对！',
  puz_intro: '先点一块小拼图，再点大图上它的位置～',
  puz_pick: '好！现在点大图上的格子。',
  puz_done: '拼好啦！好漂亮呀！',
  puz_step_1: '点一块小拼图，它会跳起来哦。',
  puz_step_2: '再点上面，它应该在的格子。',
  whack_intro: '听一听，哪个是对的，就敲哪个！',
  whack_hit: '敲对啦！',
  shadow_intro: '看看影子，猜猜它是谁呀？',
  shadow_yes: '猜对啦！',
  shadow_step: '先看影子，再点下面的图。',
  asr_prompt: '大声读出来，我来听！',
  asr_heard: '我听到啦！',
  asr_miss: '没听清……再说一次好吗？',
  asr_off: '语音回答还没打开，点一下也可以哦。',
  td_rescue: '小豌豆来帮忙啦！',
};

const NARRATOR = 'zh-CN-XiaoxiaoNeural';
const BUDDY = 'zh-CN-YunxiaNeural';

const rows = parseCsv(await readFile(manifest, 'utf8'));
for (const r of rows) {
  if (TEXT[r.id]) r.text = TEXT[r.id];
  const isBuddy = /Yunxia/i.test(r.voice || '');
  if (isBuddy) {
    r.voice = BUDDY;
    r.rate = '-6%';
    r.pitch = '+12Hz';
  } else {
    r.voice = NARRATOR;
    // 单字/拼读更慢，句子保持自然
    if (/^py_/.test(r.id)) {
      r.rate = '-14%';
      r.pitch = '+2Hz';
    } else if (/^blend_/.test(r.id)) {
      r.rate = '-16%';
      r.pitch = '+2Hz';
    } else {
      r.rate = '-10%';
      r.pitch = '+2Hz';
    }
  }
}

// 新增两条（若不存在）
if (!rows.some((r) => r.id === 'td_rescue')) {
  rows.push({ id: 'td_rescue', text: '小豌豆来帮忙啦！', voice: BUDDY, rate: '-6%', pitch: '+12Hz' });
}

function csvCell(v) {
  const s = String(v ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
const header = ['id', 'text', 'voice', 'rate', 'pitch'];
const csv = [header.join(','), ...rows.map((r) => header.map((h) => csvCell(r[h])).join(','))].join('\n') + '\n';
await writeFile(manifest, csv, 'utf8');
console.log(`✓ 更新 ${rows.length} 条台词 -> ${path.relative(process.cwd(), manifest)}`);

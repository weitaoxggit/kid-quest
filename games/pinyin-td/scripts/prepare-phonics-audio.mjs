import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ttsV3 = resolve(root, 'public/audio/tts-v3');
const ttsV2 = resolve(root, 'public/audio/tts-v2');
const phonicsDir = resolve(root, 'public/audio/phonics');
const questDir = resolve(root, 'public/audio/tts-quest');

mkdirSync(phonicsDir, { recursive: true });
mkdirSync(questDir, { recursive: true });

// 复用仓库内已验证存在的 Edge/IndexTTS 中文音素与引导音作为基线
const v2ToPhonics = {
  py_a: 'py_a.mp3',
  py_o: 'py_o.mp3',
  py_e: 'py_e.mp3',
  py_i: 'py_i.mp3',
  py_u: 'py_u.mp3',
  syl_ba: 'py_ba1.mp3',
  syl_ma: 'py_ma1.mp3',
  syl_pa: 'py_pa1.mp3',
  syl_bo: 'py_bo1.mp3',
  syl_da: 'py_da1.mp3',
  syl_ta: 'py_ta1.mp3',
  syl_ni: 'py_ni1.mp3',
  syl_gu: 'py_gu1.mp3',
};

let copied = 0;
for (const [srcName, dstName] of Object.entries(v2ToPhonics)) {
  const src = resolve(ttsV2, `${srcName}.mp3`);
  const dst = resolve(phonicsDir, dstName);
  if (existsSync(src) && !existsSync(dst)) {
    copyFileSync(src, dst);
    copied += 1;
  }
}

console.log(
  `[prepare-phonics-audio] phonics dir ready (reused ${copied} baseline mp3 files, tts-v3 ready=${existsSync(ttsV3)})`
);

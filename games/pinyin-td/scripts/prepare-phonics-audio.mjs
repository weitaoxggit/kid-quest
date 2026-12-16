import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = resolve(root, '../..');
const ttsV3 = resolve(root, 'public/audio/tts-v3');
const ttsV2 = resolve(root, 'public/audio/tts-v2');
const phonicsDir = resolve(root, 'public/audio/phonics');
const questDir = resolve(root, 'public/audio/tts-quest');
const cacheDir = resolve(repoRoot, 'tools/tts/.cache-cmn');
const stampFile = resolve(phonicsDir, '.phonics-source-v2.json');
const manifestOut = resolve(root, 'src/quest/audio/audio-manifest.ts');
const WRITE_LEGACY_MANIFEST = existsSync(dirname(manifestOut));

const FORCE_REFRESH = process.argv.includes('--refresh');

mkdirSync(phonicsDir, { recursive: true });
mkdirSync(questDir, { recursive: true });
mkdirSync(cacheDir, { recursive: true });

function findFfmpeg() {
  for (const cand of ['ffmpeg', 'D:/dev/ffmpeg/bin/ffmpeg.exe', 'C:/ffmpeg/bin/ffmpeg.exe']) {
    try {
      const r = spawnSync(cand, ['-version'], { stdio: 'ignore' });
      if (r.status === 0) return cand;
    } catch {
      /* ignore */
    }
  }
  return null;
}

const FFMPEG = findFfmpeg();

/** Standard native Mandarin syllable recordings (Chen Wang / CC-BY-SA audio-cmn & Unlicense mp3-chinese-pinyin-sound). */
const CMN_SYLLABLES = [
  'a1', 'a2', 'a3', 'a4',
  'o1', 'o2', 'o3', 'o4',
  'e1', 'e2', 'e3', 'e4',
  'yi1', 'yi2', 'yi3', 'yi4',
  'wu1', 'wu2', 'wu3', 'wu4',
  'yu1', 'yu2', 'yu3', 'yu4',
  'ai1', 'ei1', 'ao1', 'ou1', 'wa1',
  'bo1', 'po1', 'mo1', 'fo1',
  'de1', 'te1', 'ne1', 'le1',
  'ge1', 'ke1', 'he1',
  'ji1', 'qi1', 'xi1',
  'ba1', 'pa1', 'pa2', 'ma1', 'ma3', 'mo2', 'mu4', 'fa1',
  'da1', 'da4', 'ta1', 'tu3', 'tu4', 'ni1', 'ni3', 'la1', 'li2',
  'gu1', 'gu3', 'gua1', 'hua1',
  'ri4', 'yue4', 'shan1', 'shui3', 'huo3', 'kou3', 'ren2', 'xiao3',
];

/** Map curriculum audio filenames under public/audio/phonics/ to genuine Mandarin syllable sources. */
const FULL_SYLLABLE_MAP = {
  py_a: 'a1',
  py_a1: 'a1',
  py_a2: 'a2',
  py_a3: 'a3',
  py_a4: 'a4',
  py_o: 'o1',
  py_o1: 'o1',
  py_o2: 'o2',
  py_o3: 'o3',
  py_o4: 'o4',
  py_e: 'e1',
  py_e1: 'e1',
  py_e2: 'e2',
  py_e3: 'e3',
  py_e4: 'e4',
  py_i: 'yi1',
  py_i1: 'yi1',
  py_i2: 'yi2',
  py_i3: 'yi3',
  py_i4: 'yi4',
  py_u: 'wu1',
  py_u1: 'wu1',
  py_u2: 'wu2',
  py_u3: 'wu3',
  py_u4: 'wu4',
  py_v: 'yu1',
  py_v1: 'yu1',
  py_v2: 'yu2',
  py_v3: 'yu3',
  py_v4: 'yu4',
  py_wa1: 'wa1',
  py_ai1: 'ai1',
  py_ei1: 'ei1',
  py_ao1: 'ao1',
  py_ou1: 'ou1',
  py_bo1: 'bo1',
  py_po1: 'po1',
  py_mo1: 'mo1',
  py_mo2: 'mo2',
  py_mu4: 'mu4',
  py_fo1: 'fo1',
  py_ba1: 'ba1',
  py_pa1: 'pa1',
  py_pa2: 'pa2',
  py_ma1: 'ma1',
  py_ma3: 'ma3',
  py_fa1: 'fa1',
  py_da1: 'da1',
  py_da4: 'da4',
  py_ta1: 'ta1',
  py_tu4: 'tu4',
  py_ni1: 'ni1',
  py_ni3: 'ni3',
  py_la1: 'la1',
  py_li2: 'li2',
  py_gu1: 'gu1',
  py_gu3: 'gu3',
  py_gua1: 'gua1',
  py_hua1: 'hua1',
  py_ji1: 'ji1',
  py_qi1: 'qi1',
  py_xi1: 'xi1',
  // All 12 v5 pictograph Hanzi upgraded to genuine native Mandarin human recordings!
  hz_ri: 'ri4',
  hz_yue: 'yue4',
  hz_shan: 'shan1',
  hz_shui: 'shui3',
  hz_huo: 'huo3',
  hz_mu: 'mu4',
  hz_kou: 'kou3',
  hz_ren: 'ren2',
  hz_da: 'da4',
  hz_xiao: 'xiao3',
  hz_ma: 'ma3',
  hz_tu: 'tu3',
};

/** Short crisp consonant initial bursts (轻短呼读音) sculpted via ffmpeg from native recordings. */
const INITIAL_BURST_MAP = {
  py_init_b: 'bo1',
  py_init_p: 'po1',
  py_init_m: 'mo1',
  py_init_f: 'fo1',
  py_init_d: 'de1',
  py_init_t: 'te1',
  py_init_n: 'ne1',
  py_init_l: 'le1',
  py_init_g: 'ge1',
  py_init_k: 'ke1',
  py_init_h: 'he1',
  py_init_j: 'ji1',
  py_init_q: 'qi1',
  py_init_x: 'xi1',
};

async function ensureCmnCached(name) {
  const cached = resolve(cacheDir, `${name}.mp3`);
  if (!FORCE_REFRESH && existsSync(cached) && statSync(cached).size > 1000) {
    return cached;
  }
  const urls = [
    `https://raw.githubusercontent.com/hugolpz/audio-cmn/master/64k/syllabs/cmn-${name}.mp3`,
    `https://raw.githubusercontent.com/davinfifield/mp3-chinese-pinyin-sound/master/mp3/${name}.mp3`,
  ];
  for (const url of urls) {
    try {
      const controller = new AbortController();
      const t = setTimeout(() => controller.abort(), 8000);
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(t);
      if (res.ok) {
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.length > 1000) {
          writeFileSync(cached, buf);
          return cached;
        }
      }
    } catch {
      /* offline or transient timeout -> try next */
    }
  }
  return existsSync(cached) ? cached : null;
}

function normalizeAudio(src, dst, opts = {}) {
  if (!FFMPEG) {
    copyFileSync(src, dst);
    return;
  }
  const trimSil = 'silenceremove=start_periods=1:start_duration=0.02:start_threshold=-42dB';
  const af = opts.shortInitial
    ? `${trimSil},atrim=0:0.23,afade=t=out:st=0.175:d=0.055,loudnorm=I=-16:TP=-1.5:LRA=7`
    : `${trimSil},areverse,${trimSil},areverse,loudnorm=I=-16:TP=-1.5:LRA=7`;
  execFileSync(
    FFMPEG,
    ['-y', '-v', 'error', '-i', src, '-af', af, '-ar', '24000', '-ac', '1', '-b:a', '96k', dst],
    { stdio: 'pipe' }
  );
}

const needsUpgrade = (() => {
  if (FORCE_REFRESH || !existsSync(stampFile)) return true;
  try {
    const parsed = JSON.parse(readFileSync(stampFile, 'utf8'));
    return parsed?.version !== 4;
  } catch {
    return true;
  }
})();

let updatedCount = 0;
if (needsUpgrade) {
  let allResolved = true;
  const resolvedSources = {};
  for (const sym of CMN_SYLLABLES) {
    const cached = await ensureCmnCached(sym);
    if (cached) resolvedSources[sym] = cached;
    else allResolved = false;
  }

  for (const [outName, sym] of Object.entries(FULL_SYLLABLE_MAP)) {
    const src = resolvedSources[sym];
    if (!src) continue;
    normalizeAudio(src, resolve(phonicsDir, `${outName}.mp3`));
    updatedCount += 1;
  }

  for (const [outName, sym] of Object.entries(INITIAL_BURST_MAP)) {
    const src = resolvedSources[sym];
    if (!src) continue;
    normalizeAudio(src, resolve(phonicsDir, `${outName}.mp3`), { shortInitial: true });
    updatedCount += 1;
  }

  if (allResolved && updatedCount >= Object.keys(FULL_SYLLABLE_MAP).length) {
    writeFileSync(
      stampFile,
      JSON.stringify({ version: 4, updatedAt: new Date().toISOString(), count: updatedCount }, null, 2),
      'utf8'
    );
  }
}

// 兜底复用已有音库以防止无网首次初始化缺失条目（不覆盖已有标准音）
const fallbackFromV2 = {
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
let fallbackCopied = 0;
for (const [srcName, dstName] of Object.entries(fallbackFromV2)) {
  const src = resolve(ttsV2, `${srcName}.mp3`);
  const dst = resolve(phonicsDir, dstName);
  if (existsSync(src) && !existsSync(dst)) {
    copyFileSync(src, dst);
    fallbackCopied += 1;
  }
}

// 生成精确存在清单，避免浏览器请求不存在音频触发 404
const manifest = {};
const scan = (dir, relPrefix, keyPrefix = '') => {
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir).sort()) {
    if (!name.endsWith('.mp3')) continue;
    const id = keyPrefix + name.slice(0, -4);
    if (!(id in manifest)) {
      manifest[id] = `${relPrefix}/${name}`;
    }
  }
};

scan(phonicsDir, 'audio/phonics', 'phonics_');
scan(questDir, 'audio/tts-quest');
scan(ttsV3, 'audio/tts-v3');
scan(ttsV2, 'audio/tts-v2');

const entries = Object.keys(manifest)
  .sort()
  .map((k) => `  '${k}': '${manifest[k]}',`)
  .join('\n');

if (WRITE_LEGACY_MANIFEST) {
  writeFileSync(
    manifestOut,
    `/* Auto-generated by scripts/prepare-phonics-audio.mjs — do not edit manually */\nexport const AUDIO_MANIFEST: Record<string, string> = {\n${entries}\n};\n`,
    'utf8'
  );
}

console.log(
  `[prepare-phonics-audio] standard phonics ready (upgraded=${updatedCount}, fallbackCopied=${fallbackCopied}, manifest=${Object.keys(manifest).length})`
);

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

/** Standard native Mandarin syllable recordings (audio-cmn & mp3-chinese-pinyin-sound). */
const CMN_SYLLABLES = [
  // Single finals x 4 tones (i -> yi, u -> wu, ü -> yu)
  'a1', 'a2', 'a3', 'a4',
  'o1', 'o2', 'o3', 'o4',
  'e1', 'e2', 'e3', 'e4',
  'yi1', 'yi2', 'yi3', 'yi4',
  'wu1', 'wu2', 'wu3', 'wu4',
  'yu1', 'yu2', 'yu3', 'yu4',
  // Compound & special finals x tones
  'ai1', 'ai2', 'ai3', 'ai4',
  'ei1', 'ei2', 'ei3', 'ei4',
  'wei1', 'wei2', 'wei3', 'wei4',
  'ao1', 'ao2', 'ao3', 'ao4',
  'ou1', 'ou2', 'ou3', 'ou4',
  'you1', 'you2', 'you3', 'you4',
  'ye1', 'ye2', 'ye3', 'ye4',
  'yue1', 'yue2', 'yue3', 'yue4',
  'er2', 'er3', 'er4',
  // Nasal finals x tones
  'an1', 'an2', 'an3', 'an4',
  'en1', 'en2', 'en3', 'en4',
  'yin1', 'yin2', 'yin3', 'yin4',
  'wen1', 'wen2', 'wen3', 'wen4',
  'yun1', 'yun2', 'yun3', 'yun4',
  'ang1', 'ang2', 'ang3', 'ang4',
  'eng1', 'eng2', 'eng3', 'eng4',
  'ying1', 'ying2', 'ying3', 'ying4',
  'weng1',
  // Base syllables for 23 initials & 16 whole syllables
  'bo1', 'po1', 'mo1', 'fo1',
  'de1', 'te1', 'ne1', 'le1',
  'ge1', 'ke1', 'he1',
  'ji1', 'qi1', 'xi1',
  'zhi1', 'chi1', 'shi1', 'ri4',
  'zi1', 'ci1', 'si1', 'yuan1',
  // 2-letter + j/q/x+u + 3-letter + tone-contrast word syllables
  'ba1', 'ba2', 'ba3', 'ba4', 'bi1', 'bi2', 'bi3', 'bi4', 'bu4',
  'pa1', 'pa2', 'pu2', 'pang4',
  'ma1', 'ma2', 'ma3', 'ma4', 'mao1', 'mo2', 'mu4',
  'fa1', 'fei1', 'fo2', 'fang2',
  'da1', 'da4', 'dan4', 'du2', 'duo1', 'duo3',
  'ta1', 'tai4', 'tao2', 'tu1', 'tu2', 'tu3', 'tu4', 'tuo1',
  'ni1', 'ni3', 'niu2', 'nv3',
  'la1', 'li2', 'ling2', 'lv2', 'lv4', 'luo2',
  'gu1', 'gu3', 'gou3', 'gua1', 'guo3',
  'ke1', 'kai1', 'kou3', 'kua1',
  'huo3', 'hua1', 'hu2', 'hong2',
  'ju1', 'ju2', 'jia1',
  'qu1', 'qia1', 'qiao2',
  'xu1', 'xia1', 'xia4', 'xiao3', 'xing1', 'xiong2',
  'zhu1', 'zhua1', 'zhuo1', 'zhong3',
  'chuan2',
  'shu1', 'shan1', 'shui3', 'shuo1', 'shua1',
  're4', 'ren2',
  'zao3', 'zuo4',
  'cao3',
  'san3', 'song1',
  'ya1', 'wa1', 'wo1', 'wang2',
];

/** Map curriculum audio filenames under public/audio/phonics/ to genuine Mandarin syllable sources. */
const FULL_SYLLABLE_MAP = {
  // Single finals (bare + 4 tones)
  py_a: 'a1', py_a1: 'a1', py_a2: 'a2', py_a3: 'a3', py_a4: 'a4',
  py_o: 'o1', py_o1: 'o1', py_o2: 'o2', py_o3: 'o3', py_o4: 'o4',
  py_e: 'e1', py_e1: 'e1', py_e2: 'e2', py_e3: 'e3', py_e4: 'e4',
  py_i: 'yi1', py_i1: 'yi1', py_i2: 'yi2', py_i3: 'yi3', py_i4: 'yi4',
  py_u: 'wu1', py_u1: 'wu1', py_u2: 'wu2', py_u3: 'wu3', py_u4: 'wu4',
  py_v: 'yu1', py_v1: 'yu1', py_v2: 'yu2', py_v3: 'yu3', py_v4: 'yu4',
  // Compound & special finals (plus 4 tones used in blending)
  py_ai1: 'ai1', py_ai2: 'ai2', py_ai3: 'ai3', py_ai4: 'ai4',
  py_ei1: 'ei1', py_ei2: 'ei2', py_ei3: 'ei3', py_ei4: 'ei4',
  py_ui1: 'wei1', py_ui2: 'wei2', py_ui3: 'wei3', py_ui4: 'wei4',
  py_ao1: 'ao1', py_ao2: 'ao2', py_ao3: 'ao3', py_ao4: 'ao4',
  py_ou1: 'ou1', py_ou2: 'ou2', py_ou3: 'ou3', py_ou4: 'ou4',
  py_iu1: 'you1', py_iu2: 'you2', py_iu3: 'you3', py_iu4: 'you4',
  py_ie1: 'ye1', py_ie2: 'ye2', py_ie3: 'ye3', py_ie4: 'ye4',
  py_ve1: 'yue1', py_ve2: 'yue2', py_ve3: 'yue3', py_ve4: 'yue4',
  py_er2: 'er2', py_er3: 'er3', py_er4: 'er4',
  // Nasal finals
  py_an1: 'an1', py_an2: 'an2', py_an3: 'an3', py_an4: 'an4',
  py_en1: 'en1', py_en2: 'en2', py_en3: 'en3', py_en4: 'en4',
  py_in1: 'yin1', py_in2: 'yin2', py_in3: 'yin3', py_in4: 'yin4',
  py_un1: 'wen1', py_un2: 'wen2', py_un3: 'wen3', py_un4: 'wen4',
  py_vn1: 'yun1', py_vn2: 'yun2', py_vn3: 'yun3', py_vn4: 'yun4',
  py_ang1: 'ang1', py_ang2: 'ang2', py_ang3: 'ang3', py_ang4: 'ang4',
  py_eng1: 'eng1', py_eng2: 'eng2', py_eng3: 'eng3', py_eng4: 'eng4',
  py_ing1: 'ying1', py_ing2: 'ying2', py_ing3: 'ying3', py_ing4: 'ying4',
  py_ong1: 'weng1',
  // 16 Whole Syllables (整体认读音节)
  py_whole_zhi: 'zhi1', py_whole_chi: 'chi1', py_whole_shi: 'shi1', py_whole_ri: 'ri4',
  py_whole_zi: 'zi1', py_whole_ci: 'ci1', py_whole_si: 'si1',
  py_whole_yi: 'yi1', py_whole_wu: 'wu1', py_whole_yu: 'yu1',
  py_whole_ye: 'ye1', py_whole_yue: 'yue1', py_whole_yuan: 'yuan1',
  py_whole_yin: 'yin1', py_whole_yun: 'yun1', py_whole_ying: 'ying1',
  // 2-letter, j/q/x+u, 3-letter & tone-contrast syllables
  py_ba1: 'ba1', py_ba2: 'ba2', py_ba3: 'ba3', py_ba4: 'ba4',
  py_bi1: 'bi1', py_bi2: 'bi2', py_bi3: 'bi3', py_bi4: 'bi4',
  py_bo1: 'bo1', py_bu4: 'bu4',
  py_pa1: 'pa1', py_pa2: 'pa2', py_po1: 'po1', py_pu2: 'pu2', py_pang4: 'pang4',
  py_ma1: 'ma1', py_ma2: 'ma2', py_ma3: 'ma3', py_ma4: 'ma4',
  py_mao1: 'mao1', py_mo1: 'mo1', py_mo2: 'mo2', py_mu4: 'mu4',
  py_fa1: 'fa1', py_fo1: 'fo1', py_fo2: 'fo2', py_fei1: 'fei1', py_fang2: 'fang2',
  py_da1: 'da1', py_da4: 'da4', py_dan4: 'dan4', py_du2: 'du2', py_duo1: 'duo1', py_duo3: 'duo3',
  py_ta1: 'ta1', py_tai4: 'tai4', py_tao2: 'tao2',
  py_tu1: 'tu1', py_tu2: 'tu2', py_tu3: 'tu3', py_tu4: 'tu4', py_tuo1: 'tuo1',
  py_ni1: 'ni1', py_ni3: 'ni3', py_niu2: 'niu2', py_nv3: 'nv3',
  py_la1: 'la1', py_li2: 'li2', py_ling2: 'ling2', py_lv2: 'lv2', py_lv4: 'lv4', py_luo2: 'luo2',
  py_gu1: 'gu1', py_gu3: 'gu3', py_gou3: 'gou3', py_gua1: 'gua1', py_guo3: 'guo3',
  py_ke1: 'ke1', py_kai1: 'kai1', py_kou3: 'kou3', py_kua1: 'kua1',
  py_huo3: 'huo3', py_hua1: 'hua1', py_hu2: 'hu2', py_hong2: 'hong2',
  py_ji1: 'ji1', py_ju1: 'ju1', py_ju2: 'ju2', py_jia1: 'jia1',
  py_qi1: 'qi1', py_qu1: 'qu1', py_qia1: 'qia1', py_qiao2: 'qiao2',
  py_xi1: 'xi1', py_xu1: 'xu1', py_xia1: 'xia1', py_xia4: 'xia4', py_xiao3: 'xiao3', py_xing1: 'xing1', py_xiong2: 'xiong2',
  py_zhu1: 'zhu1', py_zhua1: 'zhua1', py_zhuo1: 'zhuo1', py_zhong3: 'zhong3',
  py_chi1: 'chi1', py_chuan2: 'chuan2',
  py_shu1: 'shu1', py_shan1: 'shan1', py_shui3: 'shui3', py_shuo1: 'shuo1', py_shua1: 'shua1',
  py_ri4: 'ri4', py_re4: 're4',
  py_zi1: 'zi1', py_zao3: 'zao3', py_zuo4: 'zuo4',
  py_ci1: 'ci1', py_cao3: 'cao3',
  py_si1: 'si1', py_san3: 'san3', py_song1: 'song1',
  py_yi1: 'yi1', py_ya1: 'ya1', py_yu2: 'yu2', py_yue4: 'yue4', py_yun2: 'yun2',
  py_wu1: 'wu1', py_wa1: 'wa1', py_wo1: 'wo1', py_wang2: 'wang2',
  // All 12 v5 pictograph Hanzi + expansions
  hz_ri: 'ri4', hz_yue: 'yue4', hz_shan: 'shan1', hz_shui: 'shui3',
  hz_huo: 'huo3', hz_mu: 'mu4', hz_kou: 'kou3', hz_ren: 'ren2',
  hz_da: 'da4', hz_xiao: 'xiao3', hz_ma: 'ma3', hz_tu: 'tu3',
};

/** 23 Pinyin initials: gentle light calling pronunciations (轻短呼读音 with smooth fade-out). */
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
  py_init_zh: 'zhi1',
  py_init_ch: 'chi1',
  py_init_sh: 'shi1',
  py_init_r: 'ri4',
  py_init_z: 'zi1',
  py_init_c: 'ci1',
  py_init_s: 'si1',
  py_init_y: 'yi1',
  py_init_w: 'wu1',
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
      const t = setTimeout(() => controller.abort(), 9000);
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
  // Smooth 0.34s light initial envelope with 120ms gentle fade-out (never harsh abrupt chop)
  const af = opts.shortInitial
    ? `${trimSil},atrim=0:0.34,afade=t=out:st=0.22:d=0.12,loudnorm=I=-16:TP=-1.5:LRA=7`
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
    return parsed?.version !== 5;
  } catch {
    return true;
  }
})();

let updatedCount = 0;
if (needsUpgrade) {
  let allResolved = true;
  const resolvedSources = {};
  const uniqueSyms = [...new Set(CMN_SYLLABLES)];
  const batchSize = 8;
  for (let i = 0; i < uniqueSyms.length; i += batchSize) {
    const batch = uniqueSyms.slice(i, i + batchSize);
    const hits = await Promise.all(batch.map(async (sym) => [sym, await ensureCmnCached(sym)]));
    for (const [sym, cached] of hits) {
      if (cached) resolvedSources[sym] = cached;
      else allResolved = false;
    }
  }

  for (const [outName, sym] of Object.entries(FULL_SYLLABLE_MAP)) {
    const src = resolvedSources[sym];
    if (!src) continue;
    const dst = resolve(phonicsDir, `${outName}.mp3`);
    if (FORCE_REFRESH || !existsSync(dst) || statSync(dst).size < 1000) {
      normalizeAudio(src, dst);
      updatedCount += 1;
    }
  }

  // Always refresh all 23 initials under v5 smooth envelope
  for (const [outName, sym] of Object.entries(INITIAL_BURST_MAP)) {
    const src = resolvedSources[sym];
    if (!src) continue;
    normalizeAudio(src, resolve(phonicsDir, `${outName}.mp3`), { shortInitial: true });
    updatedCount += 1;
  }

  if (allResolved) {
    writeFileSync(
      stampFile,
      JSON.stringify(
        {
          version: 5,
          updatedAt: new Date().toISOString(),
          syllables: Object.keys(FULL_SYLLABLE_MAP).length,
          initials: Object.keys(INITIAL_BURST_MAP).length,
        },
        null,
        2
      ),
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

"""原创黏土岛配乐。只在重新编曲时需要 Python、NumPy 和 ffmpeg。"""
import subprocess
from pathlib import Path
import numpy as np

OUT = Path(__file__).resolve().parents[1] / 'games/pinyin-td/public/audio/music'
OUT.mkdir(parents=True, exist_ok=True)
SR = 32000
# 8 首独立主题。每小节 6 或 8 个八分音符，- 为留白，数字为五声音阶级数。
SCORES = {
    'map':       (86, 55, 'bell',  '3565-3 2-1--- 135321 0--12- 3568-5 6-5-3- 232-0- 1--531'),
    'feed_gulu': (98, 60, 'wood',  '1-13--2- 3-5--3-- 2-32-10- 1---0-2- 3-35--6- 5-32-3-- 2---3-2- 1-------'),
    'train':     (116,53, 'reed',  '1-3-53-- 2-2-5--- 3-56-53- 2---0-2- 1-3-53-5 6--58--- 5-32--0- 1-------'),
    'slide':     (82, 57, 'flute', '1---2- 3--5-- 6---5- 3----- 2--12- 3--56- 5---2- 1-----'),
    'hanzi':     (72, 50, 'harp',  '5---3-2- 1-----0- 1-23--5- 3------- 6---5-3- 2-3-1--- 0--12--- 1-------'),
    'count':     (92, 55, 'wood',  '1-2-3- 5--32- 1-3-5- 6----- 5-6-8- 6-5-3- 2--30- 1-----'),
    'shape':     (106,58, 'bell',  '1-5--31- 2-6--52- 3-8-65-- 3---2--- 6-5--36- 5-3--21- 0--12-3- 1-------'),
    'book':      (75, 53, 'bell',  '8--65- 3---5- 6--53- 2----- 5-3-1- 3--21- 0---2- 1-----'),
}
SCALE = [-3, 0, 2, 4, 7, 7, 9, 11, 12, 14]
# 谐波倍数、振幅、衰减秒数
TIMBRE = {
    'bell': [(1, .83, .35), (2, .14, .18), (4.02, .14, .08), (1.004, .13, .48)],
    'wood': [(1, 1, .19), (3.96, .34, .047), (6.05, .09, .026)],
    'harp': [(1, .82, .42), (2, .28, .23), (3, .13, .12), (5, .08, .09)],
    'bass': [(1, .86, .31), (2, .35, .19), (3, .10, .11)],
    'reed': [(1, .74, .29), (2, .27, .21), (3, .16, .19), (1.007, .2, .25)],
    'flute': [(1, .94, .45), (2, .1, .28), (3, .07, .13)],
}


def compose(name, bpm, key, lead, score):
    rng = np.random.default_rng(52)
    bars = score.split()
    beats = len(bars[0])
    step = 30 / bpm
    length = round(32 * beats * step * SR)
    track = np.zeros((length, 2))

    def note(start, midi, instrument, strength, pan=0, sustain=1):
        freq = 440 * 2 ** ((midi - 69) / 12)
        t = np.arange(int(2 * sustain * SR)) / SR
        phase = 2 * np.pi * freq * (t + .00011 * np.sin(29*t) if instrument == 'flute' else t)
        wave = sum(g * np.sin(h*phase) * np.exp(-t/(d*sustain)) for h,g,d in TIMBRE[instrument])
        attack = .045 if instrument == 'flute' else .017 if instrument in ('reed','bass') else .004
        wave *= (1 - np.exp(-t/attack)) * np.minimum(1, (t[-1]-t)*30)
        at = round(start * step * SR)
        idx = (at + np.arange(len(t))) % length
        track[idx] += wave[:, None] * strength * np.sqrt([1-pan, 1+pan])

    for bar in range(32):
        phrase, i = divmod(bar, 8)
        pos = bar * beats
        # 主奏、应答、疏奏、再现
        motif = bars[i] if phrase != 1 else bars[[2,3,0,1,6,5,4,7][i]]
        root = key + [0, -5, -3, -7, -3, 0, -5, 0][i]
        note(pos, root-12, 'bass', .48, -.05)
        if name in ('train', 'shape', 'feed_gulu', 'count'):
            note(pos + beats/2, root-5, 'bass', .26, -.08, .68)
        for j in ([1, 3, 5] if beats == 6 else [2, 5, 6]):
            if phrase == 2 and j > 3:
                continue
            n = 3 if i in (2, 4) else 4
            note(pos+j+.026, root + (7 if j % 3 else n), 'harp', .23, -.36, .76)
            if name == 'train':
                note(pos+j, key+6, 'wood', .17, .15, .22)
        for j, digit in enumerate(motif):
            if digit == '-' or (phrase == 2 and j%2 and j != 3):
                continue
            pitch = key + 12 + SCALE[int(digit)]
            instrument = lead if phrase != 2 else ('harp' if lead != 'harp' else 'flute')
            note(pos+j, pitch, instrument, .75 if j == 0 else .57, .18, .84 if j else 1.08)
            if phrase == 3 and j == 0 and i%2 == 0:
                note(pos+j+.06, pitch+12, 'bell', .13, -.42)
        if i in (1, 3, 5) and phrase in (1, 3):
            note(pos+beats-1, key+19, 'wood', .32, -.51)
    mix = track.copy()
    for j in range(25):
        delay = int(SR * (.04 + .013*j + .01*rng.random()))
        mix += np.roll(track[:, ::-1], delay, axis=0)*rng.uniform(-.10,.10,(1,2))*np.exp(-j*.085)
    mix *= .068/np.sqrt(np.mean(mix**2))
    assert np.max(abs(mix)) < .97
    subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(SR),'-ac','2','-i','pipe:0',
                    '-b:a','112k',str(OUT / (name+'.mp3'))],input=mix.astype('<f4').tobytes(),check=True)
    print(name, round(length/SR, 2), flush=True)


if __name__ == '__main__':
    for scene, params in SCORES.items():
        compose(scene, *params)

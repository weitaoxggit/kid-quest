import fs from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PlayClock } from '../ui/RestReminder';
import { readingTone, ReadingBuffer } from '../input/Reading';
import { VoiceBridge } from '../input/VoiceBridge';
import { VoicePlayer } from './Voice';
import lines from './lines.json';

describe('V5.2 离线音频与播放顺序', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('每句角色台词、报数和八个场景的音乐都有本地素材', () => {
    const check = (id: string) => expect(fs.statSync('public/audio/' + id + '.mp3').size).toBeGreaterThan(2000);
    for (const [key, group] of Object.entries(lines)) {
      group.text.forEach((_, i) => check('v52/' + key + '_' + i));
    }
    for (let n = 1; n <= 10; n++) check('v52/num_' + n);
    for (const id of ['map','train','feed_gulu','slide','shape','hanzi','count','book']) check('music/' + id);
  });

  it('同一事件相邻两句有变化', () => {
    const player = new VoicePlayer('/');
    let last = player.line('yum');
    for (let i = 0; i < 20; i++) {
      const next = player.line('yum');
      expect(next.path).not.toBe(last.path);
      last = next;
    }
  });

  it('长引导等待 ended，追加报数不抢音，静音清空待播队列', async () => {
    vi.useFakeTimers();
    const urls: string[] = [];
    const pause = vi.fn();
    let end: () => void;
    vi.stubGlobal('Audio', class {
      duration = 14;
      ended = false;
      onended?: () => void;
      onloadedmetadata?: () => void;
      pause = pause;
      constructor(src: string) { urls.push(src); }
      play() {
        this.onloadedmetadata?.();
        end = () => { this.ended = true; this.onended?.(); };
        return Promise.resolve();
      }
    });
    const player = new VoicePlayer('/');
    const played = player.play('intro.mp3');
    void player.append([{path: '1.mp3', fallback: ''}, {path: '2.mp3', fallback: ''}]);
    await vi.advanceTimersByTimeAsync(12000);
    expect(urls).toEqual(['/audio/intro.mp3']);
    expect(player.isPlaying).toBe(true);
    end!();
    await vi.advanceTimersByTimeAsync(0);
    expect(pause).not.toHaveBeenCalled();
    expect(urls[urls.length - 1]).toBe('/audio/1.mp3');
    player.setSoundOn(false);
    await played;
    expect(pause).toHaveBeenCalledOnce();
    expect(urls).toHaveLength(2);
    expect(player.isPlaying).toBe(false);
  });
});

describe('前台游玩计时', () => {
  it.each([10, 15, 20, 30])('%i 分钟，后台不计时，正播音时顺延，继续后重新累计', minutes => {
    const clock = new PlayClock();
    const limit = minutes * 60000;
    expect(clock.step(limit, minutes, false, true)).toBe(false);
    expect(clock.step(limit - 1, minutes, true, true)).toBe(false);
    expect(clock.step(1, minutes, true, false)).toBe(false);
    expect(clock.step(1, minutes, true, true)).toBe(true);
    expect(clock.step(1, minutes, true, true)).toBe(false);
  });
});

describe('本地跟读', () => {
  const frame = (hz: number) => Float32Array.from({length: 640}, (_, i) => 0.2 * Math.sin(2 * Math.PI * i * hz / 16000));
  it('音高轨迹分辨四个方向，静音与短噪声不判定', () => {
    expect(readingTone([262,260,261,260,260,262].map(frame))).toBe(1);
    expect(readingTone([170,179,186,212,230,255].map(frame))).toBe(2);
    expect(readingTone([202,183,155,154,180,220].map(frame))).toBe(3);
    expect(readingTone([280,260,220,200,170,152].map(frame))).toBe(4);
    expect(readingTone([frame(230)])).toBeNull();
    expect(readingTone(Array(10).fill(frame(0)))).toBeNull();
  });

  it('只收集有声片段，句尾静音不计入声调', () => {
    const buffer = new ReadingBuffer();
    for (let i = 0; i < 9; i++) expect(buffer.push(frame(0))).toBeNull();
    for (let i = 0; i < 8; i++) expect(buffer.push(frame(200))).toBeNull();
    for (let i = 0; i < 7; i++) expect(buffer.push(frame(0))).toBeNull();
    expect(buffer.push(frame(0))).toHaveLength(8);
    expect(buffer.push(frame(0))).toBeNull();
  });

  it('大音量不能代替目标词匹配', () => {
    const onVoiceMatch = vi.fn();
    const bridge = new VoiceBridge({
      onStatusChange: vi.fn(), onVoiceMatch, onTone: vi.fn(),
      getToneTarget: () => undefined, canListen: () => true,
      getCandidates: () => [{ token: 'apple', aliases: ['苹果'] }],
    });
    expect(bridge.injectSyntheticVoice(1)).toBe(false);
    expect(bridge.injectSyntheticVoice(1, '香蕉')).toBe(false);
    expect(bridge.injectSyntheticVoice(0.1, '苹果')).toBe(true);
    expect(onVoiceMatch).toHaveBeenCalledOnce();
    bridge.stop();
  });
});

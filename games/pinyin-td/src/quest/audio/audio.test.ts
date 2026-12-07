import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { CURRICULUM_LEVELS } from '../core/CurriculumRegistry';
import { AudioDirector, resolveAudioPaths } from './AudioDirector';
import { AUDIO_MANIFEST } from './audio-manifest';
import { VoiceAsrBridge, matchSpokenText } from '../input/VoiceAsrBridge';

describe('matchSpokenText', () => {
  it('matches exact Chinese, homophones, and English words tolerantly', () => {
    expect(matchSpokenText('妈妈', ['bā', 'mā', 'pā'])).toBe(1);
    expect(matchSpokenText('清水', ['明', '清', '李'])).toBe(1);
    expect(matchSpokenText('Cat!', ['dog', 'cat', 'sun'])).toBe(1);
    expect(matchSpokenText('一二三', ['1', '3', '5'])).toBe(0);
    expect(matchSpokenText('无关文本', ['cat', 'dog'])).toBe(-1);
  });

  it('handles empty or punctuation-only transcripts and candidates safely', () => {
    expect(matchSpokenText('！？ ', ['cat', 'dog'])).toBe(-1);
    expect(matchSpokenText('cat', ['', 'cat'])).toBe(1);
  });
});

describe('AudioDirector path resolution & controls', () => {
  it('resolves phonics, quest-tts, and tts-v3 via zero-404 manifest', () => {
    expect(resolveAudioPaths('./', 'phonics_py_ma1')).toEqual(['./audio/phonics/py_ma1.mp3']);
    expect(resolveAudioPaths('/app', 'phonics_en_cat')).toEqual(['/app/audio/phonics/en_cat.mp3']);
    expect(resolveAudioPaths('./', 'guide_slice')).toEqual(['./audio/tts-quest/guide_slice.mp3']);
    expect(resolveAudioPaths('./', 'q_name_cat')).toEqual(['./audio/tts-v3/q_name_cat.mp3']);
    expect(resolveAudioPaths('./', 'non_existent_id')).toEqual([]);
  });

  it('has every curriculum and core UI audio file present on disk', () => {
    const required = new Set<string>(['hi', 'pick', 'yay', 'oops']);
    for (const lvl of CURRICULUM_LEVELS) {
      for (const item of lvl.items) {
        required.add(item.promptAudioId);
        required.add(item.targetAudioId);
      }
    }
    const pubDir = resolve(process.cwd(), 'public');
    for (const id of required) {
      const rel = AUDIO_MANIFEST[id];
      expect(rel, `missing manifest entry for ${id}`).toBeTruthy();
      expect(existsSync(resolve(pubDir, rel)), `missing audio file on disk: ${rel}`).toBe(true);
    }
  });

  it('respects soundOn=false without throwing when WebAudio is absent', () => {
    const dir = new AudioDirector('./');
    dir.setSoundOn(false);
    const spy = vi.fn();
    dir.onVoiceEvent(spy);
    dir.playVoice('hi', '你好');
    dir.playTarget('q_name_cat', 'cat');
    dir.playSfx('tap');
    expect(spy).not.toHaveBeenCalled();
    dir.destroy();
  });

  it('supports VoiceAsrBridge availability check safely when WebSocket is missing', async () => {
    const origWs = globalThis.WebSocket;
    vi.stubGlobal('WebSocket', undefined);
    try {
      const bridge = new VoiceAsrBridge();
      await expect(bridge.isAvailable(50)).resolves.toBe(false);
      bridge.stop();
    } finally {
      vi.stubGlobal('WebSocket', origWs);
    }
  });
});

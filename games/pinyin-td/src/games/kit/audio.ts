import Phaser from 'phaser';
import { loadSave } from './save';

/** 预生成 TTS 音频的访问路径（受 Vite base 影响） */
export function ttsPath(id: string): string {
  return `${import.meta.env.BASE_URL}audio/tts/${id}.wav`;
}

/** 预加载一组 TTS 音频，key 约定为 `tts-<id>` */
export function preloadTts(scene: Phaser.Scene, ids: string[]): void {
  for (const id of ids) {
    const key = `tts-${id}`;
    if (!scene.cache.audio.exists(key)) {
      scene.load.audio(key, ttsPath(id));
    }
  }
}

/** 播放一条 TTS；关闭语音时不播。返回是否播放。 */
export function playTts(scene: Phaser.Scene, id: string): boolean {
  const save = loadSave();
  if (!save.settings.voiceOn) return false;
  const key = `tts-${id}`;
  if (!scene.cache.audio.exists(key)) return false;
  scene.sound.play(key, { volume: 1 });
  return true;
}

export function playSfx(scene: Phaser.Scene, key: string, volume = 0.6): void {
  if (scene.cache.audio.exists(key)) scene.sound.play(key, { volume });
}

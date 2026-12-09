/**
 * Phaser 场景内的语音入口。
 *
 * 统一走 DOM 层 voice.ts 的队列：
 * - 大厅/引导/答题不会"两套语音同时响"；
 * - 神经网络音色 + wav/系统语音降级只维护一份；
 * - 场景暂停时不自动停，需要时由场景显式调用 stopVoice。
 */
import Phaser from 'phaser';
import { speak, preloadVoice, stopVoice } from '@/app/voice';

/** 预生成 TTS 音频的访问路径（受 Vite base 影响） */
export function ttsPath(id: string): string {
  return `${import.meta.env.BASE_URL}audio/tts-v2/${id}.mp3`;
}

/** 预加载一组 TTS；DOM Audio 走浏览器缓存，这里只做提示性预取 */
export function preloadTts(_scene: Phaser.Scene, ids: string[]): void {
  preloadVoice(ids);
}

/** 播放一条 TTS；关闭语音时不播。返回是否播放。 */
export function playTts(_scene: Phaser.Scene, id: string, priority = 1): boolean {
  speak(id, { priority });
  return true;
}

export function stopSceneVoice(): void {
  stopVoice();
}

export function playSfx(scene: Phaser.Scene, key: string, volume = 0.6): void {
  if (scene.cache.audio.exists(key)) scene.sound.play(key, { volume });
}

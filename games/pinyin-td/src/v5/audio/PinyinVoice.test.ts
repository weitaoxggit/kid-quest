import { afterEach, describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { pinyinSource, preferredVoice, saveVoice } from './PinyinVoice';
import m01 from '../balloon/m01.json';
import { marked, parsePinyin } from '../balloon/pinyin';

describe('地图拼音音色', () => {
  afterEach(() => saveVoice('original'));
  it('记住偏好，缺音不拼凑文件路径', () => {
    saveVoice('m01');
    expect(preferredVoice()).toBe('m01');
    expect(pinyinSource('m01','ma3')).toBe('balloon/m01/ma3.wav');
    expect(pinyinSource('m01','ong1')).toBeUndefined();
    expect(pinyinSource('m01','../voice')).toBeUndefined();
    expect(pinyinSource('original','a1')).toBe('audio/phonics/py_a1.mp3');
    expect(pinyinSource('female','ma3')).toBeUndefined();
  });
  it('真人音色的全部拼音对应本地 WAV 和有效的参考曲线', () => {
    for (const [key, data] of Object.entries(m01)) {
      const [first,last,points] = data as [number,number,number[]];
      expect(existsSync('public/' + pinyinSource('m01',key)),key).toBe(true);
      const base = key.slice(0,-1), tone = Number(key.slice(-1));
      expect(parsePinyin(marked(base,tone)), key).toEqual({base,tone});
      expect(first).toBeLessThan(last);
      expect(points.length).toBeGreaterThanOrEqual(7);
      if (tone === 3) {
        expect(Math.min(...points)).toBeLessThanOrEqual(-1.4);
        expect(points[points.length-1]-Math.min(...points)).toBeGreaterThanOrEqual(1.6);
      }
    }
    expect(Object.keys(m01)).toHaveLength(1110);
    for (const key of ['a','ma','ba','tu','ni','hao']) {
      for (let tone=1; tone<=4; tone++) expect(pinyinSource('m01', key + tone)).toBeTruthy();
    }
  });
});

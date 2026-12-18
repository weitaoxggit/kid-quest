import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { marked, parsePinyin } from './pinyin';
import catalog from './catalog.json';
import guide from './guide.json';
import { courses, lessonVoice } from './courses';

describe('声调热气球的拼音与音库', () => {
  it('每组四站都有同一位老师的示范，缺音时整组切换', () => {
    for (const { stops } of courses) {
      expect(stops).toHaveLength(4);
      for (const { key, picture, word } of stops) {
        expect(catalog.ai).toContain(key);
        if (picture) expect(existsSync('public/assets/v5/fluent/' + picture + '.png')).toBe(true);
        if (word) expect(guide).toContain(word);
      }
    }
    const ma = courses.find(course => course.name === 'ma')!;
    expect(lessonVoice(ma, 'm01')).toBe('m01');
    expect(lessonVoice(ma, 'female')).toBe('ai');
    expect(lessonVoice(ma, 'original')).toBe('ai'); // 原版缺少 mā。
    const ba = courses.find(course => course.name === 'ba')!;
    expect(lessonVoice(ba, 'original')).toBe('original');
  });

  it('兼容带调拼音、数字、ü 的常见键盘写法和分解字符', () => {
    for (const raw of ['nǚ', 'nü3', 'nv3', 'NU:3', 'nǚ'.normalize('NFD')]) {
      expect(parsePinyin(raw)).toEqual({ base: 'nv', tone: 3 });
    }
    expect(parsePinyin('ma')).toEqual({ base: 'ma', tone: 0 });
    expect(parsePinyin('mǎ')).toEqual(parsePinyin(' ma3 '));
    expect(parsePinyin('jv2')).toEqual(parsePinyin('jú'));
    for (const [base, text] of [
      ['shui', 'shuǐ'],
      ['niu', 'niǔ'],
      ['xiao', 'xiǎo'],
      ['gou', 'gǒu'],
      ['lv', 'lǚ'],
    ]) {
      expect(marked(base, 3)).toBe(text);
    }
  });

  it('拒绝错误标调、重复标调、多音节和无声调对应的输入', () => {
    for (const raw of ['mǎ4', 'mǎ3', 'hǎǒ', 'shǔi', 'ma0', 'ma5', 'ma11', 'ni3 hao3', '马', '../ma3', '']) {
      expect(parsePinyin(raw)).toBeNull();
    }
  });

  it('全部音库可由拼音反查文件，原版选课完整，已知错配的 ong 不进入音库', () => {
    for (const [bank, keys] of Object.entries(catalog)) {
      expect(new Set(keys).size).toBe(keys.length);
      expect(keys).not.toContain('ong1');
      for (const key of keys) {
        const file = bank === 'original' ? 'audio/phonics/py_' + key : 'balloon/' + bank + '/' + key;
        expect(existsSync('public/' + file + '.mp3'), file).toBe(true);
        const base = key.slice(0, -1),
          tone = Number(key.slice(-1));
        expect(parsePinyin(marked(base, tone))).toEqual({ base, tone });
      }
      for (const id of ['ba1', 'ma4']) expect(keys).toContain(id);
    }
    for (const base of ['a', 'o', 'e', 'i', 'u', 'v', 'ba', 'tu']) {
      for (let tone = 1; tone <= 4; tone++) expect(catalog.original).toContain(base + tone);
    }
    expect(catalog.original).toContain('ma3');
    for (const bank of [catalog.female, catalog.male]) expect(bank).not.toContain('ma3');
  });
});

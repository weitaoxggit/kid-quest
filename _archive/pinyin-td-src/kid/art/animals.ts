/**
 * 7 只动物卡：来自 Scratch 3.0 官方角色库（CC BY-SA 2.0）。
 * 统一以 <img> 引用矢量 SVG，颜色、线条与豆豆 Pico 同一套语言。
 */
export interface Animal {
  id: string;
  name: string;
  sound: string;
  art: string;
}

const BASE = import.meta.env.BASE_URL;

function art(id: string): string {
  return `<img class="animal-art" src="${BASE}assets/images/animals/${id}.svg" alt="" draggable="false">`;
}

export const ANIMALS: Animal[] = [
  { id: 'dog', name: '小狗', sound: '汪汪', art: art('dog') },
  { id: 'cat', name: '小猫', sound: '喵喵', art: art('cat') },
  { id: 'rabbit', name: '小兔', sound: '吱吱', art: art('rabbit') },
  { id: 'duck', name: '小鸭', sound: '嘎嘎', art: art('duck') },
  { id: 'fish', name: '小鱼', sound: '咕噜', art: art('fish') },
  { id: 'frog', name: '青蛙', sound: '呱呱', art: art('frog') },
  { id: 'bear', name: '小熊', sound: '嗷呜', art: art('bear') },
];

export function animalById(id: string): Animal | undefined {
  return ANIMALS.find((a) => a.id === id);
}

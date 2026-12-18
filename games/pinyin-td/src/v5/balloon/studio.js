import { marked, parsePinyin } from './pinyin.ts';

const $ = (id) => document.getElementById(id);
const names = {
  ai: ['豆豆老师', '豆包童声 · 和开场同声'],
  original: ['原版录音', '游戏原声'],
  female: ['合成女声', 'CEDICT · 女声'],
  male: ['合成男声', 'CEDICT · 男声'],
  m01: ['真人 M01', '社科院 · 男声'],
  local: ['本地导入', '单音节录音'],
};
const voiceKey = (bank, key) => (bank === 'original' ? key : bank + '/' + key);

export function setupStudio({ sounds, stop, audition, begin, current }) {
  const dialog = $('studio'),
    input = $('syllable');
  const toneButtons = [1, 2, 3, 4].map((t) => {
    const button = document.createElement('button');
    button.onclick = () => setInput(marked(parsePinyin(input.value).base, t));
    $('tones').append(button);
    return button;
  });
  const sources = Object.keys(names);
  const versions = sources.map((bank) => {
    const button = document.createElement('button');
    button.append(names[bank][0], document.createElement('small'));
    button.onclick = () => {
      selection = bank;
      update();
    };
    $('versions').append(button);
    return button;
  });
  let selection,
    pending,
    approved,
    request = 0;
  let imported = 0;
  const info = (text) => {
    $('advice').textContent = text;
  };

  function cancelPreview() {
    request++;
    stop();
    approved = null;
    $('previewLabel').textContent = '试听';
    $('startPractice').disabled = true;
  }

  function update() {
    cancelPreview();
    const item = parsePinyin(input.value);
    const key = item?.tone ? item.base + item.tone : '';
    const available = (bank) => !!key && !!sounds[voiceKey(bank, key)];
    $('activeTarget').textContent = key ? marked(item.base, item.tone) : '';
    toneButtons.forEach((button, i) => {
      button.disabled = !item;
      button.textContent = item ? marked(item.base, i + 1) : ['一声', '二声', '三声', '四声'][i];
      button.setAttribute('aria-pressed', String(item?.tone === i + 1));
    });
    versions.forEach((button, i) => {
      const bank = sources[i];
      button.disabled = !available(bank);
      button.setAttribute('aria-pressed', String(bank === selection && available(bank)));
      button.lastChild.textContent =
        bank === 'local' && !imported ? '未导入' : key && button.disabled ? '暂无此音' : names[bank][1];
    });
    pending = available(selection) ? { ...item, id: voiceKey(selection, key), bank: selection } : null;
    $('preview').disabled = !pending;
    if (!item) info('一次输入一个音节，如 mǎ、ma3 或 nv3。暂时只练一至四声。');
    else if (!key) info('点上方带声调的拼音，选一个音来练。');
    else if (!sources.some(available))
      info('当前音库没有这个读音。请检查拼音、试试上面的例子，或导入对应录音。');
    else if (!pending) info('请点选一种有此读音的语料版本。');
    else
      info(
        '试听' +
          names[selection][0] +
          '的 ' +
          marked(item.base, item.tone) +
          '。系统只检查声调走向，字音需要家长听辨。'
      );
  }
  function setInput(text) {
    input.value = text;
    update();
  }
  function close() {
    cancelPreview();
    dialog.close();
  }
  $('openStudio').onclick = () => {
    const { bank, reading } = current();
    selection = bank;
    setInput(reading);
    dialog.showModal();
    input.select();
  };
  $('studioClose').onclick = close;
  dialog.oncancel = (e) => {
    e.preventDefault();
    close();
  };
  input.oninput = update;
  for (const button of $('tryThese').querySelectorAll('button')) {
    button.onclick = () => setInput(button.textContent);
  }

  $('preview').onclick = async () => {
    if (!pending) return;
    cancelPreview();
    const ticket = request,
      candidate = pending;
    $('previewLabel').textContent = '试听中';
    $('preview').disabled = true;
    info('请听字音和声调。');
    const ok = await audition(candidate).catch(() => false);
    if (ticket !== request) return;
    $('previewLabel').textContent = '再听';
    $('preview').disabled = false;
    if (!ok) {
      info('音频播放失败或声调走向不清晰。请检查录音或选择其他版本。');
      return;
    }
    approved = candidate;
    $('startPractice').disabled = false;
    info('如果字音清楚、声调正确，点“确认并练习”。也可以换一个版本试听。');
  };
  $('startPractice').onclick = () => {
    if (!approved || pending !== approved) return;
    const item = approved;
    close();
    begin({ ...item, label: names[item.bank][0] });
  };
  $('upload').onclick = () => $('files').click();
  $('files').onchange = (e) => {
    let first = '',
      added = 0;
    const files = e.target.files;
    for (const file of files) {
      if (!/\.(wav|mp3)$/i.test(file.name) || !file.size || file.size > 1024 * 1024) continue;
      const stem = file.name.replace(/\.[^.]+$/, '');
      const item = parsePinyin(stem.replace(/^m\d{2}_\d{4}_[^_]+_/i, ''));
      if (!item?.tone) continue;
      const id = voiceKey('local', item.base + item.tone);
      if (sounds[id]) continue;
      sounds[id] = URL.createObjectURL(file);
      first ||= marked(item.base, item.tone);
      added++;
    }
    imported += added;
    $('fileHint').textContent =
      '本关已导入 ' +
      imported +
      ' 条，本次跳过 ' +
      (files.length - added) +
      ' 条。文件名如 ma3.wav，每音一个文件，最大 1 MB。离开本关后清空。';
    e.target.value = '';
    if (added) {
      selection = 'local';
      const active = parsePinyin(input.value);
      setInput(active?.tone && sounds[voiceKey('local', active.base + active.tone)] ? input.value : first);
    } else update();
  };
  return () => {
    if (dialog.open) update();
  };
}

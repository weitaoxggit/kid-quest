/** 只累计前台游玩时间。到点后等本次读音和拖动结束。 */
export class PlayClock {
  private elapsed = 0;

  step(ms: number, minutes: number, playing: boolean, safeToPause: boolean): boolean {
    if (!playing) return false;
    this.elapsed += ms;
    if (this.elapsed < minutes * 60000 || !safeToPause) return false;
    this.reset();
    return true;
  }

  reset(): void {
    this.elapsed = 0;
  }
}

export function makeRestDialog(root: HTMLElement, base: string, onResume: () => void): HTMLDialogElement {
  const dialog = document.createElement('dialog');
  dialog.className = 'rest-dialog';
  dialog.setAttribute('aria-label', '和豆豆一起休息，眨眨眼，看看远处');
  dialog.innerHTML = `
    <div class="rest-sky">
      <img class="rest-fox" src="${base}assets/v5/clay/doudou_clay.png" alt="">
      <div class="rest-cloud" aria-hidden="true"><i></i><i></i></div>
    </div>
    <button aria-label="休息好了，继续玩" autofocus>
      <img src="${base}assets/v5/clay/btn_replay.png" alt="">
    </button>`;
  dialog.querySelector<HTMLElement>('.rest-sky')!.style.backgroundImage = `url("${base}assets/v5/clay/bg_picnic.webp")`;
  // 原生 close 事件会晚一帧才触发，立即恢复画布以免吞掉下一次点击。
  const resume = () => {
    if (!dialog.open) return;
    dialog.close();
    onResume();
  };
  dialog.querySelector('button')!.onclick = resume;
  dialog.oncancel = (event) => {
    event.preventDefault();
    resume();
  };
  root.appendChild(dialog);
  return dialog;
}

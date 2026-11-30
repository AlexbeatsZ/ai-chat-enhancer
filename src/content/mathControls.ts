import { copyMathTex } from './clipboard';

/** Formula controls consume the original TeX on the owning host, never SVG text. */
export function mathCopyButton(tex: string): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'alr-copy-button';
  button.textContent = '复制公式';
  button.setAttribute('aria-label', '复制公式 TeX');
  button.addEventListener('mousedown', event => { event.preventDefault(); event.stopPropagation(); });
  button.addEventListener('click', event => {
    event.preventDefault(); event.stopPropagation();
    void copyMathTex(tex).then(() => {
      button.textContent = '已复制';
    }, () => { button.textContent = '复制失败，请重试'; });
  });
  return button;
}

/** SVG paths have no selectable text rectangles; highlight their complete source owner. */
export function updateMathSelection(): void {
  const selection = document.getSelection();
  for (const host of document.querySelectorAll('alr-math')) {
    let selected = false;
    if (selection && !selection.isCollapsed) for (let index = 0; index < selection.rangeCount; index++) {
      if (selection.getRangeAt(index).intersectsNode(host)) { selected = true; break; }
    }
    host.toggleAttribute('data-alr-selected', selected);
  }
}

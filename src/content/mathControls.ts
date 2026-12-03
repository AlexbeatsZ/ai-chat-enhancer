import { copyMathTex, wrapTex } from './clipboard';

/** Read the owning formula's original TeX at click time, including after a streaming update. */
export function mathCopyButton(source: () => string | null, display = true): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'alr-copy-button';
  button.setAttribute('aria-label', '复制公式 TeX');
  button.title = '复制公式 TeX';
  let reset: ReturnType<typeof setTimeout> | undefined;
  const feedback = (state: 'copied' | 'error', label: string) => {
    clearTimeout(reset);
    button.dataset.copyState = state;
    button.setAttribute('aria-label', label);
    button.title = label;
    reset = setTimeout(() => {
      delete button.dataset.copyState;
      button.setAttribute('aria-label', '复制公式 TeX');
      button.title = '复制公式 TeX';
    }, 1800);
  };
  button.addEventListener('mousedown', event => { event.preventDefault(); event.stopPropagation(); });
  button.addEventListener('click', event => {
    event.preventDefault(); event.stopPropagation();
    const raw = source();
    const tex = raw ? wrapTex(raw, display) : '';
    if (!tex) return;
    void copyMathTex(tex).then(
      () => feedback('copied', '已复制'),
      () => feedback('error', '复制失败，请重试'),
    );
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

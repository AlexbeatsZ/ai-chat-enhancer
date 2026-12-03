import { copyMathTex, rawTex, wrapTex } from './clipboard';

/** Read the owning formula's original TeX at click time, including after a streaming update. */
export function mathCopyButton(source: () => string | null, display = true, format: 'wrapped' | 'raw' = 'wrapped'): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'alr-copy-button';
  button.dataset.copyFormat = format;
  const label = format === 'raw' ? '复制纯 TeX 源码' : '复制公式（带定界符）';
  button.setAttribute('aria-label', label);
  button.title = label;
  let reset: ReturnType<typeof setTimeout> | undefined;
  const feedback = (state: 'copied' | 'error', message: string) => {
    clearTimeout(reset);
    button.dataset.copyState = state;
    button.setAttribute('aria-label', message);
    button.title = message;
    reset = setTimeout(() => {
      delete button.dataset.copyState;
      button.setAttribute('aria-label', label);
      button.title = label;
    }, 1800);
  };
  button.addEventListener('mousedown', event => { event.preventDefault(); event.stopPropagation(); });
  button.addEventListener('click', event => {
    event.preventDefault(); event.stopPropagation();
    const raw = source();
    const tex = raw ? (format === 'raw' ? rawTex(raw) : wrapTex(raw, display)) : '';
    if (!tex) return;
    void copyMathTex(tex).then(
      () => feedback('copied', '已复制'),
      () => feedback('error', '复制失败，请重试'),
    );
  });
  return button;
}

export function mathCopyButtons(source: () => string | null): HTMLButtonElement[] {
  return [mathCopyButton(source), mathCopyButton(source, true, 'raw')];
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

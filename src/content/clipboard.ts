/** Format TeX with standard LaTeX delimiters: \[...\] for display, \(...\) for inline. */
export function wrapTex(tex: string, display: boolean): string {
  const body = tex.trim();
  if (!body) return '';
  if ((body.startsWith('\\[') && body.endsWith('\\]')) || (body.startsWith('\\(') && body.endsWith('\\)'))) {
    return body;
  }
  return display ? `\\[${body}\\]` : `\\(${body}\\)`;
}

/** Remove one complete outer math delimiter pair, preserving the TeX body. */
export function rawTex(tex: string): string {
  const body = tex.trim();
  for (const [open, close] of [['\\[', '\\]'], ['\\(', '\\)'], ['$$', '$$'], ['$', '$']]) {
    if (body.length >= open.length + close.length && body.startsWith(open) && body.endsWith(close)) {
      return body.slice(open.length, -close.length).trim();
    }
  }
  return body;
}

/** Use the page API when available, then the user-activated native copy path.
 * Embedded browsers may deny navigator.clipboard while still allowing a normal
 * copy command. No userscript grants or host permissions are expanded here.
 */
export async function copyMathTex(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    return;
  } catch {
    const focused = document.activeElement;
    const control = focused instanceof HTMLInputElement || focused instanceof HTMLTextAreaElement ? focused : null;
    const controlSelection = control && control.selectionStart !== null
      ? [control.selectionStart, control.selectionEnd!, control.selectionDirection!] as const : null;
    const selection = document.getSelection();
    const ranges = selection ? Array.from({ length: selection.rangeCount }, (_, i) => selection.getRangeAt(i).cloneRange()) : [];
    const textarea = document.createElement('textarea');
    textarea.value = text; textarea.readOnly = true; textarea.tabIndex = -1;
    textarea.setAttribute('aria-hidden', 'true');
    textarea.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;font-size:16px';
    let copied = false;
    try {
      document.body.append(textarea);
      // Keep formula-selection handlers from substituting an earlier selection.
      selection?.removeAllRanges();
      textarea.focus({ preventScroll: true }); textarea.select();
      copied = document.execCommand('copy');
    } finally {
      textarea.remove();
      if (focused instanceof HTMLElement && focused.isConnected) focused.focus({ preventScroll: true });
      if (control?.isConnected && controlSelection) control.setSelectionRange(...controlSelection);
      if (selection) {
        selection.removeAllRanges();
        for (const range of ranges) selection.addRange(range);
      }
    }
    if (!copied) throw new Error('Clipboard write failed');
  }
}

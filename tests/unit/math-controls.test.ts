// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest';
import { wrapTex } from '../../src/content/clipboard';
import { mathCopyButton, updateMathSelection } from '../../src/content/mathControls';

beforeEach(() => { vi.restoreAllMocks(); document.body.replaceChildren(); document.getSelection()?.removeAllRanges(); });

it('wraps display and inline TeX with standard LaTeX delimiters without double wrapping', () => {
  expect(wrapTex('x + 1', false)).toBe('\\(x + 1\\)');
  expect(wrapTex('a = b', true)).toBe('\\[a = b\\]');
  expect(wrapTex('\\[a = b\\]', true)).toBe('\\[a = b\\]');
  expect(wrapTex('\\(x + 1\\)', false)).toBe('\\(x + 1\\)');
  expect(wrapTex('   ', true)).toBe('');
});

it('copies the complete original aligned/mhchem source wrapped in \\[...\\] without visual or accessibility text', async () => {
  const tex = String.raw`\begin{aligned}\Delta G=t_-[&\mu_{\ce{H+},1}+\mu_{\ce{Cl-},1}\\&-\mu_{\ce{H+},2}-\mu_{\ce{Cl-},2}]\end{aligned}`;
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  const host = document.createElement('alr-math');
  host.textContent = 'duplicate glyphs';
  const button = mathCopyButton(() => tex); host.append(button); document.body.append(host);
  button.click(); await vi.waitFor(() => expect(button.getAttribute('aria-label')).toBe('已复制'));
  expect(writeText).toHaveBeenCalledExactlyOnceWith(`\\[${tex}\\]`);
  expect(button.textContent).toBe('');
});

it('shows selection on the full formula host and clears it when the range moves away', () => {
  document.body.innerHTML = '<p>before<alr-math><svg></svg><span class="alr-copy">source</span></alr-math>after</p>';
  const host = document.querySelector('alr-math')!;
  const range = document.createRange(); range.selectNode(host);
  document.getSelection()!.addRange(range); updateMathSelection();
  expect(host.hasAttribute('data-alr-selected')).toBe(true);
  document.getSelection()!.collapse(document.querySelector('p')!.firstChild, 1); updateMathSelection();
  expect(host.hasAttribute('data-alr-selected')).toBe(false);
});

it('copies when the page clipboard permission is denied, preserving the focused input selection', async () => {
  const writeText = vi.fn().mockRejectedValue(new DOMException('Denied', 'NotAllowedError'));
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  const host = document.createElement('alr-math'); host.textContent = 'selected formula';
  const input = document.createElement('input'); input.value = 'keep selection';
  document.body.append(host, input); input.focus(); input.setSelectionRange(2, 7, 'backward');
  const execute = vi.fn(() => {
    expect(document.activeElement).toBeInstanceOf(HTMLTextAreaElement);
    expect((document.activeElement as HTMLTextAreaElement).value).toBe('\\[x_{1}+x_{2}\\]');
    expect(document.getSelection()!.isCollapsed).toBe(true);
    return true;
  });
  Object.defineProperty(document, 'execCommand', { configurable: true, value: execute });
  const button = mathCopyButton(() => 'x_{1}+x_{2}'); host.append(button); button.click();
  await vi.waitFor(() => expect(button.dataset.copyState).toBe('copied'));
  expect(execute).toHaveBeenCalledExactlyOnceWith('copy');
  expect(document.activeElement).toBe(input);
  expect([input.selectionStart, input.selectionEnd, input.selectionDirection]).toEqual([2, 7, 'backward']);
  expect(document.querySelector('textarea')).toBeNull();
});

it('restores the page selection after the fallback copy', async () => {
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
  Object.defineProperty(document, 'execCommand', { configurable: true, value: vi.fn(() => true) });
  const paragraph = document.createElement('p'); paragraph.textContent = 'keep selected text'; document.body.append(paragraph);
  const range = document.createRange(); range.selectNodeContents(paragraph); document.getSelection()!.addRange(range);
  const button = mathCopyButton(() => 'x'); document.body.append(button); button.click();
  await vi.waitFor(() => expect(button.dataset.copyState).toBe('copied'));
  expect(document.getSelection()!.toString()).toBe('keep selected text');
});

it.each(['missing', 'rejected'])('reports failure when both clipboard routes fail (%s API)', async mode => {
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: mode === 'missing' ? undefined : {
    writeText: vi.fn().mockRejectedValue(new DOMException('Denied', 'NotAllowedError')),
  } });
  Object.defineProperty(document, 'execCommand', { configurable: true, value: vi.fn(() => false) });
  const button = mathCopyButton(() => 'x'); document.body.append(button); button.click();
  await vi.waitFor(() => expect(button.getAttribute('aria-label')).toBe('复制失败，请重试'));
  expect(document.querySelector('textarea')).toBeNull();
});

// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest';
import { mathCopyButton, updateMathSelection } from '../../src/content/mathControls';

beforeEach(() => { document.body.replaceChildren(); document.getSelection()?.removeAllRanges(); });

it('copies the complete original aligned/mhchem source without visual or accessibility text', async () => {
  const tex = String.raw`\begin{aligned}\Delta G=t_-[&\mu_{\ce{H+},1}+\mu_{\ce{Cl-},1}\\&-\mu_{\ce{H+},2}-\mu_{\ce{Cl-},2}]\end{aligned}`;
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  const host = document.createElement('alr-math');
  host.textContent = 'duplicate glyphs';
  const button = mathCopyButton(tex); host.append(button); document.body.append(host);
  button.click(); await Promise.resolve();
  expect(writeText).toHaveBeenCalledExactlyOnceWith(tex);
  expect(button.textContent).toBe('已复制');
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

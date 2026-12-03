// E2E for the USERSCRIPT build: real Chromium, SIMULATED ChatGPT pages at https://chatgpt.com/
// (Playwright interception), the built dist-userscript/*.user.js injected with a GM_* shim that
// stands in for Tampermonkey. Font requests to jsDelivr / GitHub raw are intercepted and served
// from userscript/fonts/ so the test is offline and can simulate failures. Tampermonkey itself is
// NOT exercised here.
//
// Usage: pnpm build:userscript && node tests/e2e/run-userscript-e2e.mjs [--headed]
import { chromium } from 'playwright';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as F from '../fixtures/chatgpt-page.mjs';
import * as S from '../fixtures/sites-page.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const headed = process.argv.includes('--headed');
const outDir = process.env.ALR_TEST_OUTPUT_DIR || path.join(root, 'test-results');
fs.mkdirSync(outDir, { recursive: true });
const script = fs.readFileSync(path.join(root, 'dist-userscript/chatgpt-advanced-latex-renderer.user.js'), 'utf8');
const version = /@version\s+(\S+)/.exec(script)[1];

const turns = [
  F.assistantTurn(0, [
    F.para(`能斯特方程 ${F.inlineMath('E=E^\\circ-\\frac{RT}{nF}\\ln Q')}`),
    F.blockMath('\\ce{Fe^{3+} + e- -> Fe^{2+}}'),
    F.blockMath('\\ce{A <=> B}'),
    F.blockMath('\\bra{\\psi}\\ket{\\phi}=\\braket{\\psi|\\phi}'),
    // glyphs outside the bundled base font -> dynamic ranges fetched as verified JSON
    F.blockMath('\\ce{X} \\mathfrak{g}\\ \\mathscr{F}\\ \\mathbb{R}^n\\ \\upalpha\\ \\leftrightarrows'),
    F.para(F.text('原文 $E=h\\nu$，售价 $5 到 $10。')),
    F.latexCodeBlock('% 半反应\n\\ce{MnO4^- + 8H+ + 5e- -> Mn^2+ + 4H2O}\n\n\\pu{-285.8 kJ mol-1}'),
    F.codeBlock('s = "$x^2$"'),
  ]),
];
const copyTex = String.raw`\begin{aligned}\Delta G=t_-\big[&\mu_{\ce{H+},1}+\mu_{\ce{Cl-},1}\\&-\mu_{\ce{H+},2}-\mu_{\ce{Cl-},2}\big]\end{aligned}`;
turns.push(F.assistantTurn(1, [F.blockMath(copyTex)]));
const nativeTex = String.raw`\int_0^1 x\,dx=\frac12`;
const coordinationTex = String.raw`\ce{[ML\_{\mathit n}]^{q}}`;
const modernFormula = (tex, display) => `<span role="math" data-math-source="${tex}" data-math-display="${display}"${display ? ' style="display:block"' : ''}><span class="katex">${tex}</span></span>`;
turns.push(F.assistantTurn(2, [F.blockMath(nativeTex), F.blockMath(coordinationTex), modernFormula('x^4', true), modernFormula('x^5', false)]));
const pageHtml = F.page(turns);

// GM_* shim: values persisted in the page's localStorage so reloads keep settings and font cache.
const shim = `
(() => {
  const P = 'gm:';
  window.GM_getValue = (k, d) => { const v = localStorage.getItem(P + k); return v === null ? d : JSON.parse(v); };
  window.GM_setValue = (k, v) => localStorage.setItem(P + k, JSON.stringify(v));
  window.GM_deleteValue = (k) => localStorage.removeItem(P + k);
  window.GM_listValues = () => Object.keys(localStorage).filter((k) => k.startsWith(P)).map((k) => k.slice(P.length));
  window.GM_addStyle = (css) => document.head.appendChild(Object.assign(document.createElement('style'), { textContent: css }));
  window.__menu = {};
  window.GM_registerMenuCommand = (name, fn) => { window.__menu[name] = fn; };
  window.__gmFetches = [];
  window.GM_xmlhttpRequest = (d) => {
    window.__gmFetches.push(d.url);
    fetch(d.url).then(async (r) => d.onload({ status: r.status, responseText: await r.text() })).catch(() => d.onerror && d.onerror());
  };
})();
`;

const results = [];
let ctx;
let fontMode = 'ok'; // ok | jsdelivr-down | tampered
let denyClipboardWrite = false;
const external = [];

function assert(c, m) {
  if (!c) throw new Error(m);
}
const eq = (a, b, m) => assert(JSON.stringify(a) === JSON.stringify(b), `${m}: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`);

async function setup() {
  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'alr-us-'));
  const exe = process.env.CHROMIUM_PATH || findChromium();
  ctx = await chromium.launchPersistentContext(userDir, {
    ...(exe ? { executablePath: exe } : { channel: 'chromium' }),
    headless: !headed,
    viewport: { width: 1100, height: 900 },
  });
  await ctx.route('**/*', (route) => {
    const url = new URL(route.request().url());
    const fontMatch = /\/userscript\/fonts\/([\w-]+\.json)$/.exec(url.pathname);
    if ((url.hostname === 'cdn.jsdelivr.net' || url.hostname === 'raw.githubusercontent.com') && fontMatch) {
      assert(url.href.includes(`v${version}`), `font URL not pinned to v${version}: ${url.href}`);
      if (fontMode === 'jsdelivr-down' && url.hostname === 'cdn.jsdelivr.net') return route.fulfill({ status: 503, body: 'down' });
      let body = fs.readFileSync(path.join(root, 'userscript/fonts', fontMatch[1]), 'utf8');
      if (fontMode === 'tampered' && url.hostname === 'cdn.jsdelivr.net') body = body.replace('"p":"', '"p":"M0 0L9 9');
      return route.fulfill({ status: 200, body, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' } });
    }
    if (url.hostname === 'gemini.google.com') {
      if (url.pathname.startsWith('/__fixture/')) return route.fulfill({ status: 404, body: '' });
      // Google properties enforce Trusted Types: innerHTML with a string throws in page scripts.
      return route.fulfill({ status: 200, body: S.gemini(), headers: { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': "require-trusted-types-for 'script'" } });
    }
    if (url.hostname === 'chatgpt.com') {
      if (url.pathname.startsWith('/__fixture/')) return route.fulfill({ status: 404, body: '' });
      return route.fulfill({ status: 200, body: pageHtml, headers: {
        'content-type': 'text/html; charset=utf-8',
        ...(denyClipboardWrite ? { 'permissions-policy': 'clipboard-write=()' } : {}),
      } });
    }
    external.push(url.href);
    return route.abort();
  });
}

async function open({ clear = true, preset } = {}) {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('   [pageerror]', e.message));
  await page.goto('https://chatgpt.com/');
  if (clear) await page.evaluate(() => localStorage.clear());
  if (preset) await page.evaluate(preset);
  await page.addScriptTag({ content: shim + '\n' + script });
  return page;
}

async function settle(page, ms = 1500) {
  await page.waitForTimeout(ms);
  let last = -1;
  for (let i = 0; i < 40; i++) {
    const n = await page.evaluate(() => document.querySelectorAll('alr-math, [data-alr-hidden], [data-alr-state]').length);
    if (n === last) return;
    last = n;
    await page.waitForTimeout(250);
  }
}

async function waitForDynamicFonts(page) {
  await page.evaluate(() => {
    const source = [...document.querySelectorAll('annotation')].find(el => el.textContent.includes('\\mathfrak{g}'));
    source?.closest('.katex-display')?.scrollIntoView({ block: 'center' });
  });
  await page.waitForFunction(() => [...document.querySelectorAll('alr-math')].some(
    el => el.dataset.alrTex?.includes('\\mathfrak{g}') && el.querySelector('svg'),
  ));
}

const inspect = (page) =>
  page.evaluate(() => ({
    alrTex: [...document.querySelectorAll('alr-math')].map((m) => m.getAttribute('data-alr-tex')),
    codeblockLines: document.querySelectorAll('alr-math[data-alr-src="codeblock"] alr-text.alr-line mjx-container').length,
    visibleRed: [...document.querySelectorAll('.katex')].filter((k) => k.getClientRects().length && k.querySelector('[mathcolor="#cc0000"]')).length,
    missingGlyphs: [...document.querySelectorAll('alr-math svg text')].filter((t) => !t.textContent || /[-]/.test(t.textContent)).length,
    errors: [...document.querySelectorAll('[data-alr-state="error"]')].map((e) => e.getAttribute('data-alr-error')),
    text: document.getElementById('thread').innerText,
    code: document.querySelector('.cm-content').textContent,
    runtime: document.documentElement.getAttribute('data-alr-runtime'),
    fetches: window.__gmFetches,
  }));

async function test(name, fn) {
  const t0 = Date.now();
  fontMode = 'ok';
  denyClipboardWrite = false;
  try {
    await fn();
    results.push({ name, ok: true });
    console.log(`✓ ${name} (${Date.now() - t0} ms)`);
  } catch (e) {
    results.push({ name, ok: false, error: e.message });
    console.log(`✗ ${name}\n   ${e.message}`);
  } finally {
    for (const p of ctx.pages()) if (p.url().startsWith('https://')) await p.close().catch(() => {});
  }
}

await setup();
console.log(`userscript v${version} (${(script.length / 1024 / 1024).toFixed(2)} MiB)\n`);

await test('renders like the extension: \\ce, physics, raw $...$, ```latex preview; code and currency untouched', async () => {
  const page = await open();
  await page.waitForFunction((sources) => sources.every(tex =>
    [...document.querySelectorAll('alr-math')].some(el => el.dataset.alrTex === tex && el.querySelector('svg'))),
    ['\\ce{Fe^{3+} + e- -> Fe^{2+}}', '\\ce{A <=> B}', '\\bra{\\psi}\\ket{\\phi}=\\braket{\\psi|\\phi}', 'E=h\\nu']);
  await waitForDynamicFonts(page);
  await page.locator('alr-math[data-alr-src="codeblock"] alr-text.alr-line mjx-container').last().waitFor({ state: 'attached' });
  const r = await inspect(page);
  eq(r.runtime, 'userscript', 'runtime marker');
  eq(await page.locator('alr-math[data-alr-display="inline"] .alr-copy-button').count(), 0, 'inline math has no copy button');
  await page.waitForFunction(() => [...document.querySelectorAll('alr-math[data-alr-display="block"]')]
    .every(el => el.querySelector(':scope > .alr-copy-button')));
  const displayButtons = await page.locator('alr-math[data-alr-display="block"]').evaluateAll(formulas =>
    formulas.map(formula => formula.querySelectorAll(':scope > .alr-copy-button').length));
  assert(displayButtons.length > 0 && displayButtons.every(count => count === 2), 'each rendered display formula owns wrapped and raw copy buttons');
  for (const t of ['\\ce{Fe^{3+} + e- -> Fe^{2+}}', '\\ce{A <=> B}', '\\bra{\\psi}\\ket{\\phi}=\\braket{\\psi|\\phi}', 'E=h\\nu']) assert(r.alrTex.includes(t), `missing ${t}: ${JSON.stringify(r.alrTex)}`);
  eq(r.codeblockLines, 2, '```latex preview lines');
  eq(r.visibleRed, 0, 'visible red KaTeX');
  eq(r.missingGlyphs, 0, 'missing glyphs');
  eq(r.errors, [], 'errors');
  assert(r.text.includes('售价 $5 到 $10'), 'currency changed');
  eq(r.code, 's = "$x^2$"', 'code block');
  assert(r.fetches.length > 0 && r.fetches.every((u) => u.startsWith('https://cdn.jsdelivr.net/')), `fonts from jsDelivr: ${r.fetches}`);
  await page.screenshot({ path: path.join(outDir, 'userscript.png'), fullPage: true });
});

await test('font cache: a reload renders with no network', async () => {
  let page = await open();
  await waitForDynamicFonts(page);
  await settle(page);
  await page.close();
  page = await open({ clear: false });
  await waitForDynamicFonts(page);
  await settle(page);
  const r = await inspect(page);
  eq(r.fetches, [], 'font requests after reload');
  assert(r.alrTex.includes('\\ce{A <=> B}'), 'rendered from cache');
  eq(r.missingGlyphs, 0, 'missing glyphs');
});

await test('one userscript copies prose, a Markdown table and display TeX to the system clipboard', async () => {
  const page = await open();
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.evaluate(() => {
    const turn = document.querySelector('[data-content-search-unit-key]');
    const body = document.createElement('div');
    body.dataset.markdownTextStyle = 'assistant-message';
    body.innerHTML = '<p>Opening</p><table><tr><th>Name</th><th>Value</th></tr><tr><td>A</td><td><span data-math-source="x">glyph</span></td></tr></table><p>Closing</p>' +
      '<p><span data-math-display="true" data-math-source="y^2">glyph</span></p>';
    turn.append(body);
    const range = document.createRange();
    range.selectNodeContents(body);
    const selection = getSelection();
    selection.removeAllRanges(); selection.addRange(range);
  });
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+c' : 'Control+c');
  eq(await page.evaluate(() => navigator.clipboard.readText()),
    'Opening\n\n| Name | Value |\n| --- | --- |\n| A | \\(x\\) |\n\nClosing\n\\[y^2\\]',
    'mixed selection copies one complete table and one source per formula');
});

await test('formula selection and copy controls preserve full aligned/mhchem TeX', async () => {
  const page = await open(); await settle(page);
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  const formula = page.locator('alr-math').filter({ has: page.locator('.alr-copy', { hasText: '\\Delta G=' }) });
  await formula.hover();
  await formula.getByRole('button', { name: '复制公式（带定界符）' }).click();
  eq(await page.evaluate(() => navigator.clipboard.readText()), `\\[${copyTex}\\]`, 'button copies original body wrapped in \\[...\\]');
  const box = await formula.boundingBox();
  await page.mouse.move(box.x + 4, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width - 4, box.y + box.height / 2, { steps: 12 });
  await page.mouse.up();
  await page.waitForFunction(() => document.querySelector('alr-math[data-alr-selected]'));
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+c' : 'Control+c');
  eq((await page.evaluate(() => navigator.clipboard.readText())).trim(), `\\[${copyTex}\\]`, 'actual mouse selection copy');
  await formula.evaluate(host => {
    const range = document.createRange(); range.selectNode(host);
    const selection = getSelection(); selection.removeAllRanges(); selection.addRange(range);
  });
  await page.waitForFunction(() => document.querySelector('alr-math[data-alr-selected]'));
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+c' : 'Control+c');
  eq((await page.evaluate(() => navigator.clipboard.readText())).trim(), `\\[${copyTex}\\]`, 'actual selection copy');
  await page.screenshot({ path: path.join(outDir, 'formula-selection-copy.png'), fullPage: true });
  if (process.env.ALR_COPY_FIX_SCRIPT) {
    await page.addScriptTag({ content: fs.readFileSync(process.env.ALR_COPY_FIX_SCRIPT, 'utf8') });
    // Copy Fix's reply path and the renderer's selection path have different owners.
    await page.evaluate(() => {
      const turn = document.querySelector('alr-math[data-alr-selected]').closest('[data-content-search-unit-key]');
      const button = document.createElement('button'); button.dataset.testid = 'copy-turn-action-button'; turn.append(button);
    });
    await page.locator('[data-testid="copy-turn-action-button"]').click();
    eq((await page.evaluate(() => navigator.clipboard.readText())).trim(), `\\[${copyTex}\\]`, 'Copy Fix reply path with renderer');
  }
});

await test('native and enhanced display formulas show a copy icon on hover and retain their original TeX', async () => {
  const page = await open();
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  const turn = page.locator('[data-content-search-unit-key^="fallback-turn-2:"]');
  const native = turn.locator('.katex-display[data-alr-native-copy]');
  const enhanced = turn.locator('alr-math[data-alr-display="block"]');
  const modern = turn.locator('[data-math-display="true"][data-alr-native-copy]');
  await enhanced.locator('svg').waitFor();
  eq(await native.count(), 1, 'native KaTeX remains visible in compat mode');
  eq(await turn.locator('[data-alr-state="error"]').count(), 0, 'symbolic coordination complex rendered');
  eq(await enhanced.getAttribute('data-alr-tex'), coordinationTex, 'rendering keeps original TeX for copy');
  eq(await page.locator('.katex:not(.katex-display *) > .alr-copy-button, [data-math-display="false"] > .alr-copy-button').count(), 0, 'native inline formulas have no button');
  const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
  for (const [formula, tex] of [[native, nativeTex], [enhanced, coordinationTex], [modern, 'x^4']]) {
    const button = formula.locator(':scope > .alr-copy-button[data-copy-format="wrapped"]');
    const rawButton = formula.locator(':scope > .alr-copy-button[data-copy-format="raw"]');
    const style = () => button.evaluate(el => [getComputedStyle(el).opacity, getComputedStyle(el).pointerEvents]);
    await page.mouse.move(0, 0);
    eq(await style(), ['0', 'none'], 'idle icon is invisible and does not intercept clicks');
    await formula.hover();
    eq(await style(), ['1', 'auto'], 'hover reveals icon');
    eq(await button.textContent(), '', 'compact icon has no visible label');
    const box = await button.boundingBox();
    eq([box.width, box.height], [20, 20], 'small icon control');
    await button.click();
    await button.locator('xpath=self::*[@data-copy-state="copied"]').waitFor();
    eq(await clipboard(), `\\[${tex}\\]`, 'icon copies the original TeX wrapped in \\[...\\]');
    const rawBox = await rawButton.boundingBox();
    assert(rawBox.x >= box.x + box.width, 'copy buttons do not overlap');
    await rawButton.click();
    await rawButton.locator('xpath=self::*[@data-copy-state="copied"]').waitFor();
    eq(await clipboard(), tex, 'source icon copies the complete original TeX without delimiters');
  }
  await turn.locator('[data-math-display="false"]').click({ modifiers: ['Alt'] });
  eq(await clipboard(), '\\(x^5\\)', 'Alt+click on inline formula wraps in \\(...\\)');
  // Reuse the native DOM node as a streamed update would. The button must read the new source.
  await native.locator('annotation').evaluate(el => { el.textContent = 'x^3'; });
  await native.hover();
  const nativeButton = native.locator(':scope > .alr-copy-button[data-copy-format="wrapped"]');
  eq(await native.locator(':scope > .alr-copy-button').count(), 2, 'rescan does not duplicate controls');
  await nativeButton.click();
  eq(await clipboard(), '\\[x^3\\]', 'the button reads the current native source wrapped in \\[...\\]');
  await native.locator(':scope > .alr-copy-button[data-copy-format="raw"]').click();
  eq(await clipboard(), 'x^3', 'the raw button also reads the updated source');
  await formulaScreenshot(page, turn);
});

await test('formula button and Alt+click copy with page clipboard writes denied by policy', async () => {
  denyClipboardWrite = true;
  const page = await open(); await settle(page);
  await ctx.grantPermissions(['clipboard-read']);
  if (process.env.ALR_COPY_FIX_SCRIPT) await page.addScriptTag({ content: fs.readFileSync(process.env.ALR_COPY_FIX_SCRIPT, 'utf8') });
  const denied = await page.evaluate(async () => {
    try { await navigator.clipboard.writeText('must not write'); return false; }
    catch (error) { return error.name === 'NotAllowedError'; }
  });
  assert(denied, 'page clipboard API must really be denied');
  const formula = page.locator('alr-math').filter({ has: page.locator('.alr-copy', { hasText: '\\Delta G=' }) });
  // Keep a real formula selection alive; the fallback must not copy its helper
  // text or let the page copy-tex handler duplicate it.
  await formula.evaluate(host => {
    const range = document.createRange(); range.selectNode(host);
    const selection = getSelection(); selection.removeAllRanges(); selection.addRange(range);
  });
  const before = await page.evaluate(() => getSelection().toString());
  await formula.hover();
  await formula.getByRole('button', { name: '复制公式（带定界符）' }).click();
  await formula.locator('.alr-copy-button[data-copy-state="copied"]').waitFor();
  eq(await page.evaluate(() => navigator.clipboard.readText()), `\\[${copyTex}\\]`, 'fallback button real clipboard');
  eq(await page.evaluate(() => getSelection().toString()), before, 'selection restored');
  await formula.getByRole('button', { name: '复制纯 TeX 源码' }).click();
  eq(await page.evaluate(() => navigator.clipboard.readText()), copyTex, 'fallback raw button real clipboard');
  eq(await page.evaluate(() => getSelection().toString()), before, 'raw fallback restores selection');
  await formula.locator('.alr-copy').click({ modifiers: ['Alt'] });
  eq(await page.evaluate(() => navigator.clipboard.readText()), `\\[${copyTex}\\]`, 'fallback Alt-click real clipboard');
  eq(await page.locator('textarea[aria-hidden="true"]').count(), 0, 'temporary textarea removed');
  await page.screenshot({ path: path.join(outDir, 'clipboard-write-denied.png') });
});

async function formulaScreenshot(page, turn) {
  await turn.locator('[data-alr-native-copy]').first().hover();
  await turn.screenshot({ path: path.join(outDir, 'formula-copy-buttons.png') });
}

await test('jsDelivr down -> GitHub raw fallback', async () => {
  fontMode = 'jsdelivr-down';
  const page = await open();
  await waitForDynamicFonts(page);
  await settle(page, 2500);
  const r = await inspect(page);
  assert(r.fetches.some((u) => u.startsWith('https://raw.githubusercontent.com/')), 'fell back to GitHub raw');
  eq(r.missingGlyphs, 0, 'missing glyphs');
  eq(r.errors, [], 'errors');
});

await test('tampered font data from jsDelivr is rejected (SHA-256) and replaced from GitHub raw', async () => {
  fontMode = 'tampered';
  const page = await open();
  await waitForDynamicFonts(page);
  await settle(page, 2500);
  const r = await inspect(page);
  assert(r.fetches.some((u) => u.startsWith('https://raw.githubusercontent.com/')), 'used the second source');
  const cachedOk = await page.evaluate(async () => {
    const keys = Object.keys(localStorage).filter((k) => k.startsWith('gm:font:'));
    for (const k of keys) {
      const text = JSON.parse(localStorage.getItem(k));
      const hash = k.split(':').pop();
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
      const hex = [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
      if (hex !== hash) return false;
    }
    return keys.length > 0;
  });
  eq(cachedOk, true, 'only verified data is cached');
  eq(r.missingGlyphs, 0, 'missing glyphs');
});

await test('settings panel from the menu: mode switch, disable restores the page', async () => {
  const page = await open();
  await settle(page);
  const served = await page.evaluate(() => document.getElementById('thread').innerHTML);
  await page.evaluate(() => window.__menu['⚙ Advanced LaTeX 设置']());
  await page.waitForTimeout(500);
  const panel = await page.evaluate(() => {
    const host = document.querySelector('alr-panel-host');
    const sr = host?.shadowRoot;
    return { open: !!sr, status: sr?.querySelector('#engine-text')?.textContent, flavor: sr?.querySelector('#flavor')?.textContent };
  });
  assert(panel.open, 'panel opened');
  assert(/MathJax .* 已就绪/.test(panel.status), `panel status: ${panel.status}`);
  assert(panel.flavor.includes('油猴脚本'), `flavor: ${panel.flavor}`);
  await page.screenshot({ path: path.join(outDir, 'userscript-panel.png') });
  // switch to full mode in the panel
  await page.evaluate(() => {
    const r = document.querySelector('alr-panel-host').shadowRoot.querySelector('input[name=mode][value=full]');
    r.checked = true;
    r.dispatchEvent(new Event('change'));
  });
  await settle(page);
  const full = await page.evaluate(() => [...document.querySelectorAll('.katex')].filter((k) => k.getClientRects().length).length);
  eq(full, 0, 'no visible KaTeX in full mode');
  // disable via the menu toggle
  await page.evaluate(() => window.__menu['⏻ 启用 / 关闭 Advanced LaTeX']());
  await page.waitForTimeout(800);
  const after = await page.evaluate(() => document.getElementById('thread').innerHTML);
  eq(after === served || after.replace(/\s+/g, '') === served.replace(/\s+/g, ''), false, 'sanity: served snapshot was taken after rendering');
  const restored = await page.evaluate(() => document.querySelectorAll('alr-math, alr-text, [data-alr-hidden], [data-alr-state]').length);
  eq(restored, 0, 'all extension changes removed when disabled');
});

await test('Gemini with Trusted Types: renders, settings panel opens, no TT violations', async () => {
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    window.__csp = [];
    document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(`${e.violatedDirective} ${e.sourceFile}:${e.lineNumber}`));
  });
  await page.goto('https://gemini.google.com/app/1');
  await page.evaluate(() => localStorage.clear());
  // evaluate, not addScriptTag: a script tag's text is itself a Trusted Types sink.
  await page.evaluate(shim + '\n' + script);
  await settle(page);
  const tex = await page.evaluate(() => [...document.querySelectorAll('alr-math')].map((m) => m.getAttribute('data-alr-tex')).sort());
  eq(tex, ['\\ce{A <=> B}', '\\ce{H2O}'], 'upgraded formulas');
  await page.evaluate(() => window.__menu['⚙ Advanced LaTeX 设置']());
  await page.waitForTimeout(800);
  const panel = await page.evaluate(() => {
    const sr = document.querySelector('alr-panel-host')?.shadowRoot;
    return { inputs: sr?.querySelectorAll('input').length ?? 0, site: sr?.querySelector('#site-name')?.textContent, siteRowHidden: sr?.querySelector('#site-row')?.hidden };
  });
  assert(panel.inputs > 10, `panel built (${panel.inputs} inputs)`);
  eq([panel.site, panel.siteRowHidden], ['Gemini', false], 'site row');
  const csp = await page.evaluate(() => window.__csp);
  eq(csp, [], 'CSP / Trusted Types violations');
  eq(errors, [], 'page errors');
});

await test('coexistence: if the extension already claimed the page, the userscript stays idle', async () => {
  const page = await open({ preset: () => document.documentElement.setAttribute('data-alr-runtime', 'extension') });
  await settle(page, 1500);
  const r = await inspect(page);
  eq(r.alrTex, [], 'userscript must not render');
  eq(r.runtime, 'extension', 'marker untouched');
});

await test('no requests except the page and the two pinned font hosts', async () => {
  eq(external, [], 'unexpected hosts');
});

await ctx.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} userscript e2e tests passed`);
process.exit(failed.length ? 1 : 0);

function findChromium() {
  const base = path.join(process.env.LOCALAPPDATA ?? '', 'ms-playwright');
  const dirs = fs.existsSync(base) ? fs.readdirSync(base).filter((d) => /^chromium-\d+$/.test(d)).sort().reverse() : [];
  for (const d of dirs) {
    const p = path.join(base, d, 'chrome-win64', 'chrome.exe');
    if (fs.existsSync(p)) return p;
  }
  return undefined;
}

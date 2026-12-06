// Builds the userscript: dist-userscript/chatgpt-advanced-latex-renderer.user.js (+ .meta.js for
// update checks). The MathJax engine and base font are bundled; dynamic font ranges are JSON in
// userscript/fonts/ (regenerated here and verified against git so the tagged repo serves them).
import { build } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { matchPatterns, SITES } from '../src/sites/sites.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'public/manifest.json'), 'utf8'));
const REPO = 'AlexbeatsZ/ai-chat-enhancer';
const args = process.argv.slice(2);
const options = {};
while (args.length) {
  const key = args.shift(), value = args.shift();
  if (!(key === '--site' && value === 'chatgpt' || key === '--identity' && value === 'legacy') || options[key]) {
    throw new Error('Usage: node scripts/build-userscript.mjs [--site chatgpt] [--identity legacy]');
  }
  options[key] = value;
}
const legacyIdentity = options['--identity'] === 'legacy';
const NAME = legacyIdentity ? 'chatgpt-advanced-latex-renderer' : 'ai-chat-enhancer';
const displayName = legacyIdentity ? 'ChatGPT Advanced LaTeX Renderer' : 'AI Chat Enhancer';
// Localized labels were already "AI Chat Enhancer" in 0.4.0, but managers also
// compare the base name and namespace. Keep a real original-identity update asset.
const IDENTITY_NAMESPACE = `https://github.com/${legacyIdentity ? 'AlexbeatsZ/chatgpt-advanced-latex-renderer' : REPO}`;
// The standalone bridge and this bundle are built from the same published source.
const COPY_FIX_REF = '03cdf846e0fe33dddcd81fd93d830c5d8c605ae2';
const copySource = fs.readFileSync(path.join(root, 'vendor/chatgpt-copy-fix.js'), 'utf8');
const copyScript = copySource.replace(/^\/\/ ==UserScript==[\s\S]*?^\/\/ ==\/UserScript==\s*/m, '').trimEnd();
new vm.Script(copyScript, { filename: 'chatgpt-copy-fix.user.js' });
const copyBanner = [
  '// ChatGPT Markdown/table/diagram copy from tampermonkey-scripts (MIT), ' + COPY_FIX_REF,
  '/*\n' + fs.readFileSync(path.join(root, 'vendor/chatgpt-copy-fix-LICENSE.txt'), 'utf8').trimEnd() + '\n*/',
  "if (location.hostname === 'chatgpt.com' || location.hostname.endsWith('.chatgpt.com') || location.hostname === 'chat.openai.com') {",
  copyScript,
  '}',
].join('\n');
const navigationSource = fs.readFileSync(path.join(root, 'vendor/conversation-navigator.js'), 'utf8').trim();
new vm.Script(navigationSource, { filename: 'conversation-navigator.js' });
const navigationBanner = [
  '// ChatGPT MD3 question navigation, bundled and maintained in AI Chat Enhancer (MIT).',
  '/*\n' + fs.readFileSync(path.join(root, 'vendor/conversation-navigator-LICENSE.txt'), 'utf8').trimEnd() + '\n*/',
  '(function () {',
  navigationSource,
  'startMd3Navigator();',
  '})();',
].join('\n');
const chatgptOnly = options['--site'] === 'chatgpt';
const assetName = NAME + (chatgptOnly ? '.chatgpt' : '');
const outDir = path.join(root, 'dist-userscript');
const latest = `https://github.com/${REPO}/releases/latest/download`;

if (pkg.version !== manifest.version) throw new Error(`package.json ${pkg.version} != manifest.json ${manifest.version}`);

execSync('node scripts/gen-userscript-fonts.mjs', { cwd: root, stdio: 'inherit' });

const allMatches = matchPatterns();
if (JSON.stringify(allMatches) !== JSON.stringify(manifest.content_scripts[0].matches)) {
  throw new Error('public/manifest.json matches differ from src/sites/sites.ts (update the manifest)');
}
const matches = chatgptOnly ? matchPatterns(SITES.filter(site => site.id === 'chatgpt')) : allMatches;

const header = `// ==UserScript==
// @name         ${displayName}
// @name:en      AI Chat Enhancer
// @name:zh-CN   AI Chat Enhancer
// @namespace    ${IDENTITY_NAMESPACE}
// @version      ${pkg.version}
// @description  Enhanced formulas and copying for AI chats, plus a neutral MD3 question sidebar for ChatGPT (dots excluded).
// @description:zh-CN  AI 对话公式和复制增强；整合 ChatGPT 灰色 MD3 提问侧栏，支持图片、搜索、书签和收起，不注册导航快捷键，跳过 dot。
// @author       ${REPO.split('/')[0]}
// @license      MIT
// @homepageURL  https://github.com/${REPO}
// @supportURL   https://github.com/${REPO}/issues
// @downloadURL  ${latest}/${assetName}.user.js
// @updateURL    ${latest}/${assetName}.meta.js
${matches.map((m) => `// @match        ${m}`).join('\n')}
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @grant        GM_listValues
// @grant        GM_addValueChangeListener
// @grant        GM_addStyle
// @grant        GM_registerMenuCommand
// @grant        GM_xmlhttpRequest
// @grant        unsafeWindow
// @connect      cdn.jsdelivr.net
// @connect      raw.githubusercontent.com
// @run-at       document-idle
// @noframes
// ==/UserScript==
`;

await build({
  configFile: false,
  root,
  logLevel: 'warn',
  define: {
    __ALR_VERSION__: JSON.stringify(pkg.version),
    __ALR_REPO__: JSON.stringify(REPO),
  },
  build: {
    outDir,
    emptyOutDir: !chatgptOnly && !legacyIdentity,
    target: 'es2022',
    minify: false, // readable for review; userscript managers cache the parsed script
    lib: { entry: path.join(root, 'src/userscript/main.ts'), formats: ['iife'], name: 'ALRUserscript', fileName: () => `${assetName}.user.js` },
    rollupOptions: { output: { banner: header } },
  },
});

const file = path.join(outDir, `${assetName}.user.js`);
const code = fs.readFileSync(file, 'utf8');
if (!code.startsWith('// ==UserScript==')) throw new Error('header is not at the top of the userscript');
// The copy module serializes a renderer into offline export text. The formula
// runtime must still contain no dynamic code execution.
if (/\bnew Function\(|\beval\(/.test(code)) throw new Error('formula userscript contains eval/new Function');
if (/chrome\.(runtime|storage|tabs)/.test(code)) throw new Error('userscript references chrome.* extension APIs');
const metadataEnd = code.indexOf('// ==/UserScript==') + '// ==/UserScript=='.length;
const combined = code.slice(0, metadataEnd) + '\n' + copyBanner + '\n' + navigationBanner + '\n' + code.slice(metadataEnd);
new vm.Script(combined, { filename: path.basename(file) });
fs.writeFileSync(file, combined);
fs.writeFileSync(path.join(outDir, `${assetName}.meta.js`), header);
console.log(`built ${path.relative(root, file)} (${(code.length / 1024 / 1024).toFixed(2)} MiB)`);

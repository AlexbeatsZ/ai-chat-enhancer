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
const REPO = 'AlexbeatsZ/chatgpt-advanced-latex-renderer';
const NAME = 'chatgpt-advanced-latex-renderer';
// The standalone bridge and this bundle are built from the same published source.
const COPY_FIX_REF = '160d4b561eeb3681274b0aedf578d21c93e6702a';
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
const args = process.argv.slice(2);
if (args.length && (args.length !== 2 || args[0] !== '--site' || args[1] !== 'chatgpt')) {
  throw new Error('Usage: node scripts/build-userscript.mjs [--site chatgpt]');
}
const chatgptOnly = args[1] === 'chatgpt';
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
// @name         ChatGPT Advanced LaTeX Renderer
// @name:zh-CN   AI 对话高级 LaTeX 渲染（ChatGPT · Claude · Gemini · DeepSeek 等，MathJax 4 · mhchem · physics）
// @namespace    https://github.com/${REPO}
// @version      ${pkg.version}
// @description  Local MathJax 4 rendering for ChatGPT, Claude, Gemini, AI Studio, DeepSeek, Grok, Kimi, Doubao, Qwen and other AI chats: mhchem (\\ce, \\pu), physics, AMS environments and custom macros. Font data is fetched on demand from jsDelivr/GitHub and verified with SHA-256.
// @description:zh-CN  用 MathJax 4 增强 ChatGPT、Claude、Gemini、AI Studio、DeepSeek、Grok、Kimi、豆包、通义千问、元宝、智谱等 AI 对话网站的 LaTeX 渲染：化学 \\ce、\\pu，physics 宏包，AMS 环境与自定义宏。字体数据按需从 jsDelivr/GitHub 下载并校验 SHA-256。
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
    emptyOutDir: !chatgptOnly,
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
const combined = code.slice(0, metadataEnd) + '\n' + copyBanner + '\n' + code.slice(metadataEnd);
new vm.Script(combined, { filename: path.basename(file) });
fs.writeFileSync(file, combined);
fs.writeFileSync(path.join(outDir, `${assetName}.meta.js`), header);
console.log(`built ${path.relative(root, file)} (${(code.length / 1024 / 1024).toFixed(2)} MiB)`);

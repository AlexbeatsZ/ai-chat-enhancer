// Validate actual generated metadata and identical runtime bytes, not a second fixture implementation.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { matchPatterns } from '../src/sites/sites.ts';

const run = args => execFileSync(process.execPath, ['scripts/build-userscript.mjs', ...args], { stdio: 'inherit' });
const read = suffix => fs.readFileSync(`dist-userscript/ai-chat-enhancer${suffix}.user.js`, 'utf8');
const metadata = code => {
  const map = {};
  for (const [, name, value] of code.slice(0, code.indexOf('// ==/UserScript==')).matchAll(/^\/\/ @(\S+)\s*(.*)$/gm)) (map[name] ??= []).push(value);
  return map;
};
run([]);
const original = read(''), all = metadata(original);
run(['--site', 'chatgpt']);
assert.equal(read(''), original, 'scoped build must leave default asset unchanged');
const narrow = read('.chatgpt'), scoped = metadata(narrow);
assert.deepEqual(all.match, matchPatterns());
assert.deepEqual(scoped.match, ['https://chatgpt.com/*', 'https://chat.openai.com/*']);
assert.deepEqual(scoped.grant, ['GM_getValue', 'GM_setValue', 'GM_deleteValue', 'GM_listValues', 'GM_addValueChangeListener', 'GM_addStyle', 'GM_registerMenuCommand', 'GM_xmlhttpRequest', 'unsafeWindow']);
assert.deepEqual(scoped.connect, ['cdn.jsdelivr.net', 'raw.githubusercontent.com']);
assert.deepEqual(scoped['run-at'], ['document-idle']);
assert.deepEqual(scoped.noframes, ['']);
for (const field of ['name', 'namespace', 'version', 'grant', 'connect', 'run-at', 'noframes']) assert.deepEqual(scoped[field], all[field], field);
assert.equal(scoped.name[0], 'AI Chat Enhancer', 'canonical base name');
assert.equal(scoped.namespace[0], 'https://github.com/AlexbeatsZ/ai-chat-enhancer');
assert.equal(scoped['name:zh-CN'][0], 'AI Chat Enhancer');
assert.equal(scoped['name:en'][0], 'AI Chat Enhancer');
assert.equal(scoped.downloadURL[0], 'https://github.com/AlexbeatsZ/ai-chat-enhancer/releases/latest/download/ai-chat-enhancer.chatgpt.user.js');
assert.equal(scoped.updateURL[0], 'https://github.com/AlexbeatsZ/ai-chat-enhancer/releases/latest/download/ai-chat-enhancer.chatgpt.meta.js');
const runtime = code => code.slice(code.indexOf('// ==/UserScript==') + '// ==/UserScript=='.length);
assert.equal(runtime(narrow), runtime(original), 'both assets must execute identical runtime bytes');
assert.ok(original.includes(fs.readFileSync('vendor/conversation-navigator.js', 'utf8').trim()), 'navigation is bundled from the maintained source');
assert.equal((runtime(original).match(/function startMd3Navigator\(/g) || []).length, 1, 'one integrated navigation module');
assert.equal(fs.readFileSync('dist-userscript/ai-chat-enhancer.chatgpt.meta.js', 'utf8'), narrow.slice(0, narrow.indexOf('// ==/UserScript==') + '// ==/UserScript=='.length) + '\n');
// These are original identities, rather than renamed copies of the canonical assets.
for (const suffix of ['', '.chatgpt']) {
  run(['--identity', 'legacy', ...(suffix ? ['--site', 'chatgpt'] : [])]);
  const code = fs.readFileSync(`dist-userscript/chatgpt-advanced-latex-renderer${suffix}.user.js`, 'utf8');
  const legacy = metadata(code);
  assert.equal(legacy.name[0], 'ChatGPT Advanced LaTeX Renderer');
  assert.equal(legacy.namespace[0], 'https://github.com/AlexbeatsZ/chatgpt-advanced-latex-renderer');
  assert.equal(legacy['name:zh-CN'][0], 'AI Chat Enhancer');
  assert.equal(legacy.updateURL[0], `https://github.com/AlexbeatsZ/ai-chat-enhancer/releases/latest/download/chatgpt-advanced-latex-renderer${suffix}.meta.js`);
  assert.equal(legacy.downloadURL[0], `https://github.com/AlexbeatsZ/ai-chat-enhancer/releases/latest/download/chatgpt-advanced-latex-renderer${suffix}.user.js`);
  assert.equal(runtime(code), runtime(original), 'original identity has the complete same runtime');
  for (const field of ['grant', 'connect', 'run-at', 'noframes']) assert.deepEqual(legacy[field], all[field], field);
}
assert.equal(read(''), original, 'legacy build does not overwrite canonical asset');
console.log('Default/scoped metadata, permissions, identity, stable update URLs and identical runtime bytes pass.');

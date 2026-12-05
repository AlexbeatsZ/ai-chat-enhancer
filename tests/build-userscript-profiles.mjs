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
assert.equal(scoped.name[0], 'ChatGPT Advanced LaTeX Renderer', 'installed identity is retained');
assert.equal(scoped.namespace[0], 'https://github.com/AlexbeatsZ/chatgpt-advanced-latex-renderer');
assert.equal(scoped['name:zh-CN'][0], 'AI Chat Enhancer');
assert.equal(scoped['name:en'][0], 'AI Chat Enhancer');
assert.equal(scoped.downloadURL[0], 'https://github.com/AlexbeatsZ/ai-chat-enhancer/releases/latest/download/ai-chat-enhancer.chatgpt.user.js');
assert.equal(scoped.updateURL[0], 'https://github.com/AlexbeatsZ/ai-chat-enhancer/releases/latest/download/ai-chat-enhancer.chatgpt.meta.js');
const runtime = code => code.slice(code.indexOf('// ==/UserScript==') + '// ==/UserScript=='.length);
assert.equal(runtime(narrow), runtime(original), 'both assets must execute identical runtime bytes');
assert.equal(fs.readFileSync('dist-userscript/ai-chat-enhancer.chatgpt.meta.js', 'utf8'), narrow.slice(0, narrow.indexOf('// ==/UserScript==') + '// ==/UserScript=='.length) + '\n');
console.log('Default/scoped metadata, permissions, identity, stable update URLs and identical runtime bytes pass.');

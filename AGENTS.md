# AGENTS.md

## Goal
Chrome/Edge MV3 扩展，为 ChatGPT 及 Claude、Gemini、AI Studio、DeepSeek、Grok、Kimi、豆包、千问、元宝、智谱等 AI 对话网站
提供本地 MathJax 4 增强 LaTeX 渲染（mhchem、physics、AMS、自定义宏），另提供共用渲染逻辑的 Tampermonkey / Violentmonkey 脚本（2026-11 用户要求扩展到多站点）。不改 ChatGPT 原始内容、不上传数据。需求原文要点：兼容增强（默认）/完整 MathJax/关闭三态；从 DOM 恢复原始
TeX（annotation 优先，绝不反推）；流式、长对话、内部导航兼容；不破坏代码复制/选择/编辑/表格；构建时打包、无 CDN；
弹出界面含开关、模式、重新渲染、状态与错误、字号、自定义宏。

## Current State

- 2026-12-10: 0.5.5整合Copy Fix3.5.6-local，补齐纯box/text/icon层次图卡片完整导出入口，流式重算避免内外层重复按钮；复制源已固定到发布提交。导航/身份/权限保持。273单元、21导航、20扩展/12油猴e2e、完整导出及CI/Release通过，v0.5.5/11资产公开，八个稳定脚本/metadata逐字核对。不将合成验收认作真实Chrome安装或实页复制成功，本轮日用安装由Shale主任务统一处理。

- 2026-12-09: 0.5.4已正式发布，整合Copy Fix3.5.5-local删除不完整SVG元素白名单，修复marker箭头导致整图失败。273单元、类型、四profile构建、12油猴e2e、专项SVG/js-widget/滑块/再导出及完整CI/Release通过，八个正式稳定下载逐字相同。用户私有样例三图与离线再导出均ready并核对截图，不公开。Mac Chrome同UUID原位更新0.5.4且启用；Mac Shale仍0.5.3，管理界面/快捷键未响应，未强制重启未保存笔记现场。旧笔记/HTML需重新复制，不由宿主改写原文。

- 2026-12-07: 0.5.3 按用户要求删除提问侧栏书签（星标/只看书签/GM书签键启动时清除），导航不再用GM存储。
- 2026-12-07: 0.5.2 修复提问侧栏完全不跳转：ChatGPT 新 `display:contents` turn 包装层被选为根（rect恒0），改为内部提问元素；真实对话识别与跳转已验证，正式包待发布后在 Shale/Chrome 回读。
- 2026-12-06: 0.5.1 修复提问侧栏跳转慢/落点被ChatGPT虚拟列表甩开：估算跳转+等DOM变化+静止确认，跳转期间临时关闭 `overflow-anchor`（原因见导航设计文档）。真实页注入验证0.34–0.8 s；v0.5.1 CI/Release已通过并发布，日用篡改猴安装版待回读。
- 2026-12-06: 0.5.0 整合 ChatGPT 提问导航，源码 `vendor/conversation-navigator.js`，设计见 `docs/design/conversation-navigation.md`；中性灰、264px细长面板、默认30px右侧收起栏，无导航快捷键。只升级ChatGPT导航，dot/SPA排除，其他站公式/复制不受影响。273单元、21导航DOM、20扩展/12油猴/22导航交互及CI/Release全部通过；v0.5.0和12资产已发布，稳定下载验证0.5.0。旧身份由独立metadata构建profile保持；真实篡改猴更新尚未回读。

- 2026-12-06：0.4.2整合CopyFix3.5.4-local，无SVG控件卡片新增完整程序复制，保留图例size/字面背景及SVG原宽度。273单元、双profile构建及12油猴e2e通过；真实Chrome已复现旧版缺入口与实际晶格HTML图例丢失，0.4.2真实Chrome纯控件复制HTML和离线滑块联动通过（0.10→0.25、6.90→6.75/+2.167，0错误）；Mac Shale通过现有Store更新0.4.2，原ID/开关/自动更新/6项GM保持。Chrome管理器曾回读0.4.2启用，旧0.4.0已不见；未验证旧条目GM迁移，不覆盖并行0.5.0工作。

- 2026-12-05: 0.4.1 使用正式基础 @name 与 canonical 仓库 namespace；用户已明确授权手机和平板删除旧脚本后重装，配置可重置。新版已发布，手机/平板均清理重装并在下载接管恢复、Chrome重启后逐项回读通过。
- 2026-12-05 AI Chat Enhancer 0.4.0 已发布于 `AlexbeatsZ/ai-chat-enhancer`，GitHub 历史及旧资产 URL 别名保留。Mac Chrome/OMEN/ROG 均已通过官方管理器更新；Windows 独立 Copy Fix 停用。Mac/OMEN Shale 已用现有 UserscriptStore API 在正常停机后迁移，原 ID/开关/GM 值保持，OMEN 旧 Copy Fix 已移除。手机/平板后续已清理重装0.4.1 canonical 身份；桌面此前验收版本为0.4.0，本次未重复桌面更新。新文件名与稳定安装身份见 docs/design/userscript.md。
- 2026-12-04 v0.3.10已发布（Release469993886/七资产）：公式与整合图形按钮透明继承前景，整合Copy Fix3.5.3-local原生SVG/数学TeX/透明HTML。类型、273单元、双profile构建、CI20扩展及12油猴e2e通过；Mac本机扩展未启动serviceworker的环境失败由CI正式回归补验。Mac Shale0.2.6正式包系统剪贴板/双按钮/混排表格通过，日用经原更新器安装0.3.10并刷新原ChatGPT页；原ID/开关/自动更新/5项GM键保持。其他浏览器安装未代验。
- 2026-12-03 v0.3.9 已正式发布：展示公式提供“带定界符”和“纯 TeX 源码”两个悬停按钮，原生/增强公式共用，行内无按钮；Alt+单击和正文/选区保留定界符。273 单元、20 扩展、12 油猴 e2e、类型和双范围构建通过。Mac Shale 经原更新器安装 0.3.9 且仅保留整合版；实包双按钮系统剪贴板及真实 ChatGPT 图标显示通过。
- 2026-12-03 v0.3.8：用户脚本内嵌 ChatGPT Copy Fix，统一公式显示、回复和选区 Markdown、表格和图形复制。多站与 ChatGPT 窄范围产物身份沿用原 Renderer。DIL 导出用 `unsafeWindow` 读所属组件，Shale 的旧脚本更新需要审阅该授权。独立扩展沿用自己的渲染入口。
- 2026-12-03 v0.3.7：全部公式复制入口（悬停复制按钮、Alt+单击、拖选复制及 `.alr-copy` 辅助源码层）统一使用标准 LaTeX 定界符 `\[...\]`（展示公式）与 `\(...\)`（行内公式），不再裸复制无定界符 TeX 或输出 `$/$$`。本地 typecheck、266 单元、扩展构建、双 profile 资产检查与 11 项 arm64 Chrome 油猴端到端（含 Copy Fix 3.5.1-local 联合）通过；推送 `v0.3.7` 触发 GitHub Release 自动构建并发布全部资产。
- 2026-11-30 v0.3.6 已发布并通过日用 Mac Shale 0.1.118 原更新器安装。补齐 ChatGPT `data-math-display` 宿主。发布 265 单元、20 扩展、11 油猴浏览器及双资产检查通过，正式 URL 返回 0.3.6。日用脚本身份、授权、开关和 GM 值已核对，已打开页面的重新加载未验收。
- 2026-11-29 v0.3.4已正式发布并经Mac Shale0.1.115原更新器安装/刷新页面：仅display创建复制按钮，实际metadata为原两条ChatGPT matches，GM/ID/enabled/autoUpdate/grants/connect保持。发布CI262单元/20扩展/10油猴通过；独立原生包guest在默认拒绝网页clipboard权限时按钮与Alt点击精确TeX已验，不内置到Markdown。
- 2026-11-29 v0.3.4准备：用户明确复制按钮仅展示公式，行内不创建。0.3.3已正式发布并经Mac Shale更新器抓取，原生包隔离guest在默认拒绝clipboard权限时按钮/Alt点击完整TeX通过；034继续独立仓库/metadata交付。
- 2026-11-29 v0.3.3准备：修复网页clipboard权限被拒绝时按钮/Alt点击失败，复用浏览器原生copy回退，不新增GM授权、不更改Shale宿主权限。262单元和10油猴浏览器通过（含真实Permissions-Policy拒绝与双方脚本集成）；待正式Release与更新器抓取，不宣称已安装。此前0.3.2仅显示按钮未验真实剪贴板，不能算复制成功。
- 2026-11-29 v0.3.2已正式发布：258单元、20扩展和9油猴、双profile同源码检查通过。Mac日用Shale0.1.114已通过原生设置安装ChatGPT窄资产，ID/GM/enabled/autoUpdate及原matches/grants/connect均保持，真实ChatGPT已出现复制按钮。0.3.1发布CI拦截题目点击遮挡，无Release资产，标签保留不改写；032行内按钮位于公式上方。
- 默认多站资产/ChatGPT窄资产均由同一构建器生成并发布；仅metadata matches和固定更新资产URL不同，payload相同。不可替用户批准旧030扩站candidate。
- 版本 0.3.0（多站点，2026-11-07 已发布 https://github.com/AlexbeatsZ/chatgpt-advanced-latex-renderer/releases/tag/v0.3.0 ，CI/Release 通过），分支 main，远端公开仓库 https://github.com/AlexbeatsZ/chatgpt-advanced-latex-renderer 。
  CI（`.github/workflows/ci.yml`）每次推送 main 跑 typecheck/单元/扩展与脚本构建/e2e；`release.yml` 在 `v*` 标签上校验版本并发布扩展 zip、`.user.js` 和 `.meta.js`。
- 已实现：KaTeX 失败/偏好命令升级、完整模式、原文公式原位渲染（含题目卡片 label）、```latex 代码块预览失败恢复、
  懒渲染（真实滚动容器为根）、批处理观察器、关闭精确还原、选择复制/Alt+单击复制、弹出界面、调试日志
  （页面控制台 `localStorage.setItem('alr-debug','1')`）。
- 0.3.0：`src/sites/sites.ts` 站点清单（23 个网站）生成 manifest matches 与 `@match`；按网站开关；`data-math-source`（ChatGPT 新版）/
  `data-math`（Gemini）源码恢复；面板不用 innerHTML（Trusted Types）；样式走可构造样式表（CSP）。
  ChatGPT 以外的网站只在模拟页 e2e 验证，选择器来自开源项目 ophel，**未在真实网站逐一验收**。ChatGPT 新版 `data-math-source` 结构也只来自 ophel 的记录，未亲自观察。
- 油猴版：约 1.94 MiB，内置引擎与基础字形；额外字形为固定版本 JSON（40 个区段），下载后校验哈希并缓存，不执行远程代码。两种版本以 DOM 标记互斥。
- 设备：Mac 项目 `/Users/meta/Developer/chatgpt-advanced-latex-renderer`（Mac 无 Playwright 浏览器，e2e 在 OMEN 跑）；
  OMEN 项目 `C:\Users\Meta\Project\Workspaces\chatgpt-latex-renderer`（注意目录名不同），其 Chrome 默认配置以“加载已解压”方式加载该目录的 `dist/`，
  有 Playwright chromium-1208，2026-11-07 已更新到 0.3.0 并构建（Chrome 需在扩展页“重新加载”才会用新 manifest）。
  ROG 2026-11-07 前没有任何安装（Tampermonkey `gcalenpjmijncebpfijmoaglllgpjagf` 里无本脚本、无解压扩展）；已克隆到
  `C:\Users\Meta\Project\Workspaces\chatgpt-advanced-latex-renderer` 并构建 `dist/`，等用户在 Chrome 里加载或从 Release 安装油猴脚本。
- 已知待确认：代码块多行公式改为内联 `display:block` 后未在真实页复看；Edge 未实测；真实 Tampermonkey 未验收。
- 恢复入口：`pnpm install && pnpm build`，Chrome 加载 `dist/`（内容脚本主模块运行时读盘，改代码后刷新页面即可；改 manifest/content.css 需在扩展页重新加载）。

## Active Work
- [待验收] 各新网站真实页面：登录后打开含公式的对话，确认 `data-alr-runtime` 存在、`\ce` 被升级、用户消息未被处理；不对就修 `src/sites/sites.ts`。
- [待验收] 真实 Tampermonkey（ROG）+ 真实网站。
- [待办] Chrome Web Store / Edge Add-ons 上架（需用户的开发者账号）。
- 已完成的历史工作见 `docs/log/`。

## Build / Run / Test
- 导航：`pnpm test:navigator`；构建油猴后 `pnpm test:navigator:browser` 验证完整包。`ACN_OUTPUT_DIR` 指定合成预览/截图输出。
- `pnpm install`；`pnpm build`（vite build + `scripts/check-dist.mjs` 产物检查：无远程导入/eval、预加载依赖为空）。
- `pnpm test`（Vitest：tests/unit）；`pnpm typecheck`。
- `pnpm build:userscript && pnpm test:userscript`：生成字形 JSON/清单与脚本，再运行 GM 垫片 e2e。
- `userscript/fonts/*.json` 和 `src/userscript/fontManifest.ts` 必须提交到版本标签；发布后脚本按该标签请求数据。构建后用 `git diff --exit-code -- userscript/fonts src/userscript/fontManifest.ts` 检查生成结果稳定。
- `pnpm build && pnpm test:e2e`（Playwright，复用本机 `%LOCALAPPDATA%\ms-playwright\chromium-*`，可用 `CHROMIUM_PATH` 指定；
  截图与结果在 `test-results/`）。Mac 上没有 Playwright 浏览器：推临时分支后在 OMEN 用 .ps1 跑（SSH 下可正常加载扩展）。
- 改 `src/sites/sites.ts` 后用 `matchPatterns()` / `originPatterns()` 的输出更新 `public/manifest.json`（单元测试与脚本构建都会校验）。
- 改 `src/dom/*`、`src/content/*` 后必须跑 e2e；改 engine/宏/预处理后跑单元测试（引擎测试是真实 MathJax 编译）。
- 真实页面只读探针：`node tests/real/build-probe.mjs` → 把 `test-results/probe/probe.js` 内容注入页面后 `ALRProbe.run()`。
- `scripts/probe-chatgpt.mjs`（Playwright 打开 chatgpt.com）会被 Cloudflare 人机验证拦截，不能用于自动化；真实页面验证需用户已登录的 Chrome。

## Design docs（修改对应模块前必读）
- [docs/design/conversation-navigation.md](docs/design/conversation-navigation.md)：GPT灰色提问侧栏、收起、图片/虚拟历史、无快捷键和独立导航器迁移。
- [docs/design/chatgpt-dom.md](docs/design/chatgpt-dom.md)：真实 DOM 观察、源码恢复/失败检测、React 安全的 DOM 修改、原位替换、代码块预览、滚动容器。
- [docs/design/mathjax-engine.md](docs/design/mathjax-engine.md)：打包与按需加载、mhchem 字体扩展、宏包冲突策略、兼容模式触发条件。
- [docs/design/sites.md](docs/design/sites.md)：站点清单、选择器退回策略、各网站公式源码标记、CSP/Trusted Types、按网站开关。
- [docs/design/userscript.md](docs/design/userscript.md)：脚本存储、共享界面、字形数据与完整性校验、两种运行时共存和验证边界。

## Durable Lessons
- 对 React 页面不要“隐藏原块 + 克隆”：克隆节点没有 React 事件和后续属性更新（真实题目单选失去反馈）。只改文本节点 `data` 并插入自有节点，记录原值精确还原。
- MathJax 4 的 mhchem 箭头在独立的 `@mathjax/mathjax-mhchem-font-extension` 中，缺失时静默输出空 `<text>`；要用“无缺字形”断言测试。
- MathJax 包优先级数字越小越优先，braket 自带 3 会压过 physics；用 `['braket', 10]`。测试冲突语义时不要用“两种写法输出相同”这种两边都错也会通过的断言。
- ChatGPT 消息在 `.thread-scroll-container` 内滚动；块公式盒 `overflow:auto` 但不滚动。IO 必须以真实滚动容器为根。
- 在 Bash 工具里用 heredoc / `node -e` 写含反斜杠的 TS/正则会被吞掉反斜杠；含 LaTeX 的代码一律用文件编辑工具写。
- 页面自己的复制处理器会克隆选区并忽略 CSS：任何“隐藏原节点 + 显示替代节点”的方案都要接管复制，否则内容重复。
- physics 宏包不只是冲突 `\bra/\qty`，还把 `\ln \sin \exp` 等的 `[...]` 变成幂次；化学动力学的 `\ln[\ce{A}]` 会被误渲染。新增宏包前检查它重定义的所有标准命令。
- `web_accessible_resources.matches` 只能是 `/*` 路径；任何一条非法都会让 Chrome 拒绝加载整个扩展，e2e 只表现为“等不到 service worker”。
- Google 系网站的 Trusted Types 会让页面世界里的 `innerHTML = 字符串` 抛错（油猴脚本），只用 DOM API / `src/ui/html.ts` 构建节点。
- 对 ChatGPT 虚拟列表做程序化跳转时，它的 JS 锚点补偿会与浏览器原生 `overflow-anchor` 叠加，把目标甩开；跳转期间要临时关闭原生锚定，并在确认静止后才算到位。
- 在渲染循环里读取布局（clientWidth/getComputedStyle）会在每次插入后强制整页重排；在快机器上看不出来，必须在大页面、慢机器上测。

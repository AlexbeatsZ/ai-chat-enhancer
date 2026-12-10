# 油猴脚本版本设计

> 修改 `src/userscript/*`、`scripts/gen-userscript-fonts.mjs`、`scripts/build-userscript.mjs` 前先读本文。

## 与扩展共用什么

2026-11-29：同一构建器可用 `node scripts/build-userscript.mjs --site chatgpt` 生成
`dist-userscript/chatgpt-advanced-latex-renderer.chatgpt.user.js` 与 `.chatgpt.meta.js`。
只有 metadata 的 `@match` 限为原 ChatGPT 两个网址，更新/下载 URL 固定为带 `.chatgpt` 的 Release
资产；name/namespace、grants/connect/run-at/noframes 与默认构建相同。运行时代码逐字一致，
没有第二套源码、功能分支或撤销默认多站功能。先构建默认产物，再生成窄范围产物，后者不清空前者。
`node tests/build-userscript-profiles.mjs` 构建双方并检查实际 metadata、身份、权限、稳定 URL、
运行时相同且默认产物未变。Shale 安装 0.2.1 的待审 0.3.0 因网址范围扩展，不能以本轮复制
修复自动批准；统一更新时改用此窄资产，保留现有脚本身份与 GM 值。
Release 工作流运行上述 profile 构建检查，并同时上传默认与 ChatGPT 范围的脚本和 metadata，
确保窄资产中的固定更新 URL 在每次正式发布后都能取得对应文件。
- 完全共用：`src/content/controller.ts`（扫描、渲染、原位替换、懒渲染）、`src/dom/*`、`src/tex/*`、`src/render/engine.ts`、
  设置面板 `src/ui/panel.ts`。
- 平台差异只有三处：
  1. 引擎加载：`Controller` 构造参数 `loadEngine()`。扩展 = 运行时 import `content/engine.js`；脚本 = 已打包，直接 `createDomEngine(cfg, jsonFontLoader)`。
  2. 设置存储：`SettingsStore` 接口。扩展 = `chrome.storage.local`；脚本 = `GM_getValue/GM_setValue`（无 `GM_addValueChangeListener` 时保存后本地直接应用）。
  3. 面板：扩展弹出页通过 `chrome.tabs` 消息；脚本在页面内用 Shadow DOM 打开（油猴菜单“⚙ Advanced LaTeX 设置”），直接调用 controller。

## 字体：数据而非代码
- MathJax 的 40 个动态字形区段原本是调用 `MathJaxNewcmFont.dynamicSetup(...)` 的 ES 模块。构建时
  `gen-userscript-fonts.mjs` 拦截该调用，把参数序列化为 `userscript/fonts/<区段>.json`（共约 9.7 MiB，提交进仓库），
  并生成 `src/userscript/fontManifest.ts`（每个文件的 SHA-256，编译进脚本）。
- 运行时：缓存（`GM_*` 存储，键含哈希）→ jsDelivr `gh/<repo>@v<版本>` → GitHub raw `<repo>/v<版本>`；
  每份数据先校验 SHA-256 再 `JSON.parse` 并调用 `dynamicSetup`。**下载内容从不被执行**；篡改/损坏的数据被拒绝并尝试下一来源；
  校验通过才写缓存，因此首次用到某区段后即可离线。启动时删除不属于当前清单的旧缓存。
- 基础字体（常用拉丁、希腊、运算符、mhchem 箭头）随脚本打包，大多数化学/物理公式不需要任何网络请求。
- URL 固定到发布标签：字体 JSON 必须在该标签的提交中，CI 与 Release 工作流用 `git diff --exit-code` 确认提交的数据与重新生成的一致。

## 与扩展共存
二者在不同隔离环境，看不到对方的全局变量，但共享 DOM：先启动的一方在 `<html data-alr-runtime>` 上声明，
另一方保持空闲（`src/content/runtimeGuard.ts`）。弹出页/面板会显示“本页已由另一版本处理”。

## 已知限制
- Chrome 138+ 的 Tampermonkey（MV3）需要在扩展详情里打开“允许用户脚本”（或开发者模式），否则任何脚本都不运行。
- 首次遇到不在基础字体中的字形时需要联网；jsDelivr 与 GitHub 在国内都可能不稳定（有两级回退与本地缓存）。
- `@downloadURL/@updateURL` 指向 GitHub Releases 的 latest；更新检查依赖能访问 GitHub。
- 测试：`tests/e2e/run-userscript-e2e.mjs` 用 GM_* 垫片代替真实 Tampermonkey；真实 Tampermonkey 下的行为需手动确认。

## 网页剪贴板被拒绝（2026-11-29）

按钮与Alt点击共用content/clipboard.ts：先写navigator.clipboard，拒绝或缺失时转用户激活下的临时textarea与原生copy命令。临时清空DOM选区防止公式copy监听替换当前内容，完成后恢复原焦点、输入选区与DOM选区，清除textarea。失败不显示成功，不增加GM grants，也不要求宿主放宽网页权限。

旧测试先grant clipboard-write，漏掉Shale WebViewer默认拒绝权限的真实路径；新测试用Permissions-Policy明确拒绝该API，实际读回OS剪贴板，并同时加载Copy Fix。脚本继续只在匹配网页执行，通过独立仓库Release和metadata更新URL交付，绝不打包进Shale Markdown渲染器。复用其他项目实现前重新审查本仓库docs/design，不直接复制权限或选区策略。

## 合并 ChatGPT 复制（0.3.8）

0.3.9 沿用同一整合版和固定更新 URL，展示公式提供带定界符和纯源码两个复制按钮。Shale 只保留整合版脚本，删除原独立 Copy Fix 条目；Renderer 身份、设置、GM 值和授权保持。其他浏览器直接安装同一 Release 的 `.user.js`。

两个用户脚本分发范围共享同一份合并代码。在 ChatGPT，内嵌的 Copy Fix 先注册 Markdown 选区复制，随后 Renderer 处理公式显示与公式按钮。选区内的公式写一次，展示与行内分别使用 `\[...\]` 和 `\(...\)`。旧 Copy Fix 与合并版共享网页实例标记，切换完成后可以停用旧条目。

构建读取 `vendor/chatgpt-copy-fix.js`，内容来自发布仓库内已固定的源提交，运行时随脚本一起缓存。DIL 导出用 `unsafeWindow` 读取所属网页组件的 React 属性，因此 Shale 将对原 Renderer 的更新列为待审阅。两种站点范围保留原有身份和更新 URL。合并版的网页范围内运行独立脚本的 SVG 和 DIL 导出逻辑。

## 2026-12-05 项目命名与发布地址

项目及包名为 `ai-chat-enhancer`，显示名为 AI Chat Enhancer，正式文件为 `ai-chat-enhancer.user.js` 和 `ai-chat-enhancer.chatgpt.user.js`。仓库直接从旧名改名，保留所有历史与字体标签。更新/下载/主页/支持和字体地址均指向新仓库。

2026-12-05 用户随后明确允许手机和平板删除旧脚本后重新安装：从 0.4.1 起，基础 `@name` 为 AI Chat Enhancer，`@namespace` 为新仓库 URL。ChromeXt 需先删旧身份，再从 canonical URL 安装；旧 GM 配置允许重置，避免留下两份并行脚本。桌面管理器更新仍以原条目 UUID 为准。现有 GM 键、授权和匹配范围不变。Release 同时提供旧文件名的逐字相同别名，既有更新 URL 经 GitHub 重定向取得新版本后会保存新的 canonical URL。此处是发布路径迁移，不新增旧配置格式读取。复用其他项目之前仍须重新审阅对应 docs/design。

## 2026-12-06 控件导出0.4.2

内嵌Copy Fix3.5.4-local：无SVG控件的最近卡片提供透明复制入口，原程序按控件tag/序号定位，完整程序/常量/当前值保留。便携运行时保留box size/字面背景和SVG宽度。继续共用双方脚本构建及权限；实际源来自已发布提交，复用前重新审查两个项目docs/design。

## 2026-12-09 原生 SVG 导出0.5.4

内嵌Copy Fix3.5.5-local移除SVG子元素的手写白名单，使用浏览器SVG命名空间构建原生节点。旧列表遗漏marker使箭头图整体失败，也错误阻止symbol/pattern。独立复制源与整合版共用发布源码，回归覆盖复制入口、js-widget、离线HTML、滑块更新和再次导出。旧笔记/HTML内嵌的播放器不会随脚本更新，需重新复制；不在宿主中改写用户原文。复用前重新审查双方docs/design。


## 0.5.0 合并 ChatGPT 提问侧栏

用户要求将导航归入 AI Chat Enhancer 统一更新。构建器内嵌 `vendor/conversation-navigator.js`，两个范围产物共享同一运行体，保持 name/namespace、GM权限和最新Release地址。只在ChatGPT普通对话创建灰色MD3细长侧栏，默认折成右侧窄条；不注册导航快捷键。dot仅跳过导航，不给整合产物加全局exclude，避免误停既有公式/复制。实现和复用审查见 `docs/design/conversation-navigation.md`。导航不使用书签或任何GM存储。


## 原位更新身份修复（0.5.0）

v0.4.0的本地化名称是AI Chat Enhancer，但基础name仍是ChatGPT Advanced LaTeX Renderer，namespace是旧仓库。v0.4.1为手机/平板的显式删旧重装改为canonical身份；桌面旧安装直接打开新产物会显示新安装。不能以本地化显示名相同推断更新身份相同。

构建器 `--identity legacy` 生成原 `chatgpt-advanced-latex-renderer[.chatgpt].user.js/.meta.js` 资产，保持旧基础name及namespace，显示标签仍AI Chat Enhancer，更新/下载指向自己的稳定资产。默认 `ai-chat-enhancer` 保持canonical身份。四个运行体相同，不复制文件后伪称身份兼容。Release不再用canonical文件覆盖旧别名。用户已有条目应优先从原条目检查更新，或使用对应身份的产物；不要求删旧重装。


## 2026-12-10 纯布局层次图导出0.5.5

固定整合Copy Fix3.5.6-local发布源码。有边框、至少两个内层布局且含图标的DIL最外层
卡片提供完整导出入口，按卡片自身tag/index恢复；不对整个回复提供新按钮。流式变化
重算候选并撤去过期内层入口。保留现有SVG/控件、完整程序及离线HTML/js-widget协议。
四种身份/范围产物的name/namespace/grants、现有导航逻辑均不改变。合成浏览器验证
不能代替真实管理器安装及实页复制，已有HTML/笔记需重新复制。复用前重新审查双方
`docs/design`，不能直接复制私有DOM结构和宿主能力假设。
